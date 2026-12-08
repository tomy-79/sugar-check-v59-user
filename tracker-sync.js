// Vercel Serverless Function: Sinkronisasi Data Aktivitas Harian via Google Health API
async function refreshGoogleToken(refreshToken, customClientId = '', customClientSecret = '') {
  const clientId = process.env.GOOGLE_HEALTH_CLIENT_ID || process.env.FITBIT_CLIENT_ID || customClientId;
  const clientSecret = process.env.GOOGLE_HEALTH_CLIENT_SECRET || process.env.FITBIT_CLIENT_SECRET || customClientSecret;
  if (!clientId || !clientSecret || !refreshToken) return null;

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.access_token) return null;
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token || refreshToken,
    expires_at: Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600)
  };
}

function getTodayStartAndEndIso() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  return {
    startTime: start.toISOString(),
    endTime: now.toISOString()
  };
}

function sumNumericFromData(obj, keys = []) {
  let total = 0;
  if (!obj || typeof obj !== 'object') return 0;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'number' && Number.isFinite(v)) total += v;
    else if (v && typeof v === 'object') {
      if (typeof v.value === 'number' && Number.isFinite(v.value)) total += v.value;
      if (typeof v.inCalories === 'number' && Number.isFinite(v.inCalories)) total += v.inCalories;
      if (typeof v.count === 'number' && Number.isFinite(v.count)) total += v.count;
      if (typeof v.steps === 'number' && Number.isFinite(v.steps)) total += v.steps;
      if (typeof v.durationMillis === 'number' && Number.isFinite(v.durationMillis)) total += v.durationMillis / 60000;
    }
  }
  return total;
}


async function syncStravaActivities(accessToken) {
  const startOfDayEpoch = Math.floor(new Date(new Date().setHours(0, 0, 0, 0)).getTime() / 1000);
  const url = `https://www.strava.com/api/v3/athlete/activities?after=${startOfDayEpoch}&per_page=30`;
  const res = await fetch(url, {
    headers: { 'Authorization': `Bearer ${accessToken}` }
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Strava API status ${res.status}: ${txt.slice(0, 120)}`);
  }
  const activities = await res.json();
  let walkSteps = 0;
  let runSteps = 0;
  let standMinutes = 0;
  let distanceM = 0;
  let caloriesOut = 0;

  for (const act of (Array.isArray(activities) ? activities : [])) {
    const type = String(act.type || act.sport_type || '').toLowerCase();
    const dist = Math.max(0, Number(act.distance) || 0);
    const movingMin = Math.max(0, Math.round((Number(act.moving_time) || 0) / 60));
    const cal = Math.max(0, Number(act.calories) || (Number(act.kilojoules) ? Number(act.kilojoules) * 0.239 : 0));
    distanceM += dist;
    standMinutes += movingMin;
    caloriesOut += cal;
    if (type.includes('run')) {
      runSteps += dist > 0 ? Math.round(dist / 1.05) : movingMin * 140;
    } else {
      walkSteps += dist > 0 ? Math.round(dist / 0.72) : movingMin * 100;
    }
  }
  if (caloriesOut === 0) {
    caloriesOut = Math.round(walkSteps * 0.038 + runSteps * 0.088 + standMinutes * 0.65);
  }
  return {
    calories_out_kcal: Math.round(caloriesOut),
    walk_steps: Math.round(walkSteps),
    run_steps: Math.round(runSteps),
    stand_minutes: Math.round(standMinutes),
    distance_km: Number((distanceM / 1000).toFixed(1)),
    last_synced_at: new Date().toISOString()
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  const body = req.body || {};
  let accessToken = String(body.access_token || '').trim();
  const refreshToken = String(body.refresh_token || '').trim();
  const customClientId = String(body.fitbit_client_id || body.client_id || '').trim();
  const customClientSecret = String(body.fitbit_client_secret || body.client_secret || '').trim();
  let updatedTokens = null;

  const provider = String(body.provider || 'fitbit').toLowerCase();
  if (!accessToken) {
    return res.status(400).json({ ok: false, error: `Token ${provider === 'strava' ? 'Strava' : 'Fitbit / Health'} API tidak valid. Silakan hubungkan ulang.` });
  }
  if (provider === 'strava') {
    try {
      const metrics = await syncStravaActivities(accessToken);
      return res.status(200).json({ ok: true, provider: 'strava', metrics });
    } catch (err) {
      return res.status(502).json({ ok: false, error: err.message || 'Gagal sinkronisasi aktivitas Strava.' });
    }
  }

  try {
    const { startTime, endTime } = getTodayStartAndEndIso();
    const aggregatePayload = {
      startTime,
      endTime,
      dataTypes: [
        'STEPS',
        'ACTIVE_CALORIES_BURNED',
        'TOTAL_CALORIES_BURNED',
        'ACTIVE_MINUTES'
      ]
    };

    let apiRes = await fetch('https://health.googleapis.com/v4/aggregateData:aggregate', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(aggregatePayload)
    });

    if (apiRes.status === 401 && refreshToken) {
      updatedTokens = await refreshGoogleToken(refreshToken, customClientId, customClientSecret);
      if (updatedTokens) {
        accessToken = updatedTokens.access_token;
        apiRes = await fetch('https://health.googleapis.com/v4/aggregateData:aggregate', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(aggregatePayload)
        });
      }
    }

    if (!apiRes.ok) {
      const errText = await apiRes.text().catch(() => '');
      return res.status(apiRes.status).json({
        ok: false,
        error: `Google Health API mengembalikan status ${apiRes.status}. Pastikan Google Health API sudah aktif di Google Cloud dan scope sudah diizinkan. ${errText.slice(0, 120)}`
      });
    }

    const data = await apiRes.json();
    let totalSteps = 0;
    let caloriesOut = 0;
    let activeMinutes = 0;

    const buckets = Array.isArray(data?.buckets) ? data.buckets : (Array.isArray(data?.results) ? data.results : [data]);
    for (const b of buckets) {
      if (!b || typeof b !== 'object') continue;
      totalSteps += sumNumericFromData(b, ['steps', 'stepCount', 'STEPS', 'count']);
      caloriesOut += sumNumericFromData(b, ['activeCaloriesBurned', 'totalCaloriesBurned', 'calories', 'ACTIVE_CALORIES_BURNED', 'TOTAL_CALORIES_BURNED']);
      activeMinutes += sumNumericFromData(b, ['activeMinutes', 'ACTIVE_MINUTES', 'durationMinutes']);

      if (Array.isArray(b.dataset)) {
        for (const ds of b.dataset) {
          const dtype = String(ds.dataTypeName || ds.dataType || '').toUpperCase();
          const pts = Array.isArray(ds.point) ? ds.point : (Array.isArray(ds.points) ? ds.points : []);
          for (const pt of pts) {
            const vals = Array.isArray(pt.value) ? pt.value : [pt.value];
            for (const item of vals) {
              const num = typeof item === 'number' ? item : Number(item?.fpVal ?? item?.intVal ?? item?.numericValue ?? 0);
              if (!Number.isFinite(num)) continue;
              if (dtype.includes('STEP')) totalSteps += num;
              else if (dtype.includes('CALOR')) caloriesOut += num;
              else if (dtype.includes('MINUTE') || dtype.includes('ACTIVE')) activeMinutes += num;
            }
          }
        }
      }
    }

    const estRunSteps = activeMinutes >= 15 ? Math.min(Math.round(totalSteps), Math.round(activeMinutes * 80)) : 0;
    const estWalkSteps = Math.max(0, Math.round(totalSteps) - estRunSteps);

    return res.status(200).json({
      ok: true,
      provider: 'fitbit',
      metrics: {
        calories_out_kcal: Math.round(caloriesOut),
        walk_steps: estWalkSteps,
        run_steps: estRunSteps,
        stand_minutes: Math.round(activeMinutes),
        last_synced_at: new Date().toISOString()
      },
      tokens: updatedTokens
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Gagal sinkronisasi data dari Google Health API.' });
  }
}
