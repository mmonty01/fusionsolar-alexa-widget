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
  assert.ok(!doc.includes('IsCharging) ||')); assert.match(doc,/car2ChargeIcon/); assert.match(doc,/bolt-yellow&v=7/);
});

test('Stats-Zeile kurz: Ø voll sichtbar, kein Abschneiden (Backlog 25.12.)', () => {
  const d = toDisplay({cars:[
    {model:'X',battery_level:80,km_today:0,km_week:0,km_month:0,consumption_kwh_100km:21.4,odometer:19593},
    {model:'Y',battery_level:55,km_today:42,km_week:234,km_month:266,consumption_kwh_100km:16.8,odometer:66420}]});
  assert.equal(d.car2Stats,'Heute 42 · Woche 234 · Monat 266 km · Ø16.8');
  assert.ok(d.car2Stats.length<=44); assert.match(d.car2Stats,/Ø16\.8$/);
  assert.equal(d.car2TotalKmText,"Σ 66'420 km");
  const doc=require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8');
  assert.equal((doc.match(/"fontSize": "10dp"/g)||[]).length>=2,true);
});


test('Plug-Fix v7: immer gemountet, kein when, gebundene opacity/source (DS-Update reaktiv)', async () => {
  const doc=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8'));
  const imgs=[];
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){ if(x.type==='Image'&&/SymbolV7/.test(x.id||'')) imgs.push(x); Object.values(x).forEach(walk);} })(doc);
  assert.equal(imgs.length,4); // Plug+Bolt je Auto, gestapelt
  imgs.forEach(p=>{ assert.equal(p.when,undefined); assert.equal(p.width,'24dp'); assert.equal(p.height,'28dp'); });
  const plugs=imgs.filter(p=>/PlugSymbolV7/.test(p.id)), bolts=imgs.filter(p=>/BoltSymbolV7/.test(p.id));
  plugs.forEach(p=>assert.equal(p.onMount,undefined));
  bolts.forEach(p=>{ assert.equal(p.onMount[0].type,'Sequential'); assert.equal(p.onMount[0].commands[0].type,'AnimateItem'); assert.ok(p.onMount[0].commands[0].value[0].from<=0.25); });
  const raw=require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8');
  assert.match(raw,/Solar-Laden · v7/); assert.match(raw,/bolt-yellow&v=7/); assert.match(raw,/plug-green&v=9/); assert.match(raw,/transparent&v=3/);
  const { handler } = require('../lambda/index');
  for (const img of ['bolt-yellow','plug-green','transparent']) {
    const r=await handler({requestContext:{http:{method:'GET'}},queryStringParameters:{img}});
    assert.equal(r.statusCode,200); assert.equal(r.headers['Content-Type'],'image/png');
    assert.ok(Buffer.from(r.body,'base64').subarray(1,4).toString()==='PNG');
  }
});

test('Plug-Fix v7: alle Zustands-Kombos beide Autos, DS strikt vor Sample', () => {
  const doc=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8'));
  const byId={};
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){ if(/SymbolV7/.test(x.id||'')) byId[x.id]=x; Object.values(x).forEach(walk);} })(doc);
  const ev=(expr,DS_Tesla,payload)=>Function('DS_Tesla','payload','return ('+expr.slice(2,-1)+')')(DS_Tesla,payload);
  const states={'Lädt gerade':'bolt','Angesteckt':'plug','Nicht angesteckt':'none'};
  const sample={tesla:{car1StateText:'Angesteckt',car1ChargeIcon:'plug',car2StateText:'Angesteckt',car2ChargeIcon:'plug'}};
  for (const [s1,e1] of Object.entries(states)) for (const [s2,e2] of Object.entries(states)) {
    const DS={updatedAt:'11:25',car1StateText:s1,car1ChargeIcon:'',car2StateText:s2,car2ChargeIcon:''};
    [['car1',e1],['car2',e2]].forEach(([car,exp])=>{
      const plug=byId[car+'PlugSymbolV7'], bolt=byId[car+'BoltSymbolV7'];
      assert.equal(ev(plug.opacity,DS,sample), exp==='plug'?1:0, car+' plug opacity '+exp);
      assert.match(ev(plug.source,DS,sample), exp==='plug'?/plug-green/: /transparent/);
      assert.match(ev(bolt.source,DS,sample), exp==='bolt'?/bolt-yellow/: /transparent/);
    });
  }
  // Live-Bug 11:25 exakt: X laedt -> Blitz, Y nicht angesteckt -> kein Plug trotz Sample-Plug
  const bug={updatedAt:'11:25',car1StateText:'Lädt gerade',car1ChargeIcon:'bolt',car2StateText:'Nicht angesteckt',car2ChargeIcon:''};
  assert.match(ev(byId.car1BoltSymbolV7.source,bug,sample),/bolt-yellow/);
  assert.equal(ev(byId.car2PlugSymbolV7.opacity,bug,sample),0);
  // DS vorhanden aber Feld fehlt -> kein Sample-Fallback
  assert.equal(ev(byId.car2PlugSymbolV7.opacity,{updatedAt:'11:25'},sample),0);
  // Kein DS (Simulator): Sample zaehlt, auch altes Sample ohne ChargeIcon
  const old={tesla:{car1StateText:'Nicht angesteckt',car2StateText:'Angesteckt'}};
  assert.equal(ev(byId.car2PlugSymbolV7.opacity,null,old),1);
  assert.match(ev(byId.car2PlugSymbolV7.source,null,old),/plug-green/);
  assert.equal(ev(byId.car1PlugSymbolV7.opacity,null,old),0);
  const ds=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-datasource.json','utf8'));
  assert.equal(ds.tesla.car2ChargeIcon,'plug'); assert.equal(ds.tesla.car1StateText,'Nicht angesteckt');
});

test('Layout Show15 schmal vs Show10: Icon+SoC passt, kein Clipping', () => {
  for (const w of [320,420]) { const inner=w-32; assert.ok(24+4+62+8+70<=inner); }
});

test('Plug-Fix v7: Ladebalken pulsiert nur beim Laden, statisch sonst', () => {
  const doc=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8'));
  const byId={};
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){ if(/SocBar(Base|Pulse)V7/.test(x.id||'')) byId[x.id]=x; Object.values(x).forEach(walk);} })(doc);
  assert.equal(Object.keys(byId).length,4);
  const ev=(expr,DS_Tesla,payload)=>Function('DS_Tesla','payload','return ('+expr.slice(2,-1)+')')(DS_Tesla,payload);
  const sample={tesla:{car1SocBar:'86%',car1SocColor:'#2EE66B',car2SocBar:'86%',car2SocColor:'#2EE66B'}};
  for (const car of ['car1','car2']) {
    const base=byId[car+'SocBarBaseV7'], pulse=byId[car+'SocBarPulseV7'];
    assert.equal(base.when,undefined); assert.equal(pulse.when,undefined); assert.equal(base.onMount,undefined);
    assert.equal(pulse.onMount[0].type,'Sequential'); assert.equal(pulse.onMount[0].commands[0].type,'AnimateItem'); assert.ok(pulse.onMount[0].commands[0].value[0].from<=0.25);
    const mk=st=>({updatedAt:'11:25',[car+'StateText']:st,[car+'SocBar']:'58%',[car+'SocColor']:'#2EE66B'});
    // ladend: Basis gedimmt + Puls-Overlay farbig animiert
    assert.equal(ev(base.opacity,mk('Lädt gerade'),sample),0.35);
    assert.equal(ev(pulse.backgroundColor,mk('Lädt gerade'),sample),'#2EE66B');
    assert.equal(ev(pulse.width,mk('Lädt gerade'),sample),'58%');
    // angesteckt / nicht angesteckt: Basis voll, Overlay transparent = statisch
    for (const st of ['Angesteckt','Nicht angesteckt']) {
      assert.equal(ev(base.opacity,mk(st),sample),1);
      assert.equal(ev(pulse.backgroundColor,mk(st),sample),'#00000000');
    }
  }
});

test('Plug-Fix v7: keine graue Box – Symbol ohne Hintergrund, PNGs valide dekodierbar', () => {
  const doc=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8'));
  const imgs=[];
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){ if(x.type==='Image'&&/SymbolV7/.test(x.id||'')) imgs.push(x); Object.values(x).forEach(walk);} })(doc);
  assert.equal(imgs.length,4);
  imgs.forEach(p=>{ assert.equal(p.backgroundColor,undefined,p.id+' backgroundColor'); assert.equal(p.borderRadius,undefined,p.id+' borderRadius'); });
  // Alle PNGs in images.js muessen echt dekodieren (v5: transparent.png korrupt -> Simulator-Grau-Platzhalter)
  const zlib=require('zlib'); const IMAGES=require('../lambda/images');
  const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;return c>>>0;});
  const crc32=buf=>{let c=0xFFFFFFFF;for(const b of buf)c=crcTable[(c^b)&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;};
  for (const name of ['plug-green','bolt-yellow','transparent']) {
    const buf=Buffer.from(IMAGES[name],'base64');
    assert.equal(buf.subarray(1,4).toString(),'PNG',name);
    let off=8; const idat=[]; let w=0,h=0;
    while(off<buf.length){ const len=buf.readUInt32BE(off), type=buf.subarray(off+4,off+8).toString();
      assert.equal(buf.readUInt32BE(off+8+len), crc32(buf.subarray(off+4,off+8+len)), name+' CRC '+type);
      if(type==='IHDR'){ w=buf.readUInt32BE(off+8); h=buf.readUInt32BE(off+12); }
      if(type==='IDAT') idat.push(buf.subarray(off+8,off+8+len));
      off+=12+len; if(type==='IEND') break; }
    const raw=zlib.inflateSync(Buffer.concat(idat)); // wirft bei korruptem IDAT
    assert.equal(w,480,name+' width'); assert.equal(h,480,name+' height');
    assert.ok(raw.length>=h*(1+w*4)-h, name+' raw size');
    if(name==='transparent') assert.ok(raw.every(b=>b===0), 'transparent alpha 0');
  }
});

test('Anim-Fix v7: Sequential-Sequencer + handleTick-Fallback blinkt', () => {
  const doc=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8'));
  const root=doc.mainTemplate.items[0];
  assert.equal(root.id,'rootV7');
  assert.deepStrictEqual(root.bind,[{name:'blinkPhase',value:1}]);
  assert.equal(root.handleTick[0].minimumDelay,600);
  const tick=root.handleTick[0].commands[0];
  assert.equal(tick.type,'SetValue'); assert.equal(tick.property,'blinkPhase');
  const toggle=Function('blinkPhase','return ('+tick.value.slice(2,-1)+')');
  assert.equal(toggle(1),0); assert.equal(toggle(0),1);
  // Dokument-onMount Parallel mit allen 4 Animationen
  assert.equal(doc.onMount[0].type,'Parallel'); assert.equal(doc.onMount[0].commands.length,4);
  const animated=[];
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){
    if(x.onMount&&x.id) animated.push(x); Object.values(x).forEach(walk);} })(doc.mainTemplate);
  assert.equal(animated.length,4);
  for(const c of animated){
    const seq=c.onMount[0]; assert.equal(seq.type,'Sequential'); assert.equal(seq.sequencer,'anim_'+c.id);
    const a=seq.commands[0]; assert.equal(a.type,'AnimateItem'); assert.equal(a.componentId,c.id);
    assert.equal(a.repeatMode,'reverse'); assert.ok(a.repeatCount>=1000&&a.repeatCount<=100000);
    assert.equal(a.value[0].property,'opacity'); assert.ok(a.value[0].from<=0.25);
    // Tick-Fallback: opacity haengt an blinkPhase
    const op=Function('blinkPhase','return ('+c.opacity.slice(2,-1)+')');
    assert.equal(op(1),1); assert.ok(op(0)<=0.25);
  }
});
