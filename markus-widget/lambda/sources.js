'use strict';
const config = require('./config');
/** Freie APIs ohne Key, verifiziert per curl am 25.12.2026:
 *  - Open-Meteo Wetter Magden: OK
 *  - Frankfurter (ECB-Kurse) api.frankfurter.dev: OK, letzter Kurs 24.12.2026
 *  - Yahoo Finance Chart ACN: OK, aber inoffiziell -> Fallback '–' bei Block.
 *    Stooq wurde am 25.12.2026 per Bot-Check blockiert, darum nicht genutzt.
 *  Jede Quelle einzeln best effort: Fehler = Feld fehlt, Rest läuft. */
async function getJson(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}
async function fetchWetter(fetchImpl = fetch) {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${config.lat}&longitude=${config.lon}`
    + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Europe%2FZurich&forecast_days=4';
  const j = await getJson(u, fetchImpl);
  return { temp: j.current.temperature_2m, gefuehlt: j.current.apparent_temperature,
    code: j.current.weather_code, wind: j.current.wind_speed_10m,
    tage: j.daily.time.map((datum, i) => ({ datum, code: j.daily.weather_code[i],
      max: j.daily.temperature_2m_max[i], min: j.daily.temperature_2m_min[i] })) };
}
async function fetchFx(fetchImpl = fetch) {
  const end = new Date(); const start = new Date(Date.now() - 30 * 864e5);
  const iso = d => d.toISOString().slice(0, 10);
  const j = await getJson(`https://api.frankfurter.dev/v1/${iso(start)}..${iso(end)}?base=CHF&symbols=EUR,USD`, fetchImpl);
  const dates = Object.keys(j.rates).sort();
  const first = j.rates[dates[0]]; const last = j.rates[dates[dates.length - 1]];
  const pct = c => (last[c] / first[c] - 1) * 100;
  return { eur: last.EUR, usd: last.USD, eurPct30: pct('EUR'), usdPct30: pct('USD'), datum: dates[dates.length - 1],
    eurHistory: dates.map(d => j.rates[d].EUR), usdHistory: dates.map(d => j.rates[d].USD), fxDates: dates };
}
async function fetchAcn(fetchImpl = fetch) {
  const j = await getJson('https://query1.finance.yahoo.com/v8/finance/chart/ACN?range=1mo&interval=1d', fetchImpl);
  const r = j.chart.result[0];
  const pairs = (r.timestamp || []).map((t,i)=>[t, r.indicators.quote[0].close[i]])
    .filter(([,c]) => c !== null && c !== undefined);
  const closes = pairs.map(([,c])=>c);
  const dates = pairs.map(([t])=>new Date(t*1000).toISOString().slice(0,10));
  return { preis: r.meta.regularMarketPrice,
    pct30: closes.length > 1 ? (closes[closes.length - 1] / closes[0] - 1) * 100 : null, history: closes, dates };
}
async function fetchAll(fetchImpl = fetch) {
  const out = {};
  for (const [key, fn] of [['wetter', fetchWetter], ['fx', fetchFx], ['acn', fetchAcn]]) {
    try { out[key] = await fn(fetchImpl); }
    catch (e) { console.error(`Quelle ${key} fehlgeschlagen:`, e.message); }
  }
  return out;
}
module.exports = { fetchAll, fetchWetter, fetchFx, fetchAcn };
