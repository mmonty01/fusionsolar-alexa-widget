'use strict';
/** Tesla-Widget Lambda (Node >=18, keine Dependencies).
 *  Empfaengt POST vom NAS-Push-Container (Function URL, Header x-tesla-secret),
 *  formatiert nach Vorschau v10 und pusht in den Alexa Data Store
 *  (Namespace "Tesla", Key "status") wie Solar/PostAuto.
 *  Env: PUSH_SECRET, ALEXA_CLIENT_ID, ALEXA_CLIENT_SECRET, ALEXA_USER_ID,
 *       optional ALEXA_API_ENDPOINT, PRICE_CHF_KWH (Default 0.30).
 *  Secrets nur in der AWS-Konsole setzen, nie in den Chat. */
const crypto = require('crypto');
const { toDisplay } = require('./format');
const IMAGES = require('./images');
const { sparkPngBuffer } = require('./sparkpng');

const ALLOWED = ['display_name','model','state','battery_level','usable_battery_level',
  'rated_battery_range_km','charging_state','charger_power','plugged_in','odometer',
  'version','update_available','charge_limit_soc','km_today','km_week','km_month',
  'consumption_kwh_100km','over80_hours'];

function secretOk(given) {
  const want = process.env.PUSH_SECRET || '';
  if (!want || !given || given.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(want));
}
function sanitize(payload) {
  const cars = (Array.isArray(payload.cars) ? payload.cars : []).slice(0, 4).map((car) => {
    const out = {};
    for (const k of ALLOWED) if (car && car[k] !== undefined) out[k] = car[k];
    return out; // kein Standort, keine VIN, keine Tokens
  });
  return { cars, solar_kw: payload.solar_kw, solar_grid_kw: payload.solar_grid_kw,
    solar_stale: payload.solar_stale };
}
async function pushToDataStore(display) {
  const body = new URLSearchParams({ grant_type: 'client_credentials',
    client_id: process.env.ALEXA_CLIENT_ID || '', client_secret: process.env.ALEXA_CLIENT_SECRET || '',
    scope: 'alexa::datastore' });
  const tok = await fetch('https://api.amazon.com/auth/o2/token',
    { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  if (!tok.ok) throw new Error(`LWA-Token HTTP ${tok.status}`);
  const { access_token } = await tok.json();
  const endpoint = process.env.ALEXA_API_ENDPOINT || 'https://api.eu.amazonalexa.com';
  const res = await fetch(`${endpoint}/v1/datastore/commands`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ commands: [{ type: 'PUT_OBJECT', namespace: 'Tesla', key: 'status', content: display }],
      target: { type: 'USER', id: process.env.ALEXA_USER_ID } }),
  });
  if (!res.ok) throw new Error(`Data-Store-Push HTTP ${res.status} ${await res.text()}`);
}
// Live-Solar (von Solar-Lambda, alle 5 Min) + letzte Autos (vom NAS, alle 5 Min)
// im warmen Container mergen. Frueher kam solar_kw manuell aus der Compose
// (Demo 4.2 kW) - das wird ignoriert, sobald Live-Daten da sind.
let liveSolar = null;
let lastCarsPayload = null;
let lastCarsAt = null, lastSolarAt = null, lastPushAt = null, lastError = null;
const SOLAR_MAX_MS = 20 * 60 * 1000;
function mergedPayload(base) {
  const fresh = liveSolar && Date.now() - liveSolar.at < SOLAR_MAX_MS;
  return { ...base, solar_kw: fresh ? liveSolar.solar_kw : null,
    solar_grid_kw: fresh ? liveSolar.solar_grid_kw : null,
    solar_stale: fresh ? liveSolar.solar_stale : false, solar_live: Boolean(fresh) };
}
exports.handler = async (event) => {
  const method = event.requestContext?.http?.method || event.httpMethod || 'POST';
  const img = event.queryStringParameters?.img;
  // Markus-Widget Sparkline-PNG: ?spark=acn&c=FF5C6C&v=240,235,226
  // (APL Image rendert keine data:-URIs, HTTPS wie Tesla-Icons.)
  if (method === 'GET' && event.queryStringParameters?.spark) {
    const q = event.queryStringParameters;
    const vals = String(q.v || '').split(',').map(Number)
      .filter(x => isFinite(x)).slice(0, 60);
    const color = /^[0-9a-f]{6}$/i.test(q.c || '') ? '#' + q.c : '#9AA3B2';
    return { statusCode: 200, isBase64Encoded: true,
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' },
      body: sparkPngBuffer(vals, color).toString('base64') };
  }
  if (method === 'GET' && IMAGES[img]) {
    return { statusCode: 200, isBase64Encoded: true,
      headers: { 'Content-Type': (img === 'plug-green' || img === 'bolt-yellow' || img === 'transparent' || img.startsWith('bar-')) ? 'image/png' : 'image/jpeg', 'Cache-Control': 'public, max-age=86400' },
      body: IMAGES[img] };
  }
  const headers = event.headers || {};
  if (!secretOk(headers['x-tesla-secret'] || headers['X-Tesla-Secret']))
    return { statusCode: 401, body: 'unauthorized' };
  let payload;
  try { payload = JSON.parse(event.body || '{}'); }
  catch { return { statusCode: 400, body: 'bad json' }; }
  if (payload.health) return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true, lastCarsAt, lastSolarAt, lastPushAt, lastError, hasCars: Boolean(lastCarsPayload) }) };
  try {
  if (payload.solar_only) { lastSolarAt = new Date().toISOString();
    liveSolar = { at: Date.now(), solar_kw: payload.solar_kw ?? null,
      solar_grid_kw: payload.solar_grid_kw ?? null, solar_stale: Boolean(payload.solar_stale) };
    if (!lastCarsPayload) return { statusCode: 200, body: JSON.stringify({ ok: true, solarCached: true }) };
    const display = toDisplay(mergedPayload(lastCarsPayload));
    await pushToDataStore(display); lastPushAt = new Date().toISOString();
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true, updatedAt: display.updatedAt, solarLive: true }) };
  }
  lastCarsPayload = sanitize(payload); lastCarsAt = new Date().toISOString();
  const display = toDisplay(mergedPayload(lastCarsPayload));
  await pushToDataStore(display); lastPushAt = new Date().toISOString();
  return { statusCode: 200, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ok: true, updatedAt: display.updatedAt }) };
  } catch (e) { lastError = String(e && e.message || e); console.error('Tesla push error', lastError);
    return { statusCode: 500, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: false, error: lastError }) }; }
};
exports._sanitize = sanitize;
