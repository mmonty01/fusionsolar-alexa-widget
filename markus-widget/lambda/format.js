'use strict';
const config = require('./config');

const WMO = {0:'Sonne',1:'meist sonnig',2:'wolkig',3:'bewölkt',45:'Nebel',48:'Nebel',
  51:'Nieselregen',53:'Nieselregen',55:'Nieselregen',61:'Regen',63:'Regen',65:'Regen',
  66:'Regen',67:'Regen',71:'Schnee',73:'Schnee',75:'Schnee',77:'Schnee',80:'Schauer',
  81:'Schauer',82:'Schauer',85:'Schneeschauer',86:'Schneeschauer',95:'Gewitter',96:'Gewitter',99:'Gewitter'};
const TAGE = ['So','Mo','Di','Mi','Do','Fr','Sa'];
const MONATE = ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];

function zurichNow(now = new Date()) {
  return new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Zurich' }));
}
function dayDiff(a, b) { // b - a in Tagen, Datumsstrings YYYY-MM-DD
  return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
}
function isoDay(d) { return d.toISOString().slice(0, 10); }
function kurzDatum(iso) { const [, m, t] = iso.split('-'); return `${+t}.${+m}.`; }
function pctText(p) {
  if (p === null || p === undefined || !isFinite(p)) return '–';
  return `${p >= 0 ? '+' : ''}${p.toFixed(1)} %`;
}
function pctColor(p) { return p === null || p === undefined ? '#9AA3B2' : (p >= 0 ? '#2EE66B' : '#FF5C6C'); }

/** 30-Tage-Verlauf -> glatte Sparkline-Kurve als SVG/AVG-Pfad.
 *  Viewport 300x28, Catmull-Rom -> Bezier, Normierung min..max.
 *  Lambda liefert Pfad-Strings, Widget zeichnet per VectorGraphic (AVG). */
function sparkPoints(values) {
  const v = (values || []).filter(x => typeof x === 'number' && isFinite(x));
  if (v.length < 2) return [[0,14],[300,14]];
  const min = Math.min(...v), max = Math.max(...v), span = (max - min) || 1;
  return v.map((x,i) => [Math.round(i * 300 / (v.length - 1) * 10) / 10,
    Math.round((25 - (x - min) / span * 22) * 10) / 10]); // y 3..25
}
function sparkPath(values) {
  const p = sparkPoints(values);
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0,i-1)], p1 = p[i], p2 = p[i+1], p3 = p[Math.min(p.length-1,i+2)];
    const c1 = [p1[0] + (p2[0]-p0[0])/6, p1[1] + (p2[1]-p0[1])/6];
    const c2 = [p2[0] - (p3[0]-p1[0])/6, p2[1] - (p3[1]-p1[1])/6];
    const r = n => Math.round(n*10)/10;
    d += ` C${r(c1[0])} ${r(c1[1])} ${r(c2[0])} ${r(c2[1])} ${p2[0]} ${p2[1]}`;
  }
  return d;
}
function sparkFill(values) { return sparkPath(values) + ' L300 28 L0 28 Z'; }

/** Sparkline-PNG per HTTPS (Tesla-Lambda-Endpunkt ?spark=...&v=Werte):
 *  APL Image rendert data:-URIs nicht (Simulator 26.12.2026: Datasource
 *  hatte acn/eur/usdSparkImg, Kurven leer). Werte in der URL = Cache-Bust
 *  und exakt die gepushten Daten, kein Fetch im Bild-Request. */
const SPARK_BASE = process.env.SPARK_IMG_BASE ||
  'https://TESLA-LAMBDA-URL-PLATZHALTER';
function sparkImgUrl(prefix, values, color) {
  const v = (values || []).filter(x => typeof x === 'number' && isFinite(x))
    .slice(0, 60).map(x => Math.round(x * 10000) / 10000).join(',');
  const c = String(color || '#9AA3B2').replace('#', '');
  return `${SPARK_BASE}/?spark=${prefix}&c=${c}&v=${v}`;
}
function sparkFields(prefix, values, dates, fmt, color) {
  const v = (values || []).filter(x => typeof x === 'number' && isFinite(x));
  const d0 = dates && dates[0] ? kurzDatum(dates[0]) + ' ' : '';
  const d1 = dates && dates[dates.length-1] ? kurzDatum(dates[dates.length-1]) + ' ' : 'heute ';
  return { [`${prefix}SparkPath`]: sparkPath(values), [`${prefix}SparkFill`]: sparkFill(values),
    [`${prefix}SparkImg`]: sparkImgUrl(prefix, values, color),
    [`${prefix}AxisStart`]: v.length ? d0 + fmt(v[0]) : '–',
    [`${prefix}AxisEnd`]: v.length ? d1 + fmt(v[v.length-1]) : '–',
    [`${prefix}AxisRange`]: v.length ? `Tief ${fmt(Math.min(...v))} · Hoch ${fmt(Math.max(...v))}` : 'Tief – · Hoch –' };
}
function ferienText(heuteIso) {
  const laufend = config.schulferien.find(f => f.von <= heuteIso && heuteIso <= f.bis);
  if (laufend) return { name: laufend.name,
    detail: `${kurzDatum(laufend.von)} - ${kurzDatum(laufend.bis)} · läuft` };
  const naechste = config.schulferien.find(f => f.von > heuteIso);
  if (naechste) return { name: naechste.name,
    detail: `${kurzDatum(naechste.von)} - ${kurzDatum(naechste.bis)} · in ${dayDiff(heuteIso, naechste.von)} Tagen` };
  return { name: '–', detail: 'Ferienliste in config.js ergänzen' };
}

function tripText(trip, heuteIso, label) {
  if (!trip) return { label, titel: '–', detail: 'Trip-Liste offline, keine weiteren Trips', countdown: '' };
  const d = dayDiff(heuteIso, trip.start);
  const countdown = d > 1 ? `in ${d} Tagen` : d === 1 ? 'morgen' : d === 0 ? 'heute' : 'läuft';
  return { label, titel: trip.titel, detail: trip.detail, countdown };
}
function naechsteTrips(heuteIso) {
  return config.trips.filter(t => (t.ende || t.start) >= heuteIso)
    .sort((a,b)=>a.start.localeCompare(b.start)).slice(0,2);
}

/** Rohdaten (sources.js) -> Anzeige-Objekt fürs Widget. Alles optional:
 *  fehlende Quelle = '–', Widget bleibt stehen. */
function toDisplay(raw = {}, now = new Date()) {
  const z = zurichNow(now);
  const heuteIso = isoDay(new Date(Date.UTC(z.getFullYear(), z.getMonth(), z.getDate())));
  const w = raw.wetter || {};
  const tage = (w.tage || []).slice(1, 4).map(t => ({
    tag: TAGE[new Date(t.datum + 'T12:00:00Z').getUTCDay()],
    text: WMO[t.code] || '–',
    temp: `${Math.round(t.max)}° / ${Math.round(t.min)}°`,
  }));
  while (tage.length < 3) tage.push({ tag: '', text: '', temp: '' });
  const ferien = ferienText(heuteIso);
  const fx = raw.fx || {}; const acn = raw.acn || {};
  return {
    updatedAt: z.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }),
    datumText: `${config.ort} · ${TAGE[z.getDay()]}, ${z.getDate()}. ${MONATE[z.getMonth()]}`,
    wetterTemp: w.temp === undefined ? '–°' : `${Math.round(w.temp)}°`,
    wetterText: WMO[w.code] || '–',
    wetterDetail: w.temp === undefined ? 'Wetter nicht verfügbar'
      : `gefühlt ${Math.round(w.gefuehlt)}° · Wind ${Math.round(w.wind)} km/h`,
    tag1: tage[0].tag, tag1Text: tage[0].text, tag1Temp: tage[0].temp,
    tag2: tage[1].tag, tag2Text: tage[1].text, tag2Temp: tage[1].temp,
    tag3: tage[2].tag, tag3Text: tage[2].text, tag3Temp: tage[2].temp,
    ferienName: ferien.name, ferienDetail: ferien.detail,
    acnPreis: acn.preis === undefined ? '–' : `$ ${acn.preis.toFixed(2)}`,
    acnPct: pctText(acn.pct30), acnPctColor: pctColor(acn.pct30),
    eurKurs: fx.eur === undefined ? '–' : `${fx.eur.toFixed(3)} €`,
    eurPct: pctText(fx.eurPct30), eurPctColor: pctColor(fx.eurPct30),
    usdKurs: fx.usd === undefined ? '–' : `${fx.usd.toFixed(3)} $`,
    usdPct: pctText(fx.usdPct30), usdPctColor: pctColor(fx.usdPct30),
    trip1: tripText(naechsteTrips(heuteIso)[0], heuteIso, 'NEXT TRIP'),
    trip2: tripText(naechsteTrips(heuteIso)[1], heuteIso, 'DANACH'),
    ...sparkFields('acn', acn.history, acn.dates, v => '$' + v.toFixed(0), pctColor(acn.pct30)),
    ...sparkFields('eur', fx.eurHistory, fx.fxDates, v => v.toFixed(3), pctColor(fx.eurPct30)),
    ...sparkFields('usd', fx.usdHistory, fx.fxDates, v => v.toFixed(3), pctColor(fx.usdPct30)),
    footer: 'V1 · Trips offline, kein Sync · Kurse Frankfurter/ECB · ACN Yahoo (inoffiziell)',
  };
}
module.exports = { toDisplay, sparkImgUrl, ferienText, tripText, naechsteTrips, dayDiff, sparkPath, sparkFill, sparkPoints, WMO };
