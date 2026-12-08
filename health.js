export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  const configured = Boolean(
    (process.env.GOOGLE_HEALTH_CLIENT_ID && process.env.GOOGLE_HEALTH_CLIENT_SECRET) ||
    (process.env.FITBIT_CLIENT_ID && process.env.FITBIT_CLIENT_SECRET)
  );
  return res.status(200).json({
    ok: true,
    service: 'Sugar Check! Gulu AI & Google Health API Proxy',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    fitbitConfigured: configured,
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  });
}
