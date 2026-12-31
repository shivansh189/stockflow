// Vercel Serverless AI Vision Proxy (/api/vision)
// Keeps GEMINI_API_KEY / OPENAI_API_KEY on the server with input validation,
// per-IP rate limiting, timeout guards, and structured JSON logging.

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 12;
const MAX_B64_CHARS = 8_000_000; // ~6 MB image payload cap
const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/gif']);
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

const PROMPT =
  'Extract every purchased or sold product line item from this bill. ' +
  'Do NOT include subtotals, grand totals, GST/tax rows, shipping, discounts, or invoice metadata. ' +
  'Return ONLY a JSON array of objects with keys: "sku" (string or ""), "name" (string), "qty" (positive number), "price" (unit price number or 0).';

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
  const imageBase64 = String(body.imageBase64 || '');
  const requestedProvider = String(body.provider || '').toLowerCase();

  if (!ALLOWED_MIMES.has(mime)) {
    return res.status(400).json({ error: 'Unsupported image MIME type.' });
  }
  if (!imageBase64 || imageBase64.length > MAX_B64_CHARS || !/^[A-Za-z0-9+/=\s]+$/.test(imageBase64)) {
    return res.status(400).json({ error: 'Invalid or oversized image payload (max 6 MB).' });
  }

  const geminiKey = process.env.GEMINI_API_KEY || '';
  const openaiKey = process.env.OPENAI_API_KEY || '';
  const provider =
    (requestedProvider === 'openai' && openaiKey) ? 'openai' :
    (requestedProvider === 'gemini' && geminiKey) ? 'gemini' :
    geminiKey ? 'gemini' : openaiKey ? 'openai' : '';

  if (!provider) {
    return res.status(503).json({ error: 'Server AI Vision key not configured. Falling back to local OCR.' });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);

  try {
    let rawText = '';
    if (provider === 'gemini') {
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: imageBase64 } }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
          }),
        }
      );
      if (!resp.ok) throw new Error(`Gemini upstream ${resp.status}`);
      const j = await resp.json();
      rawText = j?.candidates?.[0]?.content?.parts?.[0]?.text || '';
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
            { role: 'system', content: PROMPT },
            { role: 'user', content: [{ type: 'text', text: 'Extract all line items as JSON array.' }, { type: 'image_url', image_url: { url: `data:${mime};base64,${imageBase64}` } }] },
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
      .map((it) => ({
        sku: String(it?.sku || '').trim().slice(0, 60),
        name: String(it?.name || '').trim().slice(0, 120),
        qty: Math.min(Math.max(Number(it?.qty) || 0, 0), 100000),
        price: Math.min(Math.max(Number(it?.price) || 0, 0), 10000000),
      }))
      .filter((it) => it.name && it.qty > 0);

    console.log(JSON.stringify({ level: 'info', event: 'vision_ok', provider, items: items.length, ms: Date.now() - started }));
    return res.status(200).json({ provider, items, latencyMs: Date.now() - started });
  } catch (err) {
    console.log(JSON.stringify({ level: 'error', event: 'vision_err', provider, msg: String(err?.message || err), ms: Date.now() - started }));
    return res.status(502).json({ error: 'Upstream AI Vision unavailable. Falling back to local OCR.' });
  } finally {
    clearTimeout(timer);
  }
}
