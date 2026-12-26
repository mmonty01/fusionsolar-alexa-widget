'use strict';
const test = require('node:test'); const assert = require('node:assert');
const { toDisplay } = require('../lambda/format');
const { _sanitize } = require('../lambda/index');
test('Regeln v10: <30 rot, >80/5h fahren, CHF/km', () => {
  const d = toDisplay({ solar_kw: 4.2, cars: [
    { display_name: 'Model Y', model: 'Y', battery_level: 86, over80_hours: 5, consumption_kwh_100km: 16.8 },
    { display_name: 'Model X Plaid', model: 'X', battery_level: 28, consumption_kwh_100km: 21.4 }] });
  assert.match(d.car1Advice, /jetzt laden/); assert.equal(d.car1SocColor, '#FF3B57');
  assert.match(d.car2Advice, /fahren/); assert.match(d.car1ChfText, /0\.06/);
});
test('Sanitize entfernt Standort/VIN', () => {
  const s = _sanitize({ cars: [{ model: 'X', latitude: 1, vin: 'X', battery_level: 50 }] });
  assert.deepEqual(Object.keys(s.cars[0]).sort(), ['battery_level', 'model']);
});
test('Live-Banner: kein Fake, Model Y Name, kein Ueberschuss', () => {
  const wait = toDisplay({ cars: [{ display_name: 'Y', model: 'Y', battery_level: 55, km_today: 12, km_week: 84, km_month: 310 }] });
  assert.match(wait.solarText, /warte auf Daten/); assert.equal(wait.car1Name, 'Model Y');
  assert.match(wait.car1Stats, /Heute 12 · Woche 84 · Monat 310 km/);
  const none = toDisplay({ solar_live: true, solar_kw: 0, cars: [] });
  assert.match(none.solarText, /Kein Solar-Überschuss/);
  const live = toDisplay({ solar_live: true, solar_kw: 2.3, cars: [] });
  assert.match(live.solarText, /2.3 kW/);
});
test('Blitz-Symbol + Laden-Flags', () => {
  const d = toDisplay({ solar_live:true, solar_kw:0.94, cars:[
    {display_name:'Model X Plaid',model:'X',battery_level:63,plugged_in:true,charging_state:'Charging',charger_power:11},
    {display_name:'Model Y',model:'Y',battery_level:54,plugged_in:false}]});
  assert.equal(d.car1ChargeSymbolText,''); assert.equal(d.car1BoltIcon,'bolt-yellow'); assert.equal(d.car1ChargeSymbolColor,'#FFC400'); assert.equal(d.car1IsCharging,true); assert.equal(d.car1IsPlugged,true);
  assert.equal(d.car2ChargeSymbolText,''); assert.equal(d.car2BoltIcon,''); assert.equal(d.car2IsCharging,false);
  const idle = toDisplay({cars:[{model:'X',battery_level:80,plugged_in:true,charging_state:'Complete'}]});
  assert.equal(idle.car1ChargeSymbolText,''); assert.equal(idle.car1BoltIcon,''); assert.equal(idle.car1IsPluggedIdle,true); assert.equal(idle.car1PlugIcon,'plug-green'); assert.equal(idle.car1IsCharging,false); assert.equal(d.car1IsPluggedIdle,false);
  assert.match(d.solarText,/0\.9 kW/);
});
test('Total-km aus Odometer, Fallback ohne Wert', () => {
  const d = toDisplay({ cars: [
    { display_name:'Model X Plaid', model:'X', battery_level:63, odometer:38450.4 },
    { display_name:'Model Y', model:'Y', battery_level:54 }] });
  assert.equal(d.car1TotalKmText, "Σ 38'450 km");
  assert.equal(d.car2TotalKmText, 'Σ – km');
  const s = _sanitize({ cars: [{ model:'X', odometer:38450, latitude:1 }] });
  assert.deepEqual(Object.keys(s.cars[0]).sort(), ['model','odometer']);
});

test('Bolt/Plug PNG via Lambda img', async () => { const { handler } = require('../lambda/index'); for (const img of ['bolt-yellow','plug-green']) { const r=await handler({requestContext:{http:{method:'GET'}},queryStringParameters:{img}}); assert.equal(r.statusCode,200); assert.equal(r.headers['Content-Type'],'image/png'); assert.ok(Buffer.from(r.body,'base64').subarray(1,4).toString()==='PNG'); } });

test('ChargeIcon String-Flag fuer APL when (Boolean-Compound rendert live nicht)', () => {
  const d = toDisplay({cars:[{model:'X',battery_level:80,plugged_in:true,charging_state:'Complete'},{model:'Y',battery_level:52,plugged_in:true,charging_state:'Charging'}]});
  assert.equal(d.car1ChargeIcon,'plug'); assert.equal(d.car2ChargeIcon,'bolt');
  const none = toDisplay({cars:[{model:'X',battery_level:80}]});
  assert.equal(none.car1ChargeIcon,'');
  const doc = require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8');
  assert.ok(!doc.includes('IsCharging) ||')); assert.match(doc,/car2ChargeIcon == 'bolt'/); assert.match(doc,/bolt-yellow&v=2/);
});

test('Stats-Zeile kurz: Ø voll sichtbar, kein Abschneiden (Backlog 25.12.)', () => {
  const d = toDisplay({cars:[
    {model:'X',battery_level:80,km_today:0,km_week:0,km_month:0,consumption_kwh_100km:21.4,odometer:12345},
    {model:'Y',battery_level:55,km_today:42,km_week:234,km_month:266,consumption_kwh_100km:16.8,odometer:54321}]});
  assert.equal(d.car2Stats,'Heute 42 · Woche 234 · Monat 266 km · Ø16.8');
  assert.ok(d.car2Stats.length<=44); assert.match(d.car2Stats,/Ø16\.8$/);
  assert.equal(d.car2TotalKmText,"Σ 54'321 km");
  const doc=require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8');
  assert.equal((doc.match(/"fontSize": "10dp"/g)||[]).length>=2,true);
});

test('Plug-Symbol plugged idle: String-Flag, v3 Cache-Bust, Bolt-Groesse', () => {
  const d = toDisplay({cars:[{model:'X',battery_level:80,plugged_in:false},{model:'Y',battery_level:80,plugged_in:true,charging_state:'Complete'}]});
  assert.equal(d.car2ChargeIcon,'plug'); assert.equal(d.car2StateText,'Angesteckt'); assert.equal(d.car1ChargeIcon,'');
  const doc=require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8');
  assert.equal((doc.match(/plug-green&v=3/g)||[]).length,2);
  assert.match(doc,/car2ChargeIcon == 'plug'/);
  const parsed=JSON.parse(doc); const plugs=[];
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){ if(x.type==='Image'&&String(x.source).includes('plug-green')) plugs.push(x); Object.values(x).forEach(walk);} })(parsed);
  assert.equal(plugs.length,2); plugs.forEach(p=>{assert.equal(p.width,'22dp');assert.equal(p.height,'26dp');assert.equal(p.opacity,1);});
});
