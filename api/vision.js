// Vercel Serverless AI Vision Proxy (/api/vision) — v48
// Supports Images (JPG/PNG/WebP — including handwritten bills!) AND PDFs natively via Gemini!
// Keeps GEMINI_API_KEY / OPENAI_API_KEY safely on the server with validation,
// per-IP rate limiting, timeout guards, and structured JSON logging.

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 15;
const MAX_B64_CHARS = 12_000_000; // ~9 MB payload cap (supports multi-page PDFs & photos)
const ALLOWED_MIMES = new Set([
  'image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/gif', 'application/pdf',
]);
const buckets = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = buckets.get(ip) || { count: 0, resetAt: now + RATE_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + RATE_WINDOW_MS;
  }
  entry.count += 1;
  buckets.set(ip, entry);
  return { allowed: entry.count <= RATE_MAX_REQ, remaining: Math.max(0, RATE_MAX_REQ - entry.count), resetAt: entry.resetAt };
}

const BASE_PROMPT =
  'You are an expert retail, wholesale & hardware bill extractor. ' +
  'Extract EVERY purchased or sold product line item from ALL pages of this document — including cursive handwritten bills, Hinglish/Hindi-English bills, Devanagari numerals, faded thermal receipts, and complex multi-column GST PDFs. ' +
  'SELF-CHECK MATH: if quantity, unit rate, and line total appear, verify qty * rate ≈ line total (accounting for discount/GST) and ALWAYS put the PER-UNIT price in "price" (never the line total when qty > 1). Convert "dozen"/"darjan" to 12 units if priced per piece. ' +
  'NEVER include subtotals, grand totals, CGST/SGST/IGST/tax rows, HSN tax summaries, shipping, freight, round-off, discounts, bank details, or invoice headers. ' +
  'Return ONLY a JSON array of objects with keys: "sku" (string or ""), "name" (string, clean product name), "qty" (positive number), "price" (per-unit price number or 0), "total" (line total number or 0).';

export default async function handler(req, res) {
  const started = Date.now();
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const rl = checkRateLimit(ip);
  res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
  if (!rl.allowed) {
    console.log(JSON.stringify({ level: 'warn', event: 'vision_rate_limited', ip }));
    return res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute and retry.' });
  }

  const body = req.body || {};
  const mime = String(body.mime || '').toLowerCase();
  const fileBase64 = String(body.fileBase64 || body.imageBase64 || '');
  const requestedProvider = String(body.provider || '').toLowerCase();
  const catalogHint = String(body.catalogHint || '').slice(0, 4000);

  if (!ALLOWED_MIMES.has(mime)) {
    return res.status(400).json({ error: 'Unsupported MIME type. Allowed: PNG, JPG, WebP, PDF.' });
  }
  if (!fileBase64 || fileBase64.length > MAX_B64_CHARS || !/^[A-Za-z0-9+/=\s]+$/.test(fileBase64)) {
    return res.status(400).json({ error: 'Invalid or oversized file payload (max 9 MB).' });
  }

  const geminiKey = process.env.GEMINI_API_KEY || '';
  const openaiKey = process.env.OPENAI_API_KEY || '';
  // PDFs natively require Gemini (OpenAI chat vision only accepts images)
  const provider =
    mime === 'application/pdf' ? (geminiKey ? 'gemini' : '') :
    (requestedProvider === 'openai' && openaiKey) ? 'openai' :
    (requestedProvider === 'gemini' && geminiKey) ? 'gemini' :
    geminiKey ? 'gemini' : openaiKey ? 'openai' : '';

  if (!provider) {
    return res.status(503).json({ error: 'Server AI Vision key not configured. Falling back to local OCR.' });
  }

  const prompt = catalogHint ? `${BASE_PROMPT}\n${catalogHint}` : BASE_PROMPT;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 35_000);

  try {
    let rawText = '';
    if (provider === 'gemini') {
      const models = Array.from(new Set([process.env.GEMINI_MODEL || 'gemini-2.5-flash', 'gemini-2.5-flash', 'gemini-2.0-flash']));
      let lastErr = null;
      for (const model of models) {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ctrl.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: fileBase64 } }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
            }),
          }
        );
        if (resp.ok) {
          const j = await resp.json();
          rawText = j?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (rawText) break;
        } else {
          lastErr = new Error(`Gemini upstream ${resp.status} (${model})`);
        }
      }
      if (!rawText && lastErr) throw lastErr;
    } else {
      const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
        signal: ctrl.signal,
        body: JSON.stringify({
          model,
          temperature: 0.1,
          messages: [
            { role: 'system', content: prompt },
            { role: 'user', content: [{ type: 'text', text: 'Extract all product line items as a JSON array.' }, { type: 'image_url', image_url: { url: `data:${mime};base64,${fileBase64}` } }] },
          ],
        }),
      });
      if (!resp.ok) throw new Error(`OpenAI upstream ${resp.status}`);
      const j = await resp.json();
      rawText = j?.choices?.[0]?.message?.content || '';
    }

    const match = rawText.match(/\[[\s\S]*\]/);
    const parsed = JSON.parse(match ? match[0] : rawText);
    if (!Array.isArray(parsed)) throw new Error('Invalid AI JSON structure');

    const items = parsed
      .map((it) => {
        const qty = Math.min(Math.max(Number(it?.qty) || 0, 0), 100000);
        let price = Math.min(Math.max(Number(it?.price ?? it?.rate ?? it?.unitPrice) || 0, 0), 10000000);
        const total = Math.min(Math.max(Number(it?.total ?? it?.amount) || 0, 0), 100000000);
        if (qty > 1 && price === 0 && total > 0) price = Math.round((total / qty) * 100) / 100;
        return {
          sku: String(it?.sku || '').trim().slice(0, 60),
          name: String(it?.name || '').trim().slice(0, 120),
          qty,
          price,
        };
      })
      .filter((it) => it.name && it.qty > 0);

    console.log(JSON.stringify({ level: 'info', event: 'vision_ok', provider, mime, items: items.length, ms: Date.now() - started }));
    return res.status(200).json({ provider, items, latencyMs: Date.now() - started });
  } catch (err) {
    console.log(JSON.stringify({ level: 'error', event: 'vision_err', provider, mime, msg: String(err?.message || err), ms: Date.now() - started }));
    return res.status(502).json({ error: 'Upstream AI Vision unavailable. Falling back to local OCR.' });
  } finally {
    clearTimeout(timer);
  }
}
