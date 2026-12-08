// Vercel Serverless Function: Google OAuth 2.0 Login & Callback untuk Google Health API
// Mendukung Environment Variables Vercel (GOOGLE_HEALTH_CLIENT_ID & GOOGLE_HEALTH_CLIENT_SECRET)
// atau fallback ke FITBIT_CLIENT_ID / FITBIT_CLIENT_SECRET maupun kredensial dari UI.

function getBaseUrl(req) {
  const proto = (req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return `${proto}://${host}`;
}

function safeReturnUrl(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch (_) {}
  return fallback;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const baseUrl = getBaseUrl(req);
  const code = req.query.code ? String(req.query.code) : '';
  const oauthError = req.query.error ? String(req.query.error) : '';

  let returnTo = baseUrl;
  let customClientId = req.query.client_id ? String(req.query.client_id).trim() : '';
  let customClientSecret = req.query.client_secret ? String(req.query.client_secret).trim() : '';

  if (req.query.state) {
    try {
      const parsedState = JSON.parse(Buffer.from(String(req.query.state), 'base64url').toString('utf8'));
      returnTo = safeReturnUrl(parsedState.returnTo, baseUrl);
      if (!customClientId && parsedState.client_id) customClientId = String(parsedState.client_id).trim();
      if (!customClientSecret && parsedState.client_secret) customClientSecret = String(parsedState.client_secret).trim();
    } catch (_) {
      returnTo = safeReturnUrl(req.query.returnTo, baseUrl);
    }
  } else if (req.query.returnTo) {
    returnTo = safeReturnUrl(req.query.returnTo, baseUrl);
  }

  const clientId = process.env.GOOGLE_HEALTH_CLIENT_ID || process.env.FITBIT_CLIENT_ID || customClientId;
  const clientSecret = process.env.GOOGLE_HEALTH_CLIENT_SECRET || process.env.FITBIT_CLIENT_SECRET || customClientSecret;
  const redirectUri = process.env.GOOGLE_HEALTH_REDIRECT_URI || `${baseUrl}/api/tracker-auth`;

  if (!clientId || !clientSecret) {
    const sep = returnTo.includes('?') ? '&' : '?';
    return res.redirect(302, `${returnTo}${sep}tracker_error=not_configured&provider=google_health`);
  }

  if (oauthError) {
    const sep = returnTo.includes('?') ? '&' : '?';
    return res.redirect(302, `${returnTo}${sep}tracker_error=${encodeURIComponent(oauthError)}&provider=google_health`);
  }

  // LANGKAH 1: Arahkan ke Google OAuth 2.0 dengan scope Google Health API
  if (!code) {
    const state = Buffer.from(JSON.stringify({
      returnTo,
      provider: 'fitbit',
      client_id: customClientId || '',
      client_secret: customClientSecret || ''
    })).toString('base64url');

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'consent');
    authUrl.searchParams.set('scope', [
      'https://www.googleapis.com/auth/health.activity.read',
      'https://www.googleapis.com/auth/health.fitness.read'
    ].join(' '));
    authUrl.searchParams.set('state', state);
    return res.redirect(302, authUrl.toString());
  }

  // LANGKAH 2: Tukar authorization code dengan Access Token & Refresh Token Google
  try {
    const tokenParams = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    });
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenParams.toString()
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Gagal menukar kode OAuth Google Health API');
    }

    const payload = {
      provider: 'fitbit',
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token || '',
      expires_at: Math.floor(Date.now() / 1000) + (Number(tokenData.expires_in) || 3600)
    };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const cleanReturn = returnTo.split('#')[0];
    return res.redirect(302, `${cleanReturn}#tracker_auth=${encoded}`);
  } catch (err) {
    const sep = returnTo.includes('?') ? '&' : '?';
    return res.redirect(302, `${returnTo}${sep}tracker_error=${encodeURIComponent(err.message || 'oauth_failed')}&provider=google_health`);
  }
}
