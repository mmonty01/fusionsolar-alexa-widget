const fs = require('fs');
const path = require('path');
const assert = require('assert');
const base = path.join(__dirname, '..');
const raw = fs.readFileSync(path.join(base, 'widget/widget-document.json'), 'utf8');
const doc = JSON.parse(raw);
// Weather box removed 25.12.2026 (wife feedback)
assert(!/wetter/i.test(raw), 'weather binding/text remains');
assert(!/WETTER MAGDEN/.test(raw), 'weather heading remains');
// Live bindings preserved
for (const field of ['datumText','updatedAt','ferienName','ferienDetail','acnPreis','acnPct','eurKurs','eurPct','usdKurs','usdPct','trip1.titel','trip1.countdown','trip2.titel','trip2.countdown']) {
  assert(raw.includes(`DS_Markus.${field}`), `missing binding ${field}`);
}
// DataStore binding intact
const binding = doc.settings.DataStore.dataBindings[0];
assert.strictEqual(binding.namespace, 'Markus');
assert.strictEqual(binding.key, 'status');
// Sparkline-Kurven: HTTPS-PNG (Tesla-Lambda ?spark=) statt AVG/data:-URI
assert(!/Bar\d/.test(raw), 'bar bindings remain');
assert(!raw.includes('VectorGraphic'), 'AVG remains');
assert(!doc.graphics, 'AVG graphics remain');
for (const pre of ['acn','eur','usd'])
  assert(raw.includes(`DS_Markus.${pre}SparkImg`), `missing ${pre}SparkImg`);
console.log('widget-document.test.js: alle Tests grün');
// Achsen: Labels gebunden, Gridlines/Baseline in AVG
for (const pre of ['acn','eur','usd']) for (const f of ['AxisStart','AxisEnd','AxisRange'])
  assert(raw.includes(`DS_Markus.${pre}${f}`), `missing ${pre}${f}`);
// Gridlines/Baseline sind im PNG (sparkpng.js), Achsen-Labels bleiben Text

// Kein data:-URI im Dokument, Version-Stempel V1.1
assert(!raw.includes('data:image'), 'data-URI im Dokument');
assert(raw.includes('Combo V1.1'), 'Version-Stempel fehlt');
// Datasource-Sample: SparkImg muss HTTPS sein (Simulator rendert sonst leer)
const ds = JSON.parse(fs.readFileSync(path.join(base,'widget/widget-datasource.json'),'utf8')).markus;
for (const pre of ['acn','eur','usd']) {
  assert(ds[`${pre}SparkImg`].startsWith('https://'), `Datasource ${pre}SparkImg https`);
  assert(ds[`${pre}SparkImg`].includes(`?spark=${pre}&`), `Datasource ${pre} query`);
}
console.log('Datasource HTTPS-Tests grün');
