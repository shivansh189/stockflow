// Vercel Serverless Health Check Endpoint (/api/health)
export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    status: 'ok',
    service: 'stockflow',
    version: '50',
    release: '2.3.0',
    timestamp: new Date().toISOString(),
    region: process.env.VERCEL_REGION || 'local',
    serverAiVision: {
      enabled: hasGemini || hasOpenAI,
      providers: [hasGemini ? 'gemini' : null, hasOpenAI ? 'openai' : null].filter(Boolean),
    },
  });
}
