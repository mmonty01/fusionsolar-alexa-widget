'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { parseKioskPayload, kioskJsonUrl } = require('../lambda/fusionsolar');
const { toDisplay, speech } = require('../lambda/format');

test('parst doppelt verpacktes Kiosk-JSON', () => {
  const raw = fs.readFileSync(path.join(__dirname, 'mock-kiosk.json'), 'utf8');
  const d = parseKioskPayload(raw);
  assert.equal(d.pvKw, 2.11);
  assert.equal(d.loadKw, 0.65);
  assert.equal(d.gridKw, -1.46);
  assert.equal(d.dailyKwh, 0.84);
  assert.equal(d.incomeTodayChf, 0.04);
});

test('parst &quot;-escaped Antwort und leitet Netz ab', () => {
  const inner = JSON.stringify({ realKpi: { realTimePower: '1.00', dailyEnergy: '3.20' }, loadPower: '1.40' });
  const raw = JSON.stringify({ data: inner.replace(/"/g, '&quot;') });
  const d = parseKioskPayload(raw);
  assert.equal(d.pvKw, 1.0);
  assert.ok(Math.abs(d.gridKw - 0.4) < 1e-9);
});

test('Anzeige: Einspeisung grün mit Minus, Bezug rot mit Plus', () => {
  const feed = toDisplay({ pvKw: 2.11, loadKw: 0.65, gridKw: -1.46, dailyKwh: 0.84, updatedAt: new Date() });
  assert.equal(feed.gridText, '−1,46 kW');
  assert.equal(feed.gridColor, '#7CFFB2');
  assert.equal(feed.gridLabel, 'Einspeisung ins Netz');
  const draw = toDisplay({ pvKw: 0.2, loadKw: 1.1, gridKw: 0.9, dailyKwh: 4.2, updatedAt: new Date() });
  assert.equal(draw.gridText, '+0,90 kW');
  assert.equal(draw.gridColor, '#FF8A7A');
});

test('Sprachausgabe auf Deutsch', () => {
  const s = speech({ pvKw: 2.11, loadKw: 0.65, gridKw: -1.46, dailyKwh: 0.84, updatedAt: new Date() });
  assert.match(s, /2,11 Kilowatt/);
  assert.match(s, /ins Netz/);
  assert.match(s, /30 Minuten/);
});

test('Kiosk-URL aus voller URL und aus kk', () => {
  process.env.FUSIONSOLAR_KIOSK_URL = 'https://region03eu5.fusionsolar.huawei.com/pvmswebsite/nologin/assets/build/index.html#/kiosk?kk=ABC123';
  assert.equal(kioskJsonUrl(), 'https://region03eu5.fusionsolar.huawei.com/rest/pvms/web/kiosk/v1/station-kiosk-file?kk=ABC123');
  delete process.env.FUSIONSOLAR_KIOSK_URL;
  process.env.FUSIONSOLAR_KIOSK_KK = 'XYZ';
  process.env.FUSIONSOLAR_REGION = 'eu5';
  assert.equal(kioskJsonUrl(), 'https://eu5.fusionsolar.huawei.com/rest/pvms/web/kiosk/v1/station-kiosk-file?kk=XYZ');
  delete process.env.FUSIONSOLAR_KIOSK_KK;
});
