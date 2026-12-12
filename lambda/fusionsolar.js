'use strict';

/**
 * Huawei FusionSolar Kiosk client.
 *
 * Standardweg: Kiosk-JSON
 *   https://<region>.fusionsolar.huawei.com/rest/pvms/web/kiosk/v1/station-kiosk-file?kk=<TOKEN>
 *
 * Umgebungsvariablen (eine davon):
 *   FUSIONSOLAR_KIOSK_URL  volle Kiosk-URL aus dem Webportal (empfohlen, Region stimmt dann automatisch)
 *   FUSIONSOLAR_KIOSK_KK   nur der kk-Wert; Region via FUSIONSOLAR_REGION (Default: eu5)
 *   FUSIONSOLAR_MOCK=1     Mock-Daten verwenden (Vorschau ohne echte URL)
 *
 * Wichtig: Der kk-Wert ist wie ein Passwort für die Anlagendaten. Nie in Code,
 * Git oder Screenshots teilen, nur als Lambda-Umgebungsvariable setzen.
 * Kiosk-Daten sind bei Huawei zwischengespeichert (bis ca. 30 Minuten alt)
 * und der kk-Token läuft typischerweise nach ca. einem Jahr ab.
 */

const MOCK = {
  plantName: 'Meine Anlage',
  pvKw: 2.11,
  loadKw: 0.65,
  gridKw: -1.46, // negativ = Einspeisung, positiv = Bezug
  dailyKwh: 0.84,
  monthKwh: null,
  totalKwh: null,
  incomeTodayChf: 0.04,
  updatedAt: new Date(),
  source: 'mock',
};

function kioskJsonUrl() {
  const full = process.env.FUSIONSOLAR_KIOSK_URL;
  if (full) {
    const u = new URL(full);
    // kk steht bei FusionSolar im Hash-Fragment (#/kiosk?kk=...), nicht in der Query.
    const kk = u.searchParams.get('kk') || (full.match(/[?&#]kk=([^&#]+)/) || [])[1];
    if (!kk) throw new Error('FUSIONSOLAR_KIOSK_URL enthält keinen kk-Parameter');
    return `${u.origin}/rest/pvms/web/kiosk/v1/station-kiosk-file?kk=${encodeURIComponent(kk)}`;
  }
  const kk = process.env.FUSIONSOLAR_KIOSK_KK;
  if (kk) {
    const region = process.env.FUSIONSOLAR_REGION || 'eu5';
    return `https://${region}.fusionsolar.huawei.com/rest/pvms/web/kiosk/v1/station-kiosk-file?kk=${encodeURIComponent(kk)}`;
  }
  return null;
}

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Sucht rekursiv den ersten numerischen Wert zu einem der Feldnamen. */
function findNumber(obj, names, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8) return null;
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(obj, name)) {
      const n = num(obj[name]);
      if (n !== null) return n;
    }
  }
  for (const value of Object.values(obj)) {
    const n = findNumber(value, names, depth + 1);
    if (n !== null) return n;
  }
  return null;
}

function findString(obj, names, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8) return null;
  for (const name of names) {
    if (typeof obj[name] === 'string' && obj[name].trim()) return obj[name].trim();
  }
  for (const value of Object.values(obj)) {
    const s = findString(value, names, depth + 1);
    if (s) return s;
  }
  return null;
}

/**
 * Parst die Kiosk-Antwort. Die Antwort ist doppelt verpackt:
 * { data: "<JSON-String, teils mit &quot; escaped>" } und darin u. a.
 * realKpi: { realTimePower, dailyEnergy, monthEnergy, yearEnergy, cumulativeEnergy }.
 * Verbrauch/Netz stehen je nach Anlage/Portalversion in weiteren Feldern;
 * deshalb wird defensiv nach mehreren bekannten Feldnamen gesucht.
 * Fehlen Verbrauch/Netz, bleiben sie null und die Anzeige zeigt „–“.
 */
function parseKioskPayload(raw) {
  let root = raw;
  if (typeof raw === 'string') {
    try { root = JSON.parse(raw); } catch { root = JSON.parse(raw.replace(/&quot;/g, '"')); }
  }
  let data = root && root.data !== undefined ? root.data : root;
  if (typeof data === 'string') data = JSON.parse(data.replace(/&quot;/g, '"'));
  if (!data || typeof data !== 'object') throw new Error('Unerwartetes Kiosk-Format');

  const realKpi = data.realKpi || {};
  const pvKw = num(realKpi.realTimePower) ?? findNumber(data, ['realTimePower', 'pvPower', 'activePower', 'inverterPower']);
  const dailyKwh = num(realKpi.dailyEnergy) ?? findNumber(data, ['dailyEnergy', 'dayEnergy', 'dailyCapacity']);
  const monthKwh = num(realKpi.monthEnergy) ?? findNumber(data, ['monthEnergy']);
  const totalKwh = num(realKpi.cumulativeEnergy) ?? findNumber(data, ['cumulativeEnergy', 'totalEnergy', 'allCapacity']);

  let loadKw = findNumber(data, ['loadPower', 'usePower', 'consumptionPower', 'housePower', 'loadActivePower']);
  let gridKw = findNumber(data, ['gridPower', 'meterPower', 'powerMeterActivePower', 'gridActivePower']);
  const buyKw = findNumber(data, ['buyPower', 'gridBuyPower', 'importPower']);
  const sellKw = findNumber(data, ['sellPower', 'gridSellPower', 'exportPower']);
  if (gridKw === null && (buyKw !== null || sellKw !== null)) gridKw = (buyKw || 0) - (sellKw || 0);
  // Falls nur zwei der drei Werte bekannt sind, den dritten ableiten (ohne Batterie).
  if (loadKw === null && pvKw !== null && gridKw !== null) loadKw = pvKw + gridKw;
  if (gridKw === null && pvKw !== null && loadKw !== null) gridKw = loadKw - pvKw;

  const income = findNumber(data, ['dailyIncome', 'dayIncome', 'incomeToday', 'dailyRevenue']);

  if (process.env.FUSIONSOLAR_DEBUG === '1') {
    const keys = [];
    (function walk(o, path, depth) {
      if (!o || typeof o !== 'object' || depth > 4) return;
      for (const [k, v] of Object.entries(o)) {
        keys.push(`${path}${k}=${typeof v === 'object' ? '{...}' : v}`);
        walk(v, `${path}${k}.`, depth + 1);
      }
    })(data, '', 0);
    console.log('KIOSK-FELDER:', keys.join(' | '));
  }

  return {
    plantName: findString(data, ['stationName', 'plantName', 'name']) || 'Meine Solaranlage',
    pvKw, loadKw, gridKw, dailyKwh, monthKwh, totalKwh,
    incomeTodayChf: income,
    updatedAt: new Date(),
    source: 'kiosk',
  };
}

async function fetchSolarData(fetchImpl = fetch) {
  if (process.env.FUSIONSOLAR_MOCK === '1') return { ...MOCK, updatedAt: new Date() };
  // Kiosk und Web parallel laden, Alexa wartet nur ca. 8 Sekunden.
  const webPromise = (process.env.FUSIONSOLAR_WEB_USER && process.env.FUSIONSOLAR_WEB_PASSWORD)
    ? require('./web').fetchWebData().catch((err) => {
        console.error('Web-Workaround fehlgeschlagen, nur Kiosk-Daten:', err.message);
        return null;
      })
    : Promise.resolve(null);
  const [base, web] = await Promise.all([fetchKioskData(fetchImpl), webPromise]);
  if (web) {
    try {
      if (web.loadKw !== null) base.loadKw = web.loadKw;
      if (web.gridKw !== null) base.gridKw = web.gridKw;
      if (base.loadKw !== null && base.gridKw === null && base.pvKw !== null) base.gridKw = base.loadKw - base.pvKw;
      if (base.gridKw !== null && base.loadKw === null && base.pvKw !== null) base.loadKw = base.pvKw + base.gridKw;
      base.selfUseKwh = web.selfUseKwh;
      base.useKwh = web.useKwh;
      base.buyKwh = web.buyKwh;
      base.onGridKwh = web.onGridKwh;
      base.source = 'kiosk+web';
    } catch (err) {
      console.error('Web-Workaround fehlgeschlagen, nur Kiosk-Daten:', err.message);
    }
  }
  return base;
}

async function fetchKioskData(fetchImpl = fetch) {
  const url = kioskJsonUrl();
  if (!url) {
    const err = new Error('Keine FusionSolar-Kiosk-URL konfiguriert (FUSIONSOLAR_KIOSK_URL oder FUSIONSOLAR_KIOSK_KK setzen, oder FUSIONSOLAR_MOCK=1 für die Vorschau).');
    err.code = 'NOT_CONFIGURED';
    throw err;
  }
  const res = await fetchImpl(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`FusionSolar Kiosk antwortete mit HTTP ${res.status}. Ist der kk-Token noch gültig?`);
  const text = await res.text();
  return parseKioskPayload(text);
}

module.exports = { fetchSolarData, parseKioskPayload, kioskJsonUrl, MOCK };
