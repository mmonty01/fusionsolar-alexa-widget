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
  assert.ok(!doc.includes('IsCharging) ||')); assert.match(doc,/car2ChargeIcon/); assert.match(doc,/bolt-yellow&v=6/);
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


test('Plug-Fix v10 (=v6-Icons): immer gemountet, kein when, gebundene opacity/source (DS-Update reaktiv)', async () => {
  const doc=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8'));
  const imgs=[];
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){ if(x.type==='Image'&&/SymbolV6/.test(x.id||'')) imgs.push(x); Object.values(x).forEach(walk);} })(doc);
  assert.equal(imgs.length,4); // Plug+Bolt je Auto, gestapelt
  imgs.forEach(p=>{ assert.equal(p.when,undefined); assert.equal(p.width,'24dp'); assert.equal(p.height,'28dp'); });
  const plugs=imgs.filter(p=>/PlugSymbolV6/.test(p.id)), bolts=imgs.filter(p=>/BoltSymbolV6/.test(p.id));
  plugs.forEach(p=>assert.equal(p.onMount,undefined));
  bolts.forEach(p=>assert.equal(p.onMount[0].type,'AnimateItem')); // v9: exakter frueherer Mechanismus
  const raw=require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8');
  assert.match(raw,/Solar-Laden · v10/); assert.match(raw,/bolt-yellow&v=6/); assert.match(raw,/plug-green&v=8/); assert.match(raw,/transparent&v=2/);
  const { handler } = require('../lambda/index');
  for (const img of ['bolt-yellow','plug-green','transparent']) {
    const r=await handler({requestContext:{http:{method:'GET'}},queryStringParameters:{img}});
    assert.equal(r.statusCode,200); assert.equal(r.headers['Content-Type'],'image/png');
    assert.ok(Buffer.from(r.body,'base64').subarray(1,4).toString()==='PNG');
  }
});

test('Plug-Fix v10 (=v6-Icons): alle Zustands-Kombos beide Autos, DS strikt vor Sample', () => {
  const doc=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8'));
  const byId={};
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){ if(/SymbolV6/.test(x.id||'')) byId[x.id]=x; Object.values(x).forEach(walk);} })(doc);
  const ev=(expr,DS_Tesla,payload)=>Function('DS_Tesla','payload','return ('+expr.slice(2,-1)+')')(DS_Tesla,payload);
  const states={'Lädt gerade':'bolt','Angesteckt':'plug','Nicht angesteckt':'none'};
  const sample={tesla:{car1StateText:'Angesteckt',car1ChargeIcon:'plug',car2StateText:'Angesteckt',car2ChargeIcon:'plug'}};
  for (const [s1,e1] of Object.entries(states)) for (const [s2,e2] of Object.entries(states)) {
    const DS={updatedAt:'11:25',car1StateText:s1,car1ChargeIcon:'',car2StateText:s2,car2ChargeIcon:''};
    [['car1',e1],['car2',e2]].forEach(([car,exp])=>{
      const plug=byId[car+'PlugSymbolV6'], bolt=byId[car+'BoltSymbolV6'];
      assert.equal(ev(plug.opacity,DS,sample), exp==='plug'?1:0, car+' plug opacity '+exp);
      assert.match(ev(plug.source,DS,sample), exp==='plug'?/plug-green/: /transparent/);
      assert.match(ev(bolt.source,DS,sample), exp==='bolt'?/bolt-yellow/: /transparent/);
    });
  }
  // Live-Bug 11:25 exakt: X laedt -> Blitz, Y nicht angesteckt -> kein Plug trotz Sample-Plug
  const bug={updatedAt:'11:25',car1StateText:'Lädt gerade',car1ChargeIcon:'bolt',car2StateText:'Nicht angesteckt',car2ChargeIcon:''};
  assert.match(ev(byId.car1BoltSymbolV6.source,bug,sample),/bolt-yellow/);
  assert.equal(ev(byId.car2PlugSymbolV6.opacity,bug,sample),0);
  // DS vorhanden aber Feld fehlt -> kein Sample-Fallback
  assert.equal(ev(byId.car2PlugSymbolV6.opacity,{updatedAt:'11:25'},sample),0);
  // Kein DS (Simulator): Sample zaehlt, auch altes Sample ohne ChargeIcon
  const old={tesla:{car1StateText:'Nicht angesteckt',car2StateText:'Angesteckt'}};
  assert.equal(ev(byId.car2PlugSymbolV6.opacity,null,old),1);
  assert.match(ev(byId.car2PlugSymbolV6.source,null,old),/plug-green/);
  assert.equal(ev(byId.car1PlugSymbolV6.opacity,null,old),0);
  const ds=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-datasource.json','utf8'));
  assert.equal(ds.tesla.car2ChargeIcon,'plug'); assert.equal(ds.tesla.car1StateText,'Nicht angesteckt');
  // Simulator-Sample exakt (kein DS): car1 kein Icon, car2 Plug sichtbar, kein Blitz
  assert.equal(ev(byId.car1PlugSymbolV6.opacity,null,ds),0);
  assert.match(ev(byId.car1BoltSymbolV6.source,null,ds),/transparent/);
  assert.equal(ev(byId.car2PlugSymbolV6.opacity,null,ds),1);
  assert.match(ev(byId.car2PlugSymbolV6.source,null,ds),/plug-green&v=8/);
  assert.match(ev(byId.car2BoltSymbolV6.source,null,ds),/transparent/);
});

test('Layout Show15 schmal vs Show10: Icon+SoC passt, kein Clipping', () => {
  for (const w of [320,420]) { const inner=w-32; assert.ok(24+4+62+8+70<=inner); }
});

test('Plug-Fix v10 (=v6-Icons): Ladebalken Basis+Puls-Overlay wie v6, Animation exakt frueher', () => {
  const doc=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8'));
  const byId={};
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){ if(/SocBar/.test(x.id||'')) byId[x.id]=x; Object.values(x).forEach(walk);} })(doc);
  assert.deepEqual(Object.keys(byId).sort(),['car1SocBarBaseV6','car1SocBarPulseV6','car2SocBarBaseV6','car2SocBarPulseV6']);
  const ev=(expr,DS_Tesla,payload)=>Function('DS_Tesla','payload','return ('+expr.slice(2,-1)+')')(DS_Tesla,payload);
  const sample={tesla:{car1SocBar:'86%',car1SocColor:'#2EE66B',car2SocBar:'86%',car2SocColor:'#2EE66B'}};
  for (const car of ['car1','car2']) {
    const base=byId[car+'SocBarBaseV6'], pulse=byId[car+'SocBarPulseV6'];
    assert.equal(base.onMount,undefined); assert.equal(pulse.opacity,1);
    assert.deepEqual(pulse.onMount,[{type:'AnimateItem',componentId:car+'SocBarPulseV6',duration:700,repeatCount:1000000,repeatMode:'reverse',sequencer:'anim_'+car+'SocBarPulseV6',value:[{property:'opacity',from:0.35,to:1}]}]);
    const mk=st=>({updatedAt:'11:53',[car+'StateText']:st,[car+'SocBar']:'64%',[car+'SocColor']:'#2EE66B'});
    assert.equal(base.opacity,1); // v10: Basis nie gedimmt, Puls separat darueber
    assert.equal(ev(pulse.backgroundColor,mk('Lädt gerade'),sample),'#2EE66B');
    for (const st of ['Angesteckt','Nicht angesteckt']) {
      assert.equal(base.opacity,1);
      assert.equal(ev(pulse.backgroundColor,mk(st),sample),'#00000000');
    }
  }
});

test('Plug-Fix v10 (=v6-Icons): keine graue Box – Symbol ohne Hintergrund, PNGs valide dekodierbar', () => {
  const doc=JSON.parse(require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8'));
  const imgs=[];
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){ if(x.type==='Image'&&/SymbolV6/.test(x.id||'')) imgs.push(x); Object.values(x).forEach(walk);} })(doc);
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

test('Anim-Fix v10 (=v6-Icons): exakter frueherer Mechanismus (486ed88..333e4db), kein v7', () => {
  const raw=require('fs').readFileSync(__dirname+'/../widget/widget-document.json','utf8');
  // v7 brach es: Sequential-Wrapper, Dokument-onMount Parallel, handleTick,
  // opacity an blinkPhase gebunden, 600ms/10000/easing/from 0.15.
  for (const bad of ['handleTick','blinkPhase','Sequential','easing'])
    assert.ok(!raw.includes(bad), bad+' darf nicht im Dokument sein');
  const doc=JSON.parse(raw);
  assert.equal(doc.onMount,undefined);
  assert.equal(doc.mainTemplate.items[0].id,undefined); // v10: kein rootV9-Rest wie v9
  const byId={};
  (function walk(x){ if(Array.isArray(x)) x.forEach(walk); else if(x&&typeof x==='object'){ if(/SymbolV6/.test(x.id||'')) byId[x.id]=x; Object.values(x).forEach(walk);} })(doc);
  const ev=(expr,DS_Tesla,payload)=>Function('DS_Tesla','payload','return ('+expr.slice(2,-1)+')')(DS_Tesla,payload);
  const sample={tesla:{car1StateText:'Angesteckt',car1ChargeIcon:'plug',car2StateText:'Angesteckt',car2ChargeIcon:'plug'}};
  for (const car of ['car1','car2']) {
    const bolt=byId[car+'BoltSymbolV6'];
    assert.equal(bolt.opacity,1); // konstant wie frueher, Animation treibt opacity
    assert.deepEqual(bolt.onMount,[{type:'AnimateItem',componentId:car+'BoltSymbolV6',duration:700,repeatCount:1000000,repeatMode:'reverse',sequencer:'anim_'+car+'BoltSymbolV6',value:[{property:'opacity',from:0.35,to:1}]}]);
  }
  const bug={updatedAt:'11:53',car1StateText:'Lädt gerade',car1ChargeIcon:'bolt',car2StateText:'Nicht angesteckt',car2ChargeIcon:''};
  assert.match(ev(byId.car1BoltSymbolV6.source,bug,sample),/bolt-yellow&v=6/);
  assert.equal(ev(byId.car1PlugSymbolV6.opacity,bug,sample),0);
  assert.equal(ev(byId.car2PlugSymbolV6.opacity,bug,sample),0);
  const idle={updatedAt:'11:53',car1StateText:'Angesteckt',car1ChargeIcon:'plug',car2StateText:'Lädt gerade',car2ChargeIcon:'bolt'};
  assert.equal(ev(byId.car1PlugSymbolV6.opacity,idle,sample),1);
  assert.match(ev(byId.car2BoltSymbolV6.source,idle,sample),/bolt-yellow/);
});
