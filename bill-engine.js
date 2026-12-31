/* StockFlow Next-Gen Universal Bill Intelligence Engine (v48)
 * Fixes PDF row scrambling, multi-line Tally/GST headers, shadowed phone photos,
 * handwritten bills (via AI Vision with catalog context), WhatsApp text orders & multi-page PDFs.
 */
'use strict';

(function () {
  const HEADER_ROLES = {
    sr: /^(?:sr\.?|s\.?\s*no\.?|sl\.?\s*no\.?|sno|no\.?|#|item\s*#)$/i,
    serial: /^(?:sku|code|item\s*code|prod(?:uct)?\s*code|part(?:\s*no\.?)?|p\/n|barcode|model|cat(?:alog)?\s*no\.?)$/i,
    hsn: /^(?:hsn|sac|hsn\/sac|hsn\s*code|tariff)$/i,
    name: /^(?:item|items|description|item\s*description|description\s*of\s*goods(?:\s*&\s*services)?|particulars?|product(?:\s*name)?|material(?:\s*name)?|goods|article|commodity|name)$/i,
    qty: /^(?:qty\.?|q'ty|quantity|qnty|nos\.?|pcs\.?|units?|billed\s*qty|shipped|ord(?:ered)?|stock|count)$/i,
    unit: /^(?:unit|uom|u\/m|per|pack|pkg)$/i,
    mrp: /^(?:mrp|m\.?r\.?p\.?|max\s*retail|list\s*price)$/i,
    rate: /^(?:rate|unit\s*price|price|rate\s*\(.*\)|basic\s*rate|unit\s*rate|selling\s*price|cost)$/i,
    disc: /^(?:disc(?:ount)?\.?|disc\s*%|rebate)$/i,
    tax: /^(?:gst|gst\s*%|tax|tax\s*%|cgst|sgst|igst|vat|cess)$/i,
    amount: /^(?:amount|amt\.?|total|total\s*amt\.?|line\s*total|net\s*amt\.?|taxable(?:\s*val(?:ue)?|\s*amt\.?)?|value|ext\.?\s*price|gross)$/i,
  };

  const FOOTER_STOP_RE = /^(?:sub\s*[-]?\s*total\b|grand\s+total\b|invoice\s+total\b|net\s+(?:amount|total|payable)\b|total\b|calculation\s+summary\b|tax\s+(?:amount\s+)?breakdown\b|hsn(?:\/sac)?[\s\-]*summary\b|amount\s+(?:chargeable\s+)?in\s+words\b|bank\s+details\b|company['’]?s?\s+bank\b|declaration\b|terms\s*(?:&|and)\s*conditions\b|for\s+[a-z0-9\s&.,\-]+(?:authorized|signatory)?$)/i;

  const NOISE_LINE_RE = /\b(tax\s*invoice|gst\s*invoice|proforma\s*invoice|retail\s*invoice|cash\s*memo|invoice\s*(?:no|num|#|:)|bill\s*(?:no|num|#|:)|e-?way\s*bill|gstin|pan\s*(?:no|:)|cin\s*(?:no|:)|state\s*code|place\s*of\s*supply|delivery\s*note|buyer['’]?s?\s*order|dispatch(?:ed)?\s*(?:doc|through)|destination|terms\s*of\s*delivery|payment\s*(?:mode|terms)|consignee|buyer\s*\(|bill\s*to|ship\s*to|sold\s*to|cgst|sgst|igst|utgst|round(?:ed)?\s*off|freight|packing\s*charges?|shipping|service\s*charge|bank\s*name|ifsc|a\/?c\s*no|branch\s*:|jurisdiction|subject\s*to|e\.?&\.?o\.?e|computer\s*generated|thank\s*you|authorized\s*signatory|customer\s*signature|page\s+\d+\s+of\s+\d+|sales\s*tax|visa\s*tend|mastercard|change\s*due|cashier)\b/i;

  const UNIT_RE = /^(?:nos?|no\.?|pcs?|pieces?|units?|box(?:es)?|packs?|pkts?|bags?|tins?|cans?|drums?|bottles?|btl|sets?|pairs?|sheets?|strips?|cartons?|ctn|ltrs?|litres?|liters?|l|ml|kgs?|kg|gms?|grams?|g|mtrs?|metres?|meters?|m|ft|feet|dozen|doz|rolls?|bundles?|coils?|lengths?)$/i;

  function cleanNum(raw) {
    if (raw == null) return null;
    let s = String(raw).trim();
    if (!s) return null;
    // Reject dates (28-12-2026, 28/12/26, 28.12.2026) and percentages (18%)
    if (/%$/.test(s)) return null;
    if (/^\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?$/.test(s)) return null;
    if (/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(s)) return null;
    s = s.replace(/^(?:rs\.?|inr|usd|eur|gbp|aed|[₹$€£₨])\s*/i, '').replace(/\s*(?:\/\-|rs\.?|inr|[₹$€£])$/i, '').replace(/,/g, '').trim();
    const m = s.match(/^(\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const v = parseFloat(m[1]);
    if (!isFinite(v) || v <= 0 || v >= 100000000) return null;
    return v;
  }

  function extractQtyToken(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    const m = s.match(/^(?:qty\.?\s*[:\-]?\s*)?(\d+(?:\.\d+)?)\s*([a-z\.]+)?$/i);
    if (!m) return null;
    if (m[2] && !UNIT_RE.test(m[2].replace(/\.$/, ''))) return null;
    const v = parseFloat(m[1]);
    if (!isFinite(v) || v <= 0 || v > 100000) return null;
    return { qty: v, unit: m[2] ? m[2].replace(/\.$/, '') : '' };
  }

  function looksLikeHsn(raw) {
    const s = String(raw || '').trim();
    return /^\d{4}(?:\d{2})?(?:\d{2})?$/.test(s) && s.length >= 4 && s.length <= 8;
  }

  function classifyHeaderCell(text) {
    const t = String(text || '').replace(/[():|]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t || t.length > 36) return '';
    for (const [role, re] of Object.entries(HEADER_ROLES)) {
      if (re.test(t)) return role;
    }
    const low = t.toLowerCase();
    if (/\b(?:description|particular|product|material|goods|item\s*name)\b/.test(low)) return 'name';
    if (/\b(?:hsn|sac)\b/.test(low)) return 'hsn';
    if (/\b(?:sku|part\s*no|item\s*code|barcode)\b/.test(low)) return 'serial';
    if (/\b(?:qty|quantity|qnty)\b/.test(low)) return 'qty';
    if (/\b(?:mrp|m\.r\.p)\b/.test(low)) return 'mrp';
    if (/\b(?:rate|unit\s*price|price)\b/.test(low)) return 'rate';
    if (/\b(?:taxable|amount|total|net\s*amt|value)\b/.test(low)) return 'amount';
    if (/\b(?:disc|discount)\b/.test(low)) return 'disc';
    if (/\b(?:gst|tax|cgst|sgst|igst|vat)\b/.test(low)) return 'tax';
    if (/\b(?:unit|uom|per)\b/.test(low)) return 'unit';
    if (/^(?:sr|sl|s\.no|no\.?)$/.test(low)) return 'sr';
    return '';
  }

  /* =========================================================================
     1. ADAPTIVE VERTICAL-OVERLAP ROW CLUSTERING (FIXES PDF & PHOTO SCRAMBLING!)
     ========================================================================= */

  /**
   * Clusters 2D positioned items ({ x0, x1, y0, y1, s }) into visual rows using
   * real bounding-box vertical overlap instead of fragile hardcoded pixel tolerances.
   */
  function clusterBoxesToRows(boxes, yTopDown) {
    const valid = (boxes || []).filter(b => b && String(b.s || '').trim());
    if (!valid.length) return [];

    // Normalize coordinates so y increases downward (PDF is bottom-up, images are top-down)
    const norm = valid.map(b => {
      const h = Math.max(Math.abs((b.y1 ?? (b.y + 10)) - (b.y0 ?? b.y)), 6);
      const yTop = yTopDown ? (b.y0 ?? b.y) : -(b.y1 ?? (b.y + h));
      const yBot = yTop + h;
      const x0 = b.x0 ?? b.x ?? 0;
      const x1 = b.x1 ?? (x0 + Math.max(String(b.s).length * h * 0.52, 8));
      return {
        s: String(b.s).trim(),
        x0, x1, xc: (x0 + x1) / 2,
        y0: yTop, y1: yBot, yc: (yTop + yBot) / 2, h,
        est: b.est ? 1 : 0,
      };
    });

    // Sort top-to-bottom, then left-to-right
    norm.sort((a, b) => a.yc - b.yc || a.x0 - b.x0);

    const rows = [];
    for (const item of norm) {
      let bestRow = null;
      let bestDist = Infinity;
      // Compare against recent rows (handles slight tilt or mixed font heights)
      for (let i = rows.length - 1; i >= Math.max(0, rows.length - 6); i--) {
        const r = rows[i];
        const overlap = Math.min(r.y1, item.y1) - Math.max(r.y0, item.y0);
        const minH = Math.min(r.avgH, item.h);
        const centerDist = Math.abs(item.yc - r.yc);
        // Same row if vertical overlap >= 30% of smaller font height OR center distance <= 58% of avg height
        if (overlap >= minH * 0.3 || centerDist <= Math.max(r.avgH, item.h) * 0.58) {
          if (centerDist < bestDist) {
            bestDist = centerDist;
            bestRow = r;
          }
        }
      }
      if (bestRow) {
        bestRow.cells.push(item);
        const n = bestRow.cells.length;
        bestRow.yc = (bestRow.yc * (n - 1) + item.yc) / n;
        bestRow.avgH = (bestRow.avgH * (n - 1) + item.h) / n;
        bestRow.y0 = Math.min(bestRow.y0, item.y0);
        bestRow.y1 = Math.max(bestRow.y1, item.y1);
      } else {
        rows.push({ yc: item.yc, y0: item.y0, y1: item.y1, avgH: item.h, cells: [item] });
      }
    }

    rows.sort((a, b) => a.yc - b.yc);
    return rows.map(r => {
      r.cells.sort((a, b) => a.x0 - b.x0);
      // Merge tiny horizontally-touching fragments from PDF kerning into clean tokens
      const merged = [];
      for (const c of r.cells) {
        const prev = merged[merged.length - 1];
        const gap = prev ? (c.x0 - prev.x1) : 999;
        if (prev && gap >= -2 && gap <= Math.max(prev.h * 0.28, 2.2) && !prev.est && !c.est) {
          prev.s = prev.s + (gap > prev.h * 0.14 ? ' ' : '') + c.s;
          prev.x1 = Math.max(prev.x1, c.x1);
          prev.xc = (prev.x0 + prev.x1) / 2;
        } else {
          merged.push(Object.assign({}, c));
        }
      }
      return merged;
    }).filter(r => r.length > 0);
  }

  /**
   * Build high-accuracy 2D boxes directly from pdf.js page.getTextContent().
   */
  function pdfTextContentToRows(tc) {
    const boxes = [];
    (tc.items || []).forEach(it => {
      const str = String(it.str == null ? '' : it.str);
      if (!str.trim()) return;
      const tr = it.transform || [1, 0, 0, 1, 0, 0];
      const x0 = tr[4] || 0;
      const y = tr[5] || 0;
      const h = Math.max(Math.hypot(tr[2] || 0, tr[3] || 0) || Math.abs(it.height || 0), 7);
      const w = Math.abs(it.width || 0) || (str.length * h * 0.5);

      const segs = str.split(/\r?\n/);
      segs.forEach((seg, sIdx) => {
        if (!seg.trim()) return;
        const sy = y - sIdx * (h * 1.25);
        // Split only on 2+ spaces (preserves multi-word phrases inside a single table cell,
        // while separating columns if the PDF writer concatenated them with spaces!)
        const chunks = seg.split(/(\s{2,})/);
        let cursor = 0;
        const totalLen = Math.max(seg.length, 1);
        for (const ch of chunks) {
          const t = ch.trim();
          if (t) {
            const cx0 = x0 + (cursor / totalLen) * w;
            const cx1 = x0 + ((cursor + ch.length) / totalLen) * w;
            boxes.push({ s: t, x0: cx0, x1: cx1, y0: sy, y1: sy + h, est: chunks.length > 1 ? 1 : 0 });
          }
          cursor += ch.length;
        }
      });
    });
    return clusterBoxesToRows(boxes, false);
  }

  /* =========================================================================
     2. FULL-PAGE SPAN-BASED TABLE HEADER & COLUMN PARSER
     ========================================================================= */

  function detectTableStructure(rows) {
    const scanLimit = Math.min(rows.length, 48);
    for (let i = 0; i < scanLimit; i++) {
      const row = rows[i];
      // Header rows shouldn't contain decimal money values or product serials
      const hasDataVal = row.some(c => /\d[.,]\d{2}/.test(c.s) || /^\d{5,}$/.test(c.s));
      if (hasDataVal) continue;

      // Group adjacent header cells into column labels
      let cols = [];
      const seen = new Set();
      const tryAddCells = (cells) => {
        for (const c of cells) {
          const role = classifyHeaderCell(c.s);
          if (!role) continue;
          if (role === 'amount' && seen.has('amount')) {
            // Keep rightmost distinct amount column as primary amount (e.g. Taxable Amt vs Total Amt)
            const prevAmt = cols.find(x => x.role === 'amount');
            if (prevAmt && c.xc - prevAmt.xc > 24) {
              prevAmt.role = 'taxable';
              cols.push({ role: 'amount', x0: c.x0, x1: c.x1, xc: c.xc, label: c.s });
            }
            continue;
          }
          if (seen.has(role) && role !== 'other') continue;
          // Ignore 2nd-line header continuation sitting directly under an already-mapped column
          if (cols.some(x => Math.abs(x.xc - c.xc) <= 18)) continue;
          seen.add(role);
          cols.push({ role, x0: c.x0, x1: c.x1, xc: c.xc, label: c.s });
        }
      };

      tryAddCells(row);
      let hdrEnd = i;
      // Support 2-line wrapped table headers (very common in Tally/Busy GST PDFs!)
      if (i + 1 < scanLimit) {
        const nextRow = rows[i + 1];
        const nextHasData = nextRow.some(c => /\d[.,]\d{2}/.test(c.s) || /^\d{1,2}\.$/.test(c.s));
        const nextHits = nextRow.filter(c => classifyHeaderCell(c.s)).length;
        if (!nextHasData && nextHits >= 1 && (cols.length >= 2 || nextHits >= 2)) {
          tryAddCells(nextRow);
          hdrEnd = i + 1;
        }
      }

      const hasName = seen.has('name');
      const hasQty = seen.has('qty');
      const hasMoney = seen.has('rate') || seen.has('mrp') || seen.has('amount');
      if ((hasName && (hasQty || hasMoney)) || (hasQty && hasMoney && cols.length >= 3)) {
        cols.sort((a, b) => a.x0 - b.x0);
        // Compute REAL horizontal boundaries [left, right] for each column!
        // Special rule: 'name' column gets generous span up to the left edge of the next column
        const spans = cols.map((col, idx) => {
          const prev = cols[idx - 1];
          const next = cols[idx + 1];
          let left = -1e9;
          let right = 1e9;
          if (prev) {
            if (prev.role === 'sr') left = Math.max(prev.x1 + 2, (prev.x1 + col.x0) / 2);
            else if (prev.role === 'name') left = Math.max(prev.x1, col.x0 - 6);
            else left = (prev.xc + col.xc) / 2;
          }
          if (next) {
            right = col.role === 'name'
              ? Math.max(col.x1, next.x0 - 6)
              : (col.xc + next.xc) / 2;
          }
          return Object.assign({}, col, { left, right });
        });
        return { hdrStart: i, hdrEnd, spans };
      }
    }
    return null;
  }

  function solveRowMath(qtyCand, rateCand, mrpCand, amtCand, allNums) {
    // 1. Direct verification if qty + rate + amount exist
    if (qtyCand > 0 && rateCand > 0 && amtCand > 0) {
      const prod = qtyCand * rateCand;
      if (Math.abs(prod - amtCand) <= Math.max(2, amtCand * 0.03) ||
          [1.05, 1.12, 1.18, 1.28].some(mult => Math.abs(prod * mult - amtCand) <= Math.max(2, amtCand * 0.03))) {
        return { qty: qtyCand, price: mrpCand > 0 ? mrpCand : rateCand, confident: true };
      }
    }
    // 2. If qty missing but rate & amount exist
    if (!(qtyCand > 0) && rateCand > 0 && amtCand > 0) {
      const q = amtCand / rateCand;
      if (q > 0 && q <= 100000 && Math.abs(q - Math.round(q)) < 0.02) {
        return { qty: Math.round(q), price: mrpCand > 0 ? mrpCand : rateCand, confident: true };
      }
    }
    // 3. Search all numeric values on the row for an exact a * b ≈ c triplet (even if columns shifted!)
    if (allNums.length >= 3) {
      for (let i = 0; i < allNums.length; i++) {
        for (let j = 0; j < allNums.length; j++) {
          if (i === j) continue;
          for (let k = 0; k < allNums.length; k++) {
            if (k === i || k === j) continue;
            const a = allNums[i], b = allNums[j], c = allNums[k];
            if (a > 0 && b > 0 && c > 0 && Math.abs(a * b - c) <= Math.max(1.5, c * 0.02)) {
              const aInt = Math.abs(a - Math.round(a)) < 0.001;
              const bInt = Math.abs(b - Math.round(b)) < 0.001;
              let q = a, r = b;
              if (!aInt && bInt) { q = b; r = a; }
              else if (aInt && bInt && a > b && b <= 500) { q = b; r = a; }
              if (q <= 100000) {
                return { qty: q, price: mrpCand > 0 ? mrpCand : r, confident: true };
              }
            }
          }
        }
      }
    }
    const finalQty = qtyCand > 0 ? qtyCand : 0;
    const finalPrice = mrpCand > 0 ? mrpCand : (rateCand > 0 ? rateCand : (amtCand > 0 && finalQty > 0 ? Math.round((amtCand / finalQty) * 100) / 100 : (amtCand || 0)));
    return { qty: finalQty, price: finalPrice, confident: finalQty > 0 && finalPrice > 0 };
  }

  function extractItemsFromPageRows(rows, inheritedStructure) {
    const ownStruct = detectTableStructure(rows);
    const struct = ownStruct || inheritedStructure;
    if (!struct) return { items: [], structure: null };

    const startIdx = ownStruct ? ownStruct.hdrEnd + 1 : 0;
    const items = [];

    const roleForCell = (cell) => {
      // Prefer direct interval containment first
      for (const sp of struct.spans) {
        if (cell.xc >= sp.left && cell.xc < sp.right) return sp.role;
      }
      // Fallback nearest span center
      let best = struct.spans[0], bd = Infinity;
      for (const sp of struct.spans) {
        const d = Math.abs(cell.xc - sp.xc);
        if (d < bd) { bd = d; best = sp; }
      }
      return best ? best.role : 'name';
    };

    for (let rIdx = startIdx; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const fullLine = row.map(c => c.s).join(' ').trim();
      if (!fullLine) continue;
      if (items.length > 0 && FOOTER_STOP_RE.test(fullLine)) break;
      if (NOISE_LINE_RE.test(fullLine)) continue;

      const buckets = {};
      row.forEach(c => {
        const role = roleForCell(c);
        if (!buckets[role]) buckets[role] = [];
        buckets[role].push(c.s);
      });

      const nameStr = (buckets.name || []).join(' ').replace(/^\s*\d{1,3}[.)]\s+/, '').replace(/\s{2,}/g, ' ').trim();
      const serialStr = (buckets.serial || []).join(' ').trim();
      const qtyStr = (buckets.qty || []).join(' ').trim();
      const rateStr = (buckets.rate || []).join(' ').trim();
      const mrpStr = (buckets.mrp || []).join(' ').trim();
      const amtStr = (buckets.amount || buckets.taxable || []).join(' ').trim();

      // Check wrapped multi-line item description continuation (no numbers on this line)
      const hasAnyNum = !!(qtyStr || rateStr || mrpStr || amtStr);
      if (!hasAnyNum && nameStr && items.length > 0 && !(buckets.sr && buckets.sr.length)) {
        if (/[a-z]{2}/i.test(nameStr) && !NOISE_LINE_RE.test(nameStr) && nameStr.length <= 75) {
          items[items.length - 1].name = (items[items.length - 1].name + ' ' + nameStr).replace(/\s{2,}/g, ' ').slice(0, 95);
        }
        continue;
      }

      // Extract numeric candidates
      let qtyCand = 0;
      if (qtyStr) {
        const qt = extractQtyToken(qtyStr);
        if (qt) qtyCand = qt.qty;
        else {
          const toks = qtyStr.split(/\s+/);
          for (const tk of toks) {
            const q2 = extractQtyToken(tk);
            if (q2) { qtyCand = q2.qty; break; }
          }
        }
      }
      const rateCand = cleanNum(rateStr) || 0;
      const mrpCand = cleanNum(mrpStr) || 0;
      const amtCand = cleanNum(amtStr) || 0;

      // Gather numbers from numeric columns for math cross-check (never drop 4-digit prices!)
      const allNums = [];
      for (const role of ['qty', 'rate', 'mrp', 'taxable', 'amount']) {
        (buckets[role] || []).forEach(tok => {
          tok.split(/\s+/).forEach(part => {
            const v = cleanNum(part);
            if (v !== null && !(role === 'qty' && /^\d{6,8}$/.test(part.trim()))) allNums.push(v);
          });
        });
      }

      const solved = solveRowMath(qtyCand, rateCand, mrpCand, amtCand, allNums);
      let finalName = nameStr;
      // Strip trailing HSN if it leaked into the end of name column
      finalName = finalName.replace(/\s+\b\d{6,8}\b\s*$/, '').trim();
      if (!finalName || !/[a-z]{2}/i.test(finalName)) continue;
      if (NOISE_LINE_RE.test(finalName)) continue;
      if (!(solved.qty > 0)) {
        if (solved.price > 0) solved.qty = 1;
        else continue;
      }

      items.push({
        name: finalName.slice(0, 90),
        sku: (serialStr && !/^\d{1,2}\.?$/.test(serialStr) && !looksLikeHsn(serialStr)) ? serialStr.split(/\s+/)[0] : '',
        qty: Math.abs(solved.qty - Math.round(solved.qty)) < 0.001 ? Math.round(solved.qty) : +solved.qty.toFixed(3),
        price: solved.price > 0 ? +Number(solved.price).toFixed(2) : 0,
        confidence: solved.confident ? 'high' : 'medium',
      });
    }

    return { items, structure: struct };
  }

  /* =========================================================================
     3. SHADOW-REMOVING IMAGE PREPROCESSING (DUAL-PASS FOR PHONE PHOTOS!)
     ========================================================================= */

  async function loadImageToCanvas(src, targetMinW, targetMaxW) {
    let bmp;
    if (src && src.getContext) return src;
    if (src instanceof Blob && typeof createImageBitmap === 'function') {
      try { bmp = await createImageBitmap(src, { imageOrientation: 'from-image' }); } catch (e) { bmp = await createImageBitmap(src); }
    } else {
      bmp = await new Promise((res, rej) => {
        const img = new Image();
        const url = URL.createObjectURL(src);
        img.onload = () => { URL.revokeObjectURL(url); res(img); };
        img.onerror = (e) => { URL.revokeObjectURL(url); rej(e); };
        img.src = url;
      });
    }
    const w = bmp.width || 1, h = bmp.height || 1;
    let scale = 1;
    if (w < (targetMinW || 1300)) scale = Math.min(2.4, (targetMinW || 1500) / w);
    else if (w > (targetMaxW || 2200)) scale = (targetMaxW || 2000) / w;
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  }

  /**
   * Local Illumination Flattening (removes uneven phone camera shadows & yellowed paper!)
   * mode = 'soft' (clean grayscale with flattened white background)
   * mode = 'binarize' (crisp adaptive high-contrast black-on-white for faded thermal receipts)
   */
  async function enhanceBillImage(src, mode) {
    try {
      const c = await loadImageToCanvas(src, 1400, 2100);
      const w = c.width, h = c.height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;

      // Build grayscale array & fast downsampled background map (1/16 resolution = instant local lighting map!)
      const gray = new Uint8Array(w * h);
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        gray[p] = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
      }

      const bw = Math.max(8, Math.round(w / 24));
      const bh = Math.max(8, Math.round(h / 24));
      const bgCanvas = document.createElement('canvas');
      bgCanvas.width = bw; bgCanvas.height = bh;
      const bgCtx = bgCanvas.getContext('2d', { willReadFrequently: true });
      bgCtx.drawImage(c, 0, 0, bw, bh);

      // Upscale smooth background illumination back to full size
      const fullBg = document.createElement('canvas');
      fullBg.width = w; fullBg.height = h;
      const fCtx = fullBg.getContext('2d', { willReadFrequently: true });
      fCtx.imageSmoothingEnabled = true;
      fCtx.drawImage(bgCanvas, 0, 0, w, h);
      const bgData = fCtx.getImageData(0, 0, w, h).data;

      const binarize = mode === 'binarize';
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const bg = Math.max(40, (0.299 * bgData[i] + 0.587 * bgData[i + 1] + 0.114 * bgData[i + 2]));
        let norm = (gray[p] / bg) * 245;
        if (binarize) {
          norm = norm < 192 ? 0 : 255;
        } else {
          // Gentle S-curve boost to darken ink and whiten paper
          norm = norm > 225 ? 255 : Math.max(0, Math.min(255, (norm - 135) * 1.45 + 145));
        }
        data[i] = data[i + 1] = data[i + 2] = norm | 0;
        data[i + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
      return c;
    } catch (e) {
      return src;
    }
  }

  /* =========================================================================
     4. CATALOG-AWARE MULTIMODAL AI VISION (IMAGES + PDFs + HANDWRITTEN BILLS!)
     ========================================================================= */

  function buildCatalogHint(products) {
    if (!products || !products.length) return '';
    const list = products.slice(0, 120).map(p => `${p.name}${p.sku ? ' [' + p.sku + ']' : ''}`).join('; ');
    return 'Existing store catalog (use these exact names/SKUs when handwritten or abbreviated items clearly refer to them): ' + list;
  }

  function fileToBase64(blob) {
    return blob.arrayBuffer().then(buf => {
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      }
      return btoa(bin);
    });
  }

  async function extractWithAiVision(file, mimeOverride, products, aiCfg) {
    const mime = mimeOverride || file.type || 'image/png';
    const b64 = await fileToBase64(file);
    const catalogHint = buildCatalogHint(products);

    // 1. Always try Server AI Vision Proxy (/api/vision) first if selected or available!
    if (aiCfg.serverAvailable || aiCfg.provider === 'server' || (aiCfg.provider !== 'none' && !aiCfg.apiKey)) {
      try {
        const resp = await fetch('/api/vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mime,
            fileBase64: b64,
            imageBase64: b64,
            provider: aiCfg.provider === 'openai' ? 'openai' : 'gemini',
            catalogHint,
          }),
        });
        if (resp.ok) {
          const j = await resp.json();
          if (j && Array.isArray(j.items) && j.items.length) {
            return { items: j.items.map(it => Object.assign({ confidence: 'high' }, it)), engine: 'AI Vision (' + (j.provider || 'server') + ')' };
          }
        }
      } catch (e) {}
    }

    // 2. Direct Browser AI Vision Key (Gemini natively reads BOTH Images AND PDFs + Handwritten Bills!)
    if (!aiCfg.apiKey || (aiCfg.provider !== 'gemini' && aiCfg.provider !== 'openai')) return null;

    const systemPrompt =
      'You are an expert retail/hardware bill & handwritten receipt extractor. ' +
      'Extract EVERY purchased or sold product line item (even from cursive handwriting, Hindi/English mixed bills, faded thermal receipts, or multi-column GST PDFs). ' +
      'NEVER include subtotals, grand totals, CGST/SGST/IGST/tax rows, HSN tax summaries, shipping, freight, round-off, discounts, or invoice headers. ' +
      'Return ONLY a valid JSON array of objects with keys: "sku" (string or ""), "name" (string, clean product name), "qty" (positive number), "price" (unit price number or 0). ' +
      (catalogHint ? '\n' + catalogHint : '');

    try {
      let text = '';
      if (aiCfg.provider === 'gemini') {
        const model = (aiCfg.model || 'gemini-2.5-flash').trim();
        const resp = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(aiCfg.apiKey),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: systemPrompt }, { inline_data: { mime_type: mime, data: b64 } }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
            }),
          }
        );
        if (!resp.ok) return null;
        const j = await resp.json();
        text = j?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      } else if (mime.startsWith('image/')) {
        const model = (aiCfg.model || 'gpt-4o-mini').trim();
        const resp = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + aiCfg.apiKey },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: [{ type: 'text', text: 'Extract all product line items as a JSON array.' }, { type: 'image_url', image_url: { url: 'data:' + mime + ';base64,' + b64 } }] },
            ],
          }),
        });
        if (!resp.ok) return null;
        const j = await resp.json();
        text = j?.choices?.[0]?.message?.content || '';
      } else {
        return null;
      }

      const m = text.match(/\[[\s\S]*\]/);
      const arr = JSON.parse(m ? m[0] : text);
      if (!Array.isArray(arr) || !arr.length) return null;
      const items = arr
        .map(it => ({
          sku: String(it?.sku || '').trim().slice(0, 60),
          name: String(it?.name || '').trim().slice(0, 120),
          qty: Math.min(Math.max(Number(it?.qty) || 0, 0), 100000),
          price: Math.min(Math.max(Number(it?.price) || 0, 0), 10000000),
          confidence: 'high',
        }))
        .filter(it => it.name && it.qty > 0);
      return items.length ? { items, engine: 'AI Vision (' + aiCfg.provider + ')' } : null;
    } catch (e) {
      return null;
    }
  }

  /* =========================================================================
     5. WHATSAPP / QUICK TEXT ORDER PARSER ("5 cement, 10 pvc pipe 2in, 2x grinder")
     ========================================================================= */

  function parseQuickTextOrder(rawText) {
    // Split on newlines OR commas when a user pastes "5 cement bag, 10 pvc pipe, 3 drill"
    const normalized = String(rawText || '').replace(/\r\n?/g, '\n').trim();
    if (!normalized) return [];
    const lines = normalized.includes('\n') ? normalized.split('\n') : normalized.split(/[,;]+/);
    const out = [];
    for (let ln of lines) {
      // Strip ONLY real bullets (-, *, •) or numbered prefixes WITH punctuation (1., 2)), NEVER bare leading quantities!
      ln = ln.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim();
      if (!ln || ln.length < 2 || NOISE_LINE_RE.test(ln)) continue;
      // Leading qty: "5 cement bag @ 380", "2x bosch grinder", "10 pcs pvc pipe"
      let m = ln.match(/^(\d+(?:\.\d+)?)\s*(?:x|×|\*)?\s*(?:(nos?|pcs?|pieces?|bags?|boxes?|packs?|tins?|bottles?|rolls?|sets?|kg|kgs|ltr|ltrs|m|mtrs?)\b\.?\s+)?(.+)$/i);
      if (m && /[a-z]{2}/i.test(m[3])) {
        const qty = parseFloat(m[1]);
        let price = 0;
        let name = m[3].trim();
        const pm = name.match(/\s*(?:@|rs\.?|₹)\s*(\d+(?:\.\d+)?)\s*$/i);
        if (pm) { price = parseFloat(pm[1]) || 0; name = name.slice(0, pm.index).trim(); }
        name = name.replace(/\s*[-:@]\s*[\d,.]+$/, '').trim();
        if (qty > 0 && name) { out.push({ name: name.slice(0, 80), qty, price, confidence: 'high' }); continue; }
      }
      // Trailing qty: "bosch grinder - 2", "pvc pipe 2in x 10", "cement 50kg : 5 bags @ 380"
      m = ln.match(/^(.+?)\s*(?:[-:=]|x|×|\*|qty\.?\s*[:\-]?)\s*(\d+(?:\.\d+)?)\s*(?:nos?|pcs?|pieces?|bags?|boxes?|packs?|tins?|bottles?|rolls?|sets?|kg|kgs|ltr|ltrs|m|mtrs?)?(?:\s*(?:@|rs\.?|₹)\s*(\d+(?:\.\d+)?))?$/i);
      if (m && /[a-z]{2}/i.test(m[1])) {
        const qty = parseFloat(m[2]);
        const price = m[3] ? (parseFloat(m[3]) || 0) : 0;
        const name = m[1].trim();
        if (qty > 0 && name) { out.push({ name: name.slice(0, 80), qty, price, confidence: 'high' }); continue; }
      }
    }
    return out;
  }

  window.BillEngine = {
    clusterBoxesToRows,
    pdfTextContentToRows,
    detectTableStructure,
    extractItemsFromPageRows,
    enhanceBillImage,
    extractWithAiVision,
    parseQuickTextOrder,
    cleanNum,
  };
})();
