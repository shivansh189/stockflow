/* StockFlow Next-Gen Universal Bill Intelligence Engine (v49)
 * Maximum-accuracy extraction across ALL formats:
 *  - Multi-page Tally / Busy / Zoho / Marg GST PDFs (20+ header rows, 2-line wrapped headers, Page 2 inheritance)
 *  - Shadowed & tilted phone photos (Projection-profile auto-deskew + illumination flattening + dual-pass scoring)
 *  - OCR digit-confusion repair (45O.00 -> 450.00, l2 -> 12) + Indian lakh & European decimal commas
 *  - Discount + GST math verification (Qty * Rate * (1 - Disc%) * (1 + GST%) = Amount)
 *  - Zero false-positive filtering (never deletes "Bosch GST 650 Jigsaw", "Round Head Screw", "Packing Tape", etc.)
 *  - Spec-guarded OCR-fuzzy SKU & Product Matcher (blocks 16A vs 32A / 1in vs 2in mismatches, fixes OCR typos)
 *  - Catalog-aware Multimodal AI Vision (Images + PDFs + Handwritten + Hinglish/Devanagari + model fallback)
 */
'use strict';

(function () {
  const HEADER_ROLES = {
    sr: /^(?:sr\.?|s\.?\s*no\.?|sl\.?\s*no\.?|sno|no\.?|#|item\s*#)$/i,
    serial: /^(?:sku|code|item\s*code|prod(?:uct)?\s*code|part(?:\s*no\.?)?|p\/n|barcode|model|cat(?:alog)?\s*no\.?)$/i,
    hsn: /^(?:hsn|sac|hsn\/sac|hsn\s*code|tariff)$/i,
    name: /^(?:item|items|description|item\s*description|description\s*of\s*goods(?:\s*&\s*services)?|particulars?|product(?:\s*name)?|material(?:\s*name)?|goods|article|commodity|name)$/i,
    qty: /^(?:qty\.?|q'ty|quantity|qnty|nos\.?|pcs\.?|units|billed\s*qty|shipped|ord(?:ered)?|stock|count)$/i,
    unit: /^(?:unit|uom|u\/m|per|pack|pkg)$/i,
    mrp: /^(?:mrp|m\.?r\.?p\.?|max\s*retail|list\s*price)$/i,
    rate: /^(?:rate|unit\s*price|price|rate\s*\(.*\)|basic\s*rate|unit\s*rate|selling\s*price|cost)$/i,
    disc: /^(?:disc(?:ount)?\.?|disc\s*%|rebate)$/i,
    tax: /^(?:gst|gst\s*%|tax|tax\s*%|cgst|sgst|igst|vat|cess)$/i,
    amount: /^(?:amount|amt\.?|total|total\s*amt\.?|line\s*total|net\s*amt\.?|taxable(?:\s*val(?:ue)?|\s*amt\.?)?|value|ext\.?\s*price|gross)$/i,
  };

  // Stop strictly on real summary/footer headings — NEVER on products like "Total Quartz 9000 Oil"
  const FOOTER_STOP_RE = /^(?:sub\s*[-]?\s*total\b|grand\s+total\b|invoice\s+total\b|bill\s+total\b|net\s+(?:amount|total|payable)\b|total\s*(?:[:=\-]|amount|qty|quantity|taxable|value|invoice|rs\.?|inr|₹|\$|\d|$)|calculation\s+summary\b|tax\s+(?:amount\s+)?breakdown\b|hsn(?:\/sac)?[\s\-]*summary\b|amount\s+(?:chargeable\s+)?in\s+words\b|bank\s+details\b|company['’]?s?\s+bank\b|declaration\b|terms\s*(?:&|and)\s*conditions\b|for\s+[a-z0-9\s&.,\-]+(?:authorized|signatory)$)/i;

  // Strict invoice-metadata noise filter: NEVER matches real hardware product names
  // (e.g., "Bosch GST 650 Jigsaw", "Round Head Screw", "Packing Tape", "Total Quartz Oil", "Wheel Balance Weight")
  const NOISE_LINE_RE = /(?:\b(?:tax\s*invoice|gst\s*invoice|proforma\s*invoice|retail\s*invoice|cash\s*memo|e-?way\s*bill|gstin|state\s*code|place\s*of\s*supply|delivery\s*note|buyer['’]?s?\s*order|dispatch(?:ed)?\s*(?:doc|through)|terms\s*of\s*delivery|payment\s*(?:mode|terms)|consignee|bill\s*to|ship\s*to|sold\s*to|cgst|sgst|igst|utgst|round(?:ed)?\s*off|freight\s*(?:charges?)?|packing\s*charges?|shipping\s*(?:charges?|fee)?|delivery\s*charges?|service\s*charge|bank\s*(?:name|details)|ifsc|a\/?c\s*no|jurisdiction|subject\s*to\s+[a-z]+\s+jurisdiction|computer\s*generated|thank\s*you|authorized\s*signatory|customer\s*signature|page\s+\d+\s+of\s+\d+|sales\s*tax|visa\s*tend|mastercard|change\s*due|cash\s*(?:paid|tendered|received)|previous\s*balance|balance\s*due|original\s+for\s+recipient|duplicate\s+for\s+transporter)\b|\b(?:invoice|bill)\s*(?:no\.?|num|#|:)|\b(?:date|dated|pan|cin|destination|branch|cashier)\s*(?:no\.?|:)|\bbuyer\s*\(|e\.?&\.?o\.?e|^\s*(?:gst|vat|cess|tax)\s*(?:\(\s*\d+(?:\.\d+)?\s*%\s*\)|\d+(?:\.\d+)?\s*%|@|\s*:|$))/i;

  // Universal trade units: Hardware + Kirana/Grocery + Cotton/Textile + Pharmacy + Wholesale
  const UNIT_RE = /^(?:nos?|no\.?|pcs?|pieces?|units?|box(?:es)?|packs?|pkts?|packets?|bags?|tins?|cans?|drums?|bottles?|btl|jars?|sets?|pairs?|sheets?|strips?|cartons?|ctns?|ltrs?|litres?|liters?|l|ml|kgs?|kg|kilos?|gms?|grams?|g|quintal|qtl|tons?|mt|mtrs?|metres?|meters?|m|ft|feet|rft|sqft|sqmt|yards?|yds?|yd|gaj|gaz|thaan|than|thaans|bales?|hanks?|cones?|spools?|bolts?|sarees?|suits?|cuts?|panels?|dozen|doz|dz|darjan|rolls?|bundles?|bdl|coils?|lengths?|rods?|nag|nags|peti|katta|bori|dabba|patta|pouches?|sachets?|trays?|crates?|bars?|cakes?|tubes?|vials?|tabs?|caps?|blister)$/i;

  const DEVANAGARI_DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };

  function normalizeDigits(raw) {
    return String(raw == null ? '' : raw).replace(/[०-९]/g, ch => DEVANAGARI_DIGITS[ch] || ch);
  }

  /**
   * Robust number parser with OCR digit-confusion repair (ONLY when ocrNumericCol=true
   * or when the token is predominantly numeric), Indian lakh commas (1,25,000.00),
   * and European decimal commas (45,50 / 1.250,50).
   */
  function cleanNum(raw, ocrNumericCol) {
    if (raw == null) return null;
    let s = normalizeDigits(raw).trim();
    if (!s) return null;
    // Reject percentages and dates immediately
    if (/%$/.test(s)) return null;
    if (/^\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?$/.test(s)) return null;
    if (/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(s)) return null;

    // Strip currency prefixes/suffixes (including common OCR misreads like "Rs." / "INR" / "/-")
    s = s
      .replace(/^(?:rs\.?|inr|usd|eur|gbp|aed|[₹$€£₨])\s*/i, '')
      .replace(/\s*(?:\/\-|\/=|rs\.?|inr|[₹$€£])$/i, '')
      .trim();
    if (!s) return null;

    // OCR confusion repair ONLY inside numeric columns or tokens that already look numeric
    if (ocrNumericCol && /^[0-9OoIl|SBZ,.\s]+$/.test(s) && /\d|[OoIl|]{1,2}[.,][0-9Oo]{2}$/.test(s)) {
      const digitCount = (s.match(/\d/g) || []).length;
      if (digitCount >= 1 || /^[OoIl|]+$/.test(s)) {
        s = s
          .replace(/[Oo]/g, '0')
          .replace(/[Il|]/g, '1')
          .replace(/S/g, '5')
          .replace(/B/g, '8')
          .replace(/Z/g, '2')
          .replace(/\s+/g, '');
      }
    }

    // Handle European decimal format: "1.250,50" -> "1250.50" or "45,50" -> "45.50"
    if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(s)) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^\d+,\d{2}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      // Standard / Indian comma grouping ("1,25,000.00")
      s = s.replace(/,/g, '');
    }

    const m = s.match(/^(\d+(?:\.\d+)?)$/);
    if (!m) return null;
    const v = parseFloat(m[1]);
    if (!isFinite(v) || v <= 0 || v >= 100000000) return null;
    return v;
  }

  function extractQtyToken(raw) {
    let s = normalizeDigits(raw || '').trim();
    if (!s) return null;
    // Strip leading "Qty:" label
    s = s.replace(/^qty\.?\s*[:\-]?\s*/i, '').trim();
    const m = s.match(/^([0-9OoIl|]+(?:\.[0-9Oo]+)?)\s*([a-z\.]+)?$/i);
    if (!m) return null;
    if (m[2] && !UNIT_RE.test(m[2].replace(/\.$/, ''))) return null;
    const v = cleanNum(m[1], true);
    if (!v || v > 100000) return null;
    return { qty: v, unit: m[2] ? m[2].replace(/\.$/, '') : '' };
  }

  function looksLikeHsn(raw) {
    const s = normalizeDigits(raw || '').trim();
    return /^\d{4}(?:\d{2})?(?:\d{2})?$/.test(s) && s.length >= 4 && s.length <= 8;
  }

  function classifyHeaderCell(text) {
    const t = String(text || '').replace(/[():|]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t || t.length > 38) return '';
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

  function clusterBoxesToRows(boxes, yTopDown) {
    const valid = (boxes || []).filter(b => b && String(b.s || '').trim());
    if (!valid.length) return [];

    const norm = valid.map(b => {
      const h = Math.max(Math.abs((b.y1 ?? (b.y + 10)) - (b.y0 ?? b.y)), 6);
      const yTop = yTopDown ? (b.y0 ?? b.y) : -(b.y1 ?? (b.y + h));
      const yBot = yTop + h;
      const x0 = b.x0 ?? b.x ?? 0;
      const x1 = b.x1 ?? (x0 + Math.max(String(b.s).length * h * 0.52, 8));
      return {
        s: normalizeDigits(String(b.s).trim()),
        x0, x1, xc: (x0 + x1) / 2, x: (x0 + x1) / 2,
        y0: yTop, y1: yBot, yc: (yTop + yBot) / 2, y: (yTop + yBot) / 2, h,
        est: b.est ? 1 : 0,
      };
    });

    norm.sort((a, b) => a.yc - b.yc || a.x0 - b.x0);

    const rows = [];
    for (const item of norm) {
      let bestRow = null;
      let bestDist = Infinity;
      for (let i = rows.length - 1; i >= Math.max(0, rows.length - 8); i--) {
        const r = rows[i];
        const overlap = Math.min(r.y1, item.y1) - Math.max(r.y0, item.y0);
        const minH = Math.min(r.avgH, item.h);
        const centerDist = Math.abs(item.yc - r.yc);
        if (overlap >= minH * 0.28 || centerDist <= Math.max(r.avgH, item.h) * 0.58) {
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
      const merged = [];
      for (const c of r.cells) {
        const prev = merged[merged.length - 1];
        const gap = prev ? (c.x0 - prev.x1) : 999;
        if (prev && gap >= -2 && gap <= Math.max(prev.h * 0.28, 2.2) && !prev.est && !c.est) {
          prev.s = prev.s + (gap > prev.h * 0.14 ? ' ' : '') + c.s;
          prev.x1 = Math.max(prev.x1, c.x1);
          prev.xc = (prev.x0 + prev.x1) / 2;
          prev.x = prev.xc;
        } else {
          merged.push(Object.assign({}, c));
        }
      }
      return merged;
    }).filter(r => r.length > 0);
  }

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
     2. FULL-PAGE SPAN-BASED TABLE HEADER & DISCOUNT/GST MATH PARSER
     ========================================================================= */

  function detectTableStructure(rows) {
    const scanLimit = Math.min(rows.length, 48);
    for (let i = 0; i < scanLimit; i++) {
      const row = rows[i];
      const hasDataVal = row.some(c => /\d[.,]\d{2}/.test(c.s) || /^\d{5,}$/.test(c.s));
      if (hasDataVal) continue;

      const cols = [];
      const seen = new Set();
      const tryAddCells = (cells) => {
        for (const c of cells) {
          const role = classifyHeaderCell(c.s);
          if (!role) continue;
          if (role === 'amount' && seen.has('amount')) {
            const prevAmt = cols.find(x => x.role === 'amount');
            if (prevAmt && c.xc - prevAmt.xc > 24) {
              prevAmt.role = 'taxable';
              cols.push({ role: 'amount', x0: c.x0, x1: c.x1, xc: c.xc, label: c.s });
            }
            continue;
          }
          if (seen.has(role) && role !== 'other') continue;
          if (cols.some(x => Math.abs(x.xc - c.xc) <= 18)) continue;
          seen.add(role);
          cols.push({ role, x0: c.x0, x1: c.x1, xc: c.xc, label: c.s });
        }
      };

      tryAddCells(row);
      let hdrEnd = i;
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

  function approxEq(a, b, relTol) {
    if (!(a > 0) || !(b > 0)) return false;
    return Math.abs(a - b) <= Math.max(2, b * (relTol || 0.03));
  }

  function solveRowMath(qtyCand, rateCand, mrpCand, amtCand, taxableCand, discPct, taxPct, allNums) {
    const discMult = (discPct > 0 && discPct < 90) ? (1 - discPct / 100) : 1;
    const taxMult = (taxPct > 0 && taxPct <= 50) ? (1 + taxPct / 100) : 1;
    const gstMults = [1, taxMult, 1.05, 1.12, 1.18, 1.28];

    // 1. Direct verification with Qty + Rate against Taxable or Amount (with Discount % and GST %)
    if (qtyCand > 0 && rateCand > 0) {
      const gross = qtyCand * rateCand;
      const net = gross * discMult;
      if (taxableCand > 0 && (approxEq(gross, taxableCand) || approxEq(net, taxableCand))) {
        return { qty: qtyCand, price: mrpCand > 0 ? mrpCand : rateCand, confident: true };
      }
      if (amtCand > 0 && gstMults.some(g => approxEq(gross * g, amtCand) || approxEq(net * g, amtCand))) {
        return { qty: qtyCand, price: mrpCand > 0 ? mrpCand : rateCand, confident: true };
      }
    }

    // 2. If Qty missing (or OCR misread) but Rate & Taxable/Amount exist -> deduce exact integer Qty
    if (!(qtyCand > 0) && rateCand > 0) {
      const target = taxableCand > 0 ? taxableCand : amtCand;
      if (target > 0) {
        const effRate = rateCand * discMult;
        for (const g of gstMults) {
          const q = target / (effRate * g);
          if (q >= 1 && q <= 100000 && Math.abs(q - Math.round(q)) < 0.025) {
            return { qty: Math.round(q), price: mrpCand > 0 ? mrpCand : rateCand, confident: true };
          }
        }
      }
    }

    // 3. Search all numeric tokens for an exact a * b ≈ c or a * b * (1+gst) ≈ c triplet (even if columns shifted!)
    if (allNums.length >= 3) {
      for (let i = 0; i < allNums.length; i++) {
        for (let j = 0; j < allNums.length; j++) {
          if (i === j) continue;
          for (let k = 0; k < allNums.length; k++) {
            if (k === i || k === j) continue;
            const a = allNums[i], b = allNums[j], c = allNums[k];
            if (a > 0 && b > 0 && c > 0 && (approxEq(a * b, c, 0.02) || approxEq(a * b * discMult, c, 0.02))) {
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
    const baseAmt = taxableCand > 0 ? taxableCand : amtCand;
    const finalPrice = mrpCand > 0 ? mrpCand : (rateCand > 0 ? rateCand : (baseAmt > 0 && finalQty > 0 ? Math.round((baseAmt / finalQty) * 100) / 100 : (baseAmt || 0)));
    return { qty: finalQty, price: finalPrice, confident: finalQty > 0 && finalPrice > 0 };
  }

  function parsePercentToken(raw) {
    const s = normalizeDigits(raw || '').trim();
    const m = s.match(/(\d+(?:\.\d+)?)\s*%?/);
    if (!m) return 0;
    const v = parseFloat(m[1]);
    return (isFinite(v) && v >= 0 && v <= 90) ? v : 0;
  }

  function extractItemsFromPageRows(rows, inheritedStructure) {
    const ownStruct = detectTableStructure(rows);
    const struct = ownStruct || inheritedStructure;
    if (!struct) return { items: [], structure: null };

    const startIdx = ownStruct ? ownStruct.hdrEnd + 1 : 0;
    const items = [];

    const roleForCell = (cell) => {
      for (const sp of struct.spans) {
        if (cell.xc >= sp.left && cell.xc < sp.right) return sp.role;
      }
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
      const taxableStr = (buckets.taxable || []).join(' ').trim();
      const amtStr = (buckets.amount || []).join(' ').trim();
      const discStr = (buckets.disc || []).join(' ').trim();
      const taxStr = (buckets.tax || []).join(' ').trim();

      const hasAnyNum = !!(qtyStr || rateStr || mrpStr || taxableStr || amtStr);
      if (!hasAnyNum && nameStr && items.length > 0 && !(buckets.sr && buckets.sr.length)) {
        if (/[a-z]{2}/i.test(nameStr) && !NOISE_LINE_RE.test(nameStr) && nameStr.length <= 80) {
          items[items.length - 1].name = (items[items.length - 1].name + ' ' + nameStr).replace(/\s{2,}/g, ' ').slice(0, 100);
        }
        continue;
      }

      let qtyCand = 0;
      let unitCand = (buckets.unit || []).join(' ').replace(/[.,]/g, '').trim().split(/\s+/)[0] || '';
      if (unitCand && !UNIT_RE.test(unitCand)) unitCand = '';
      if (qtyStr) {
        const qt = extractQtyToken(qtyStr);
        if (qt) { qtyCand = qt.qty; if (!unitCand && qt.unit) unitCand = qt.unit; }
        else {
          for (const tk of qtyStr.split(/\s+/)) {
            const q2 = extractQtyToken(tk);
            if (q2) { qtyCand = q2.qty; if (!unitCand && q2.unit) unitCand = q2.unit; break; }
          }
        }
      }
      const rateCand = cleanNum(rateStr, true) || 0;
      const mrpCand = cleanNum(mrpStr, true) || 0;
      const taxableCand = cleanNum(taxableStr, true) || 0;
      const amtCand = cleanNum(amtStr, true) || 0;
      const discPct = discStr ? parsePercentToken(discStr) : 0;
      const taxPct = taxStr ? parsePercentToken(taxStr) : 0;

      const allNums = [];
      for (const role of ['qty', 'rate', 'mrp', 'taxable', 'amount']) {
        (buckets[role] || []).forEach(tok => {
          tok.split(/\s+/).forEach(part => {
            const v = cleanNum(part, true);
            if (v !== null && !(role === 'qty' && /^\d{6,8}$/.test(part.trim()))) allNums.push(v);
          });
        });
      }

      const solved = solveRowMath(qtyCand, rateCand, mrpCand, amtCand, taxableCand, discPct, taxPct, allNums);
      let finalName = nameStr.replace(/\s+\b\d{6,8}\b\s*$/, '').trim();
      if (!finalName || !/[a-z]{2}/i.test(finalName)) continue;
      if (NOISE_LINE_RE.test(finalName)) continue;
      if (!(solved.qty > 0)) {
        if (solved.price > 0) solved.qty = 1;
        else continue;
      }

      items.push({
        name: finalName.slice(0, 95),
        sku: (serialStr && !/^\d{1,2}\.?$/.test(serialStr) && !looksLikeHsn(serialStr)) ? serialStr.split(/\s+/)[0] : '',
        qty: Math.abs(solved.qty - Math.round(solved.qty)) < 0.001 ? Math.round(solved.qty) : +solved.qty.toFixed(3),
        unit: unitCand ? unitCand.toLowerCase() : '',
        price: solved.price > 0 ? +Number(solved.price).toFixed(2) : 0,
        confidence: solved.confident ? 'high' : 'medium',
      });
    }

    return { items, structure: struct };
  }

  /* =========================================================================
     3. PROJECTION-PROFILE AUTO-DESKEW + SHADOW REMOVAL + IMAGE ENHANCEMENT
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
    if (w < (targetMinW || 1400)) scale = Math.min(2.4, (targetMinW || 1600) / w);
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
   * Fast pure-JS Projection-Profile Auto-Deskew (-8° to +8°):
   * Straightens tilted phone photos so OCR words stay aligned on clean horizontal rows!
   */
  function autoDeskewCanvas(srcCanvas) {
    try {
      const sw = srcCanvas.width, sh = srcCanvas.height;
      if (sw < 200 || sh < 200) return srcCanvas;
      const smallW = 300;
      const smallH = Math.max(120, Math.round((sh / sw) * smallW));
      const tmp = document.createElement('canvas');
      tmp.width = smallW; tmp.height = smallH;
      const tCtx = tmp.getContext('2d', { willReadFrequently: true });
      tCtx.drawImage(srcCanvas, 0, 0, smallW, smallH);
      const d = tCtx.getImageData(0, 0, smallW, smallH).data;

      // Collect dark ink coordinates (relative to center)
      const pts = [];
      let lumSum = 0;
      for (let i = 0; i < d.length; i += 4) lumSum += (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      const thresh = Math.max(60, (lumSum / (smallW * smallH)) * 0.78);
      const cx = smallW / 2, cy = smallH / 2;
      for (let y = 8; y < smallH - 8; y += 2) {
        for (let x = 8; x < smallW - 8; x += 2) {
          const idx = (y * smallW + x) * 4;
          const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
          if (lum < thresh) pts.push(x - cx, y - cy);
        }
      }
      if (pts.length < 240) return srcCanvas;

      const scoreAngle = (deg) => {
        const rad = (deg * Math.PI) / 180;
        const sinA = Math.sin(rad), cosA = Math.cos(rad);
        const bins = new Int32Array(smallH + 40);
        const off = cy + 20;
        for (let k = 0; k < pts.length; k += 2) {
          const ry = Math.round(pts[k] * sinA + pts[k + 1] * cosA + off);
          if (ry >= 0 && ry < bins.length) bins[ry]++;
        }
        let energy = 0;
        for (let i = 0; i < bins.length; i++) energy += bins[i] * bins[i];
        return energy;
      };

      const zeroScore = scoreAngle(0);
      let bestDeg = 0, bestScore = zeroScore;
      for (let deg = -8; deg <= 8; deg += 1) {
        const sc = scoreAngle(deg);
        if (sc > bestScore) { bestScore = sc; bestDeg = deg; }
      }
      // Fine-tune ±0.5°
      for (const delta of [-0.5, 0.5]) {
        const sc = scoreAngle(bestDeg + delta);
        if (sc > bestScore) { bestScore = sc; bestDeg = bestDeg + delta; }
      }
      // Only rotate if meaningful skew (>= 1°) AND clear peak improvement (>= 10%)
      if (Math.abs(bestDeg) < 1 || bestScore < zeroScore * 1.1) return srcCanvas;

      const out = document.createElement('canvas');
      out.width = sw; out.height = sh;
      const oCtx = out.getContext('2d', { willReadFrequently: true });
      oCtx.fillStyle = '#ffffff';
      oCtx.fillRect(0, 0, sw, sh);
      oCtx.translate(sw / 2, sh / 2);
      oCtx.rotate((bestDeg * Math.PI) / 180);
      oCtx.drawImage(srcCanvas, -sw / 2, -sh / 2);
      return out;
    } catch (e) {
      return srcCanvas;
    }
  }

  /**
   * Local Illumination Flattening + Auto-Deskew:
   *  - 'soft': shadow-removed crisp grayscale (best for printed & slightly shadowed photos)
   *  - 'binarize': adaptive high-contrast black-on-white (best for heavy shadows, thermal & kachcha bills)
   */
  async function enhanceBillImage(src, mode) {
    try {
      let c = await loadImageToCanvas(src, 1500, 2200);
      c = autoDeskewCanvas(c);
      const w = c.width, h = c.height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;

      const gray = new Uint8Array(w * h);
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        gray[p] = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
      }

      // Smooth local illumination surface (1/22 scale) to erase shadows & yellowed paper
      const bw = Math.max(8, Math.round(w / 22));
      const bh = Math.max(8, Math.round(h / 22));
      const bgCanvas = document.createElement('canvas');
      bgCanvas.width = bw; bgCanvas.height = bh;
      const bgCtx = bgCanvas.getContext('2d', { willReadFrequently: true });
      bgCtx.drawImage(c, 0, 0, bw, bh);

      const fullBg = document.createElement('canvas');
      fullBg.width = w; fullBg.height = h;
      const fCtx = fullBg.getContext('2d', { willReadFrequently: true });
      fCtx.imageSmoothingEnabled = true;
      fCtx.drawImage(bgCanvas, 0, 0, w, h);
      const bgData = fCtx.getImageData(0, 0, w, h).data;

      const binarize = mode === 'binarize';
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        const bg = Math.max(38, (0.299 * bgData[i] + 0.587 * bgData[i + 1] + 0.114 * bgData[i + 2]));
        let norm = (gray[p] / bg) * 246;
        if (binarize) {
          norm = norm < 194 ? 0 : 255;
        } else {
          norm = norm > 224 ? 255 : Math.max(0, Math.min(255, (norm - 132) * 1.5 + 145));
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
     4. SPEC-GUARDED OCR-FUZZY CATALOG PRODUCT MATCHER
     ========================================================================= */

  function ocrFold(s) {
    return normalizeDigits(s)
      .toLowerCase()
      .replace(/0/g, 'o')
      .replace(/[1|]/g, 'l')
      .replace(/5/g, 's')
      .replace(/8/g, 'b');
  }

  function levenshteinBounded(a, b, maxDist) {
    if (a === b) return 0;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > maxDist) return maxDist + 1;
    let prev = new Array(lb + 1);
    let curr = new Array(lb + 1);
    for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) {
      curr[0] = i;
      let rowMin = i;
      for (let j = 1; j <= lb; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        if (curr[j] < rowMin) rowMin = curr[j];
      }
      if (rowMin > maxDist) return maxDist + 1;
      const tmp = prev; prev = curr; curr = tmp;
    }
    return prev[lb];
  }

  // Extract numeric technical specifications across ALL shop types:
  // Hardware (100mm, 1.5sqmm, 16A, 18V, 2-inch), Kirana (1kg, 5kg, 500ml, 250g),
  // Cotton/Textile (120gsm, 40s/60s count, 44in), Pharmacy (500mg, 650mg, 100mcg)
  function extractTechSpecs(str) {
    const out = new Map();
    const s = normalizeDigits(str || '').toLowerCase()
      .replace(/(\d+)\s*["”]/g, '$1inch')
      .replace(/(\d+(?:\.\d+)?)\s*sq\.?\s*mm/g, '$1sqmm')
      .replace(/(\d+(?:\.\d+)?)\s*-\s*(inch|in|mm|cm|m|kg|gm|g|ml|l|ltr|v|w|a|amp|way|core|gsm|mg|mcg|pc|pcs)\b/g, '$1$2');
    const re = /(\d+(?:\.\d+)?)\s*(mm|cm|sqmm|inch|in|ft|mtr|m|kg|gm|g|ml|ltr|l|v|w|a|amp|way|core|gsm|mg|mcg)\b/g;
    let m;
    while ((m = re.exec(s))) {
      let unit = m[2];
      if (unit === 'in') unit = 'inch';
      if (unit === 'ltr') unit = 'l';
      if (unit === 'gm') unit = 'g';
      if (unit === 'mtr') unit = 'm';
      if (unit === 'amp') unit = 'a';
      out.set(unit, parseFloat(m[1]));
    }
    // Textile yarn count (e.g. "40s", "60s", "2/40s")
    const yc = s.match(/\b(\d{2,3})s\b/);
    if (yc) out.set('yarncount', parseFloat(yc[1]));
    return out;
  }

  function fuzzyTokenSimilarity(a, b) {
    if (a === b) return 1;
    const fa = ocrFold(a), fb = ocrFold(b);
    if (fa === fb) return 0.96;
    const maxLen = Math.max(a.length, b.length);
    if (maxLen < 3) return 0;
    const d = levenshteinBounded(fa, fb, Math.min(2, Math.floor(maxLen / 3)));
    if (d <= 1 && maxLen >= 4) return 0.88;
    if (d <= 2 && maxLen >= 6) return 0.78;
    return 0;
  }

  /**
   * Matches an extracted bill item to the best product in the user's inventory.
   * Tolerates real-world OCR typos ("B0sch Ang1e Grlnder") while strictly guarding
   * conflicting dimensions/ratings ("16A" vs "32A", "1-inch" vs "2-inch").
   */
  function matchCatalogProduct(item, products) {
    if (!item || !products || !products.length) return { productId: '', score: 0, reason: '' };
    const norm = s => normalizeDigits(s).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    const squish = s => norm(s).replace(/ /g, '');
    const stripZero = s => s.replace(/^0+/, '');

    // 1. Exact SKU / Barcode / PartNumber (incl. UPC-A 12-digit <-> EAN-13 13-digit leading zero)
    const skuKey = squish(item.sku || item.barcode || '');
    if (skuKey && skuKey.length >= 3) {
      const skuNoZero = stripZero(skuKey);
      const byCode = products.find(p => {
        const keys = [p.sku, p.barcode, p.partNumber].filter(Boolean).map(squish);
        return keys.some(k => k === skuKey || (skuNoZero.length >= 8 && stripZero(k) === skuNoZero));
      });
      if (byCode) return { productId: byCode.id, score: 1.0, reason: 'SKU/Barcode' };
    }

    const n = norm(item.name);
    if (!n) return { productId: '', score: 0, reason: '' };
    const sq = squish(item.name);

    // 2. Exact normalized name match
    const exact = products.find(p => norm(p.name) === n || squish(p.name) === sq);
    if (exact) return { productId: exact.id, score: 0.99, reason: 'Exact' };

    // 3. Hybrid OCR-Fuzzy Token + Substring + Technical Spec Guard Scoring
    const itemTokens = norm(item.name).split(' ').filter(t => t.length >= 2);
    const itemSpecs = extractTechSpecs(item.name);

    let bestId = '', bestScore = 0, bestReason = '';
    for (const p of products) {
      const pn = norm(p.name);
      const psq = squish(p.name);
      const pTokens = norm(`${p.name} ${p.brand || ''} ${p.sku || ''}`).split(' ').filter(t => t.length >= 2);
      const pSpecs = extractTechSpecs(p.name);

      // Spec compatibility guard: if BOTH bill item and catalog item explicitly state
      // the SAME physical unit with DIFFERENT values (e.g. 2-inch vs 1-inch, 16A vs 32A),
      // they are distinct SKUs — never cross-match them!
      let specAdj = 0;
      let specConflict = false;
      itemSpecs.forEach((val, unit) => {
        if (pSpecs.has(unit)) {
          if (Math.abs(pSpecs.get(unit) - val) < 0.01) specAdj += 0.14;
          else specConflict = true;
        }
      });
      if (specConflict) continue;

      // Substring containment (only when specs don't conflict!)
      if (!specConflict && ((pn.includes(n) && n.length >= 5) || (n.includes(pn) && pn.length >= 5) || (sq.length >= 6 && psq.length >= 5 && (psq.includes(sq) || sq.includes(psq))))) {
        const subScore = Math.min(0.95, 0.86 + Math.max(0, specAdj));
        if (subScore > bestScore) { bestScore = subScore; bestId = p.id; bestReason = 'Name match'; }
        continue;
      }

      if (!itemTokens.length || !pTokens.length) continue;
      let hitSum = 0;
      for (const itTok of itemTokens) {
        let maxSim = 0;
        for (const pTok of pTokens) {
          const sim = fuzzyTokenSimilarity(itTok, pTok);
          if (sim > maxSim) maxSim = sim;
          if (maxSim === 1) break;
        }
        hitSum += maxSim;
      }
      const coverItem = hitSum / itemTokens.length;
      const coverProd = hitSum / Math.min(pTokens.length, itemTokens.length + 3);
      const score = 0.62 * coverItem + 0.38 * coverProd + specAdj;

      if (score > bestScore) {
        bestScore = score;
        bestId = p.id;
        bestReason = score >= 0.82 ? 'High match' : 'Fuzzy OCR';
      }
    }

    if (bestScore >= 0.58 && bestId) {
      return { productId: bestId, score: +Math.min(0.99, bestScore).toFixed(2), reason: bestReason };
    }
    return { productId: '', score: 0, reason: '' };
  }

  /**
   * Scores an extracted item array so Dual-Pass OCR always selects the most accurate result.
   */
  function scoreExtraction(items, products) {
    if (!items || !items.length) return 0;
    let score = 0;
    for (const it of items) {
      if (!it || !it.name || !(it.qty > 0)) continue;
      score += 10;
      if (it.confidence === 'high') score += 8;
      if (it.price > 0) score += 5;
      if (products && products.length) {
        const m = matchCatalogProduct(it, products);
        if (m.productId) score += 7;
      }
    }
    return score;
  }

  /* =========================================================================
     5. CATALOG-AWARE MULTIMODAL AI VISION (COMPRESS + MULTI-MODEL FALLBACK + MATH CHECK)
     ========================================================================= */

  function buildCatalogHint(products) {
    if (!products || !products.length) return '';
    const list = products.slice(0, 120).map(p => `${p.name}${p.sku ? ' [' + p.sku + ']' : ''}`).join('; ');
    return 'Existing store catalog (match handwritten/abbreviated items to these exact names/SKUs when they clearly refer to them): ' + list;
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

  // Downscale massive 4K phone camera shots to crisp 2048px JPEG (~350KB) for faster, cleaner AI Vision
  async function compressImageForVision(file, mime) {
    if (!mime.startsWith('image/') || typeof document === 'undefined' || !file || file.size < 450000) {
      return { blob: file, mime };
    }
    try {
      const c = await loadImageToCanvas(file, 1200, 2048);
      const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.88));
      if (blob && blob.size < file.size) return { blob, mime: 'image/jpeg' };
    } catch (e) {}
    return { blob: file, mime };
  }

  // Post-verify AI JSON output: normalize Devanagari digits & fix unit price if AI put lineTotal in price
  function sanitizeAiItems(arr) {
    if (!Array.isArray(arr)) return [];
    return arr
      .map(it => {
        const qty = cleanNum(it?.qty, true) || Number(it?.qty) || 0;
        let price = cleanNum(it?.price ?? it?.rate ?? it?.unitPrice, true) || Number(it?.price) || 0;
        const total = cleanNum(it?.total ?? it?.amount ?? it?.lineTotal, true) || Number(it?.total) || 0;
        // If AI returned line total in price AND total == price while qty > 1, check if price should be divided
        if (qty > 1 && price === 0 && total > 0) price = Math.round((total / qty) * 100) / 100;
        return {
          sku: String(it?.sku || '').trim().slice(0, 60),
          name: String(it?.name || '').trim().slice(0, 120),
          qty: Math.min(Math.max(qty, 0), 100000),
          price: Math.min(Math.max(price, 0), 10000000),
          confidence: 'high',
        };
      })
      .filter(it => it.name && it.qty > 0 && !NOISE_LINE_RE.test(it.name));
  }

  async function extractWithAiVision(file, mimeOverride, products, aiCfg) {
    const rawMime = mimeOverride || file.type || 'image/png';
    const prepared = await compressImageForVision(file, rawMime);
    const mime = prepared.mime;
    const b64 = await fileToBase64(prepared.blob);
    const catalogHint = buildCatalogHint(products);

    // 1. Server AI Vision Proxy (/api/vision) first if configured on server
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
          const items = sanitizeAiItems(j && j.items);
          if (items.length) return { items, engine: 'AI Vision (' + (j.provider || 'server') + ')' };
        }
      } catch (e) {}
    }

    // 2. Direct Browser AI Vision Key (Gemini natively reads Images + Multi-Page PDFs + Cursive Handwriting!)
    if (!aiCfg.apiKey || (aiCfg.provider !== 'gemini' && aiCfg.provider !== 'openai')) return null;

    const systemPrompt =
      'You are an expert retail, wholesale & hardware bill extractor. ' +
      'Extract EVERY purchased or sold product line item from ALL pages of this document — including cursive handwritten bills, Hinglish/Hindi-English bills, Devanagari numerals, faded thermal receipts, and complex multi-column GST PDFs. ' +
      'SELF-CHECK MATH: if quantity, unit rate, and line total appear, verify qty * rate ≈ line total (accounting for discount/GST) and ALWAYS put the PER-UNIT price in "price" (never the line total when qty > 1). Convert "dozen"/"darjan" to 12 units if priced per piece. ' +
      'NEVER include subtotals, grand totals, CGST/SGST/IGST/tax rows, HSN tax summaries, shipping, freight, round-off, discounts, bank details, or invoice headers. ' +
      'Return ONLY a valid JSON array of objects with keys: "sku" (string or ""), "name" (string, clean product name), "qty" (positive number), "price" (per-unit price number or 0), "total" (line total number or 0). ' +
      (catalogHint ? '\n' + catalogHint : '');

    try {
      let text = '';
      if (aiCfg.provider === 'gemini') {
        const models = Array.from(new Set([(aiCfg.model || 'gemini-2.5-flash').trim(), 'gemini-2.5-flash', 'gemini-2.0-flash']));
        for (const model of models) {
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
          if (resp.ok) {
            const j = await resp.json();
            text = j?.candidates?.[0]?.content?.parts?.[0]?.text || '';
            if (text) break;
          }
        }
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

      if (!text) return null;
      const m = text.match(/\[[\s\S]*\]/);
      const arr = JSON.parse(m ? m[0] : text);
      const items = sanitizeAiItems(arr);
      return items.length ? { items, engine: 'AI Vision (' + aiCfg.provider + ')' } : null;
    } catch (e) {
      return null;
    }
  }

  /* =========================================================================
     6. WHATSAPP / HINGLISH / QUICK TEXT ORDER PARSER
     ========================================================================= */

  function parseQuickTextOrder(rawText) {
    const normalized = normalizeDigits(rawText || '').replace(/\r\n?/g, '\n').trim();
    if (!normalized) return [];
    const lines = normalized.includes('\n') ? normalized.split('\n') : normalized.split(/[,;]+/);
    const unitPat = '(?:nos?|pcs?|pieces?|bags?|boxes?|packs?|pkts?|packets?|tins?|bottles?|btl|jars?|rolls?|sets?|pairs?|coils?|bundles?|bdl|kg|kgs|kilos?|gm|gms|grams?|quintal|qtl|tons?|ltr|ltrs|litres?|ml|m|mtr|mtrs?|ft|yards?|yds?|yd|gaj|gaz|thaan|than|thaans|bales?|hanks?|cones?|spools?|bolts?|sarees?|suits?|nag|nags|peti|katta|bori|dabba|patta|pouches?|sachets?|trays?|crates?|strips?|tubes?|vials?|tabs?|caps?|doz|dozen|darjan)';
    const out = [];

    for (let ln of lines) {
      // Strip ONLY real bullets (-, *, •) or numbered prefixes WITH punctuation (1., 2)), NEVER bare leading quantities!
      ln = ln.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim();
      if (!ln || ln.length < 2 || NOISE_LINE_RE.test(ln)) continue;

      // Pattern A: Pipe-separated "Qty: 4 | Bosch Grinder | Rs 2750" or "Cotton Poplin | 12.5 mtr | 140"
      if (ln.includes('|')) {
        const parts = ln.split('|').map(s => s.trim()).filter(Boolean);
        let name = '', qty = 0, price = 0, unit = '';
        for (const p of parts) {
          const qt = extractQtyToken(p);
          if (!qty && qt) { qty = qt.qty; unit = qt.unit || ''; continue; }
          if (/^(?:rs\.?|inr|₹|\$)/i.test(p)) { const pv = cleanNum(p, true); if (pv) { price = pv; continue; } }
          if (!name && /[a-z]{2}/i.test(p)) { name = p; continue; }
          const nv = cleanNum(p, true);
          if (nv) { if (!qty && nv <= 500) qty = nv; else if (!price) price = nv; }
        }
        if (name && qty > 0) { out.push({ name: name.slice(0, 90), qty, unit: unit.toLowerCase(), price, confidence: 'high' }); continue; }
      }

      // Pattern B: Parenthesized qty "Stanley Tape 5m (8 pcs) Rs.540" or "Pure Cotton Poplin (12.5 mtr) Rs.140"
      let m = ln.match(new RegExp(`^(.+?)\\s*\\(\\s*(\\d+(?:\\.\\d+)?)\\s*(${unitPat})?\\.?\\s*\\)(?:\\s*(?:@|rs\\.?|₹|\\$|=|-)?\\s*(\\d[\\d,]*(?:\\.\\d+)?))?$`, 'i'));
      if (m && /[a-z]{2}/i.test(m[1])) {
        const qty = parseFloat(m[2]);
        const unit = m[3] ? m[3].toLowerCase() : '';
        const price = m[4] ? (cleanNum(m[4], false) || 0) : 0;
        const name = m[1].trim();
        if (qty > 0 && name) { out.push({ name: name.slice(0, 90), qty, unit, price, confidence: 'high' }); continue; }
      }

      // Pattern C: Leading qty "5 kg toor dal @ 145", "12.5 mtr cotton poplin @ 140", "2x bosch grinder", "10 nag pvc pipe = 1450"
      m = ln.match(new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(?:x|×|\\*)?\\s*(?:(${unitPat})\\b\\.?\\s+)?(.+)$`, 'i'));
      if (m && /[a-z]{2}/i.test(m[3])) {
        const qty = parseFloat(m[1]);
        const unit = m[2] ? m[2].toLowerCase() : '';
        let price = 0;
        let name = m[3].trim();
        const pm = name.match(/\s*(?:@|rs\.?|₹|\$)\s*([\d,]+(?:\.\d+)?)\s*(?:\/\-)?\s*$/i);
        if (pm) { price = cleanNum(pm[1], false) || 0; name = name.slice(0, pm.index).trim(); }
        else {
          const eqm = name.match(/\s*=\s*(?:rs\.?|₹|\$)?\s*([\d,]+(?:\.\d+)?)\s*(?:\/\-)?\s*$/i);
          if (eqm) {
            const tot = cleanNum(eqm[1], false) || 0;
            price = qty > 0 ? Math.round((tot / qty) * 100) / 100 : tot;
            name = name.slice(0, eqm.index).trim();
          }
        }
        name = name.replace(/\s*[-:@=]\s*[\d,.]+$/, '').trim();
        if (qty > 0 && name) { out.push({ name: name.slice(0, 90), qty, unit, price, confidence: 'high' }); continue; }
      }

      // Pattern D: Trailing qty "cotton poplin white - 12.5 mtr @ 140", "toor dal : 2.5 kg", "bosch grinder x 2"
      m = ln.match(new RegExp(`^(.+?)\\s*(?:[-:=]|x|×|\\*|qty\\.?\\s*[:\\-]?)\\s*(\\d+(?:\\.\\d+)?)\\s*(${unitPat})?(?:\\s*(?:@|rs\\.?|₹|\\$|-)\\s*([\\d,]+(?:\\.\\d+)?))?(?:\\s*\\/\\-)?$`, 'i'));
      if (m && /[a-z]{2}/i.test(m[1])) {
        const qty = parseFloat(m[2]);
        const unit = m[3] ? m[3].toLowerCase() : '';
        const price = m[4] ? (cleanNum(m[4], false) || 0) : 0;
        const name = m[1].trim();
        if (qty > 0 && name) { out.push({ name: name.slice(0, 90), qty, unit, price, confidence: 'high' }); continue; }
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
    autoDeskewCanvas,
    extractWithAiVision,
    parseQuickTextOrder,
    matchCatalogProduct,
    scoreExtraction,
    extractTechSpecs,
    cleanNum,
    normalizeDigits,
    NOISE_LINE_RE,
    FOOTER_STOP_RE,
  };
})();
