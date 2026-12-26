'use strict';
const assert = require('assert');
const { toDisplay, ferienText, dayDiff, sparkPath, sparkFill } = require('../lambda/format');

// Countdowns ab 25.12.2026
assert.strictEqual(dayDiff('2026-12-25', '2027-01-10'), 16);
assert.strictEqual(dayDiff('2026-12-25', '2027-01-24'), 30);
// Ferien laufend / nächste
assert.deepStrictEqual(ferienText('2026-12-25'), { name: 'Weihnachten', detail: '19.12. - 3.1. · läuft' });
assert.strictEqual(ferienText('2027-01-10').name, 'Frühlingsferien');
// Anzeige mit Rohdaten wie 25.12.2026
const d = toDisplay({
  wetter: { temp: 8.2, gefuehlt: 7.0, code: 3, wind: 1.1, tage: [
    { datum: '2026-12-25', code: 63, max: 9.2, min: 5.8 },
    { datum: '2026-12-26', code: 45, max: 10.8, min: 4.6 },
    { datum: '2026-12-27', code: 61, max: 6.3, min: 1.9 },
    { datum: '2026-12-28', code: 61, max: 4.8, min: 0.6 }] },
  fx: { eur: 1.0812, usd: 1.1563, eurPct30: -1.77, usdPct30: -3.93 },
  acn: { preis: 225.76, pct30: -6.12 },
}, new Date('2026-12-25T11:15:00Z'));
assert.strictEqual(d.wetterTemp, '8°');
assert.strictEqual(d.wetterText, 'bewölkt');
assert.strictEqual(d.tag1, 'Sa'); assert.strictEqual(d.tag1Text, 'Nebel');
assert.strictEqual(d.acnPreis, '$ 225.76'); assert.strictEqual(d.acnPct, '-6.1 %');
assert.strictEqual(d.eurKurs, '1.081 €'); assert.strictEqual(d.usdKurs, '1.156 $');
assert.strictEqual(d.trip1.titel, 'Indien · Sansibar'); assert.strictEqual(d.trip1.countdown, 'in 30 Tagen');
assert.ok(d.trip2.titel.includes('New York'));
assert.ok(d.footer.includes('offline, kein Sync'));
// Auto-Wechsel nach Reiseende
const d2 = toDisplay({}, new Date('2027-02-03T11:15:00Z'));
assert.ok(d2.trip1.titel.includes('New York')); assert.strictEqual(d2.trip1.countdown, 'läuft');
assert.ok(d2.trip2.titel.includes('Philippinen'));
const d3 = toDisplay({}, new Date('2027-04-15T11:15:00Z'));
assert.strictEqual(d3.trip1.titel, 'Las Vegas'); assert.strictEqual(d3.trip2.titel, 'Cook Islands');
// Fallback ohne Quellen: kein Crash, Striche
const leer = toDisplay({}, new Date('2026-12-25T11:15:00Z'));
assert.strictEqual(leer.wetterTemp, '–°'); assert.strictEqual(leer.acnPreis, '–');
assert.strictEqual(leer.eurPct, '–');
// Sparkline-Kurve 30 Tage: glatter Pfad, Fallback flache Linie
assert(sparkPath([1,2,3,4,5]).startsWith('M0 25'));
assert(sparkPath([5,4,3,2,1]).startsWith('M0 3'));
assert(sparkPath([5,4,3,2,1]).includes('300 25'));
assert(sparkPath([]).startsWith('M0 14'));;
assert(sparkFill([1,2,3]).endsWith('L300 28 L0 28 Z'));
const dSpark = toDisplay({ fx:{eur:1.08,usd:1.15,eurPct30:-1,usdPct30:-2,
  eurHistory:[1.10,1.09,1.08], usdHistory:[1.20,1.17,1.15]},
  acn:{preis:225,pct30:-6,history:[240,235,225]} }, new Date('2026-12-25T11:15:00Z'));
for (const pre of ['acn','eur','usd']) {
  assert(/^M0 /.test(dSpark[`${pre}SparkPath`]), `${pre}SparkPath`);
  assert(dSpark[`${pre}SparkFill`].endsWith('Z'), `${pre}SparkFill`);
}
console.log('format.test.js: alle Tests grün');
// Achsenbeschriftung
const dAxis = toDisplay({fx:{eur:1.081,usd:1.156,eurPct30:-1.8,usdPct30:-3.9,eurHistory:[1.101,1.072,1.081],usdHistory:[1.204,1.148,1.156],fxDates:['2026-11-25','2026-12-10','2026-12-24']},acn:{preis:225.76,pct30:-6.1,history:[240,214,257,226],dates:['2026-11-25','2026-12-01','2026-12-10','2026-12-24']}}, new Date('2026-12-25T16:41:00Z'));
assert.strictEqual(dAxis.acnAxisStart,'25.11. $240'); assert.strictEqual(dAxis.acnAxisEnd,'24.12. $226');
assert.strictEqual(dAxis.acnAxisRange,'Tief $214 · Hoch $257');
assert.strictEqual(dAxis.eurAxisStart,'25.11. 1.101'); assert.strictEqual(dAxis.eurAxisRange,'Tief 1.072 · Hoch 1.101');
assert.strictEqual(dAxis.usdAxisEnd,'24.12. 1.156');

// PNG-Sparkline statt AVG: valide PNG-Data-URI, dekodierbar, Farbe drin
const zlib=require('zlib');
for (const pre of ['acn','eur','usd']) {
  const uri=dSpark[`${pre}SparkImg`];
  assert(uri.startsWith('data:image/png;base64,'), `${pre}SparkImg uri`);
  const buf=Buffer.from(uri.split(',')[1],'base64');
  assert.strictEqual(buf.subarray(1,4).toString(),'PNG');
  assert.strictEqual(buf.readUInt32BE(16),600); assert.strictEqual(buf.readUInt32BE(20),56);
  let off=8; const idat=[];
  while(off<buf.length){const len=buf.readUInt32BE(off),type=buf.subarray(off+4,off+8).toString();
    if(type==='IDAT')idat.push(buf.subarray(off+8,off+8+len)); off+=12+len; if(type==='IEND')break;}
  const rawPx=zlib.inflateSync(Buffer.concat(idat));
  assert.strictEqual(rawPx.length,56*(1+600*4));
  assert.ok(rawPx.some(b=>b>0),'pixels present');
  assert.ok(uri.length<20000,'datastore size ok: '+uri.length);
}
const leerImg=toDisplay({}, new Date('2026-12-25T11:15:00Z'));
assert(leerImg.acnSparkImg.startsWith('data:image/png;base64,'),'fallback flat png');
console.log('PNG-Sparkline Tests grün');
