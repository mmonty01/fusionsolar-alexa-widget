'use strict';

/**
 * Inoffizieller FusionSolar-Web-Client (Workaround bis Northbound API).
 * Loggt sich mit dem normalen Portal-Login ein und liest energy-flow
 * (PV/Last/Netz live) und energy-balance (Eigenverbrauch etc. heute).
 *
 * Umgebungsvariablen:
 *   FUSIONSOLAR_WEB_USER      Portal-Benutzername
 *   FUSIONSOLAR_WEB_PASSWORD  Portal-Passwort (nur als Lambda-Env-Var)
 *   FUSIONSOLAR_WEB_HOST      optional, Default eu5.fusionsolar.huawei.com
 *   FUSIONSOLAR_STATION_DN    optional, sonst erste Anlage der Liste
 *
 * Achtung: inoffizielle Schnittstelle, kann sich jederzeit ändern.
 * Login kann ein Captcha verlangen, dann schlägt der Abruf fehl und
 * der Kiosk-Weg bleibt als Fallback.
 */

const crypto = require('crypto');

const HOST = () => {
  if (process.env.FUSIONSOLAR_WEB_HOST) return process.env.FUSIONSOLAR_WEB_HOST;
  // Region aus der Kiosk-URL ableiten, z. B. region01eu5.fusionsolar.huawei.com
  try {
    if (process.env.FUSIONSOLAR_KIOSK_URL) return new URL(process.env.FUSIONSOLAR_KIOSK_URL).hostname;
  } catch (_) { /* ignorieren */ }
  return 'eu5.fusionsolar.huawei.com';
};
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36';

class Jar {
  constructor() { this.cookies = new Map(); }
  absorb(res) {
    const list = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean);
    for (const line of list) {
      for (const part of String(line).split(/,(?=[^;]+?=)/)) {
        const m = part.match(/^\s*([^=;]+)=([^;]*)/);
        if (m) this.cookies.set(m[1].trim(), m[2].trim());
      }
    }
  }
  header() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }
}

async function req(jar, url, opts = {}, hops = 0) {
  const res = await fetch(url, {
    ...opts,
    redirect: 'manual',
    headers: { 'User-Agent': UA, Cookie: jar.header(), ...(opts.headers || {}) },
  });
  jar.absorb(res);
  const loc = res.headers.get('location');
  if (loc && [301, 302, 303, 307, 308].includes(res.status) && hops < 5) {
    const next = new URL(loc, url).toString();
    const keepBody = [307, 308].includes(res.status);
    return req(jar, next, keepBody ? opts : { headers: opts.headers }, hops + 1);
  }
  return res;
}

function encryptPassword(keyData, password) {
  const encoded = encodeURIComponent(password);
  const parts = [];
  for (let i = 0; i < encoded.length; i += 270) {
    const chunk = encoded.slice(i, i + 270);
    const enc = crypto.publicEncrypt(
      {
        key: keyData.pubKey,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha384',
      },
      Buffer.from(chunk),
    );
    parts.push(enc.toString('base64'));
  }
  return parts.join('00000001') + keyData.version;
}

const LOGIN_HOST = () => HOST().replace(/^(region\d+|uni\d+)/, '');

async function login(jar) {
  const user = process.env.FUSIONSOLAR_WEB_USER;
  const password = process.env.FUSIONSOLAR_WEB_PASSWORD;
  if (!user || !password) throw new Error('Web-Login nicht konfiguriert');

  const keyRes = await req(jar, 'https://eu5.fusionsolar.huawei.com/unisso/pubkey');
  if (!keyRes.ok) throw new Error(`Pubkey HTTP ${keyRes.status}`);
  const keyData = await keyRes.json();

  let url;
  let body;
  if (keyData.enableEncrypt) {
    const nonce = crypto.randomBytes(16).toString('hex');
    url = `https://${LOGIN_HOST()}/unisso/v3/validateUser.action?timeStamp=${encodeURIComponent(keyData.timeStamp)}&nonce=${nonce}`;
    body = { organizationName: '', username: user, password: encryptPassword(keyData, password) };
  } else {
    url = `https://${LOGIN_HOST()}/unisso/v2/validateUser.action?decision=1`;
    body = { organizationName: '', username: user, password };
  }

  const res = await req(jar, url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (data.errorCode === '470' && Array.isArray(data.respMultiRegionName)) {
    await req(jar, `https://${LOGIN_HOST()}${data.respMultiRegionName[1]}`);
  } else if (data.errorMsg) {
    throw new Error(`Web-Login fehlgeschlagen: ${data.errorMsg}`);
  }
  if (process.env.FUSIONSOLAR_DEBUG === '1') {
    console.log('WEB-LOGIN:', res.status, 'errorCode', data.errorCode || '-', 'Cookies', [...jar.cookies.keys()].join(','));
  }
  // Session auf dem Regions-Host etablieren wie die Weboberfläche
  await req(jar, `https://${HOST()}/rest/dpcloud/auth/v1/keep-alive`);
  const company = await req(jar, `https://${HOST()}/rest/neteco/web/organization/v2/company/current?_=${Date.now()}`);
  if (process.env.FUSIONSOLAR_DEBUG === '1') {
    console.log('WEB-COMPANY:', company.status, company.headers.get('content-type') || '-');
  }
}

async function getJson(jar, path, params = {}) {
  const qs = new URLSearchParams({ ...params, _: String(Date.now()) });
  const res = await req(jar, `https://${HOST()}${path}?${qs}`);
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
  const data = await res.json();
  if (data.success === false) throw new Error(`${path}: ${data.message || 'nicht erfolgreich'}`);
  return data.data;
}

function num(v) {
  if (v === null || v === undefined || v === '' || v === '--') return null;
  const m = String(v).replace(',', '.').match(/-?[0-9]+(?:\.[0-9]+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

function lastValue(arr) {
  if (!Array.isArray(arr)) return num(arr);
  for (let i = arr.length - 1; i >= 0; i--) {
    const n = num(arr[i]);
    if (n !== null) return n;
  }
  return null;
}

/** Liest Live-Fluss und Tagesbilanz; wirft bei Fehler, Aufrufer fällt auf Kiosk zurück. */
async function fetchWebData() {
  const jar = new Jar();
  await login(jar);

  let stationDn = process.env.FUSIONSOLAR_STATION_DN;
  if (!stationDn) {
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    const res = await req(jar, `https://${HOST()}/rest/pvms/web/station/v1/station/station-list`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        curPage: 1, pageSize: 10, gridConnectedTime: '',
        queryTime: Math.floor(dayStart.getTime() / 1000),
        timeZone: 1, sortId: 'createTime', sortDir: 'DESC', locale: 'de_DE',
      }),
    });
    const text = await res.text();
    if (process.env.FUSIONSOLAR_DEBUG === '1') {
      console.log('WEB-STATIONLIST:', res.status, res.headers.get('content-type') || '-', text.slice(0, 300).replace(/\s+/g, ' '));
    }
    if (!res.ok) throw new Error(`station-list HTTP ${res.status} auf ${HOST()}`);
    const data = JSON.parse(text);
    const stations = (data.data && data.data.list) || [];
    if (!stations.length) throw new Error('Keine Anlage in der Stationsliste');
    stationDn = stations[0].dn;
  }

  const flow = await getJson(jar, '/rest/pvms/web/station/v1/overview/energy-flow', { stationDn });
  if (process.env.FUSIONSOLAR_DEBUG === '1') {
    console.log('WEB-FLOW:', JSON.stringify(flow).slice(0, 2000));
  }

  // energy-flow liefert Knoten wie PV/Last/Netz mit Leistungswerten;
  // defensiv nach bekannten Feldnamen suchen.
  const nodes = JSON.stringify(flow);
  const pick = (names) => {
    for (const name of names) {
      const m = nodes.match(new RegExp(`"${name}"\\s*:\\s*"?(-?[0-9]+(?:\\.[0-9]+)?)"?`));
      if (m) return Number(m[1]);
    }
    return null;
  };

  let loadKw = pick(['loadPower', 'usePower', 'housePower', 'loadActivePower']);
  let gridKw = pick(['gridPower', 'meterPower', 'onGridPower', 'gridActivePower']);
  let pvKw = pick(['pvPower', 'productPower', 'realTimePower', 'inverterPower']);

  // energy-flow liefert Knoten mit name/value, z. B. ...curInfo.grid,
  // ...electricalLoad, ...devTypeLangKey.string / .inverter
  const flowNodes = (flow && flow.flow && flow.flow.nodes) || [];
  for (const node of flowNodes) {
    const name = String(node.name || '');
    const value = num(node.description && node.description.value);
    if (value === null) continue;
    if (/grid/i.test(name) && gridKw === null) gridKw = value;
    else if (/electricalLoad|load/i.test(name) && loadKw === null) loadKw = value;
    else if (/string|inverter/i.test(name) && pvKw === null) pvKw = value;
  }
  if (process.env.FUSIONSOLAR_DEBUG === '1') {
    console.log('WEB-WERTE:', JSON.stringify({ pvKw, loadKw, gridKw }));
    console.log('WEB-KNOTEN:', flowNodes.map((n) => `${n.name}=${JSON.stringify(n.description && n.description.value)}`).join(' | '));
  }

  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const balance = await getJson(jar, '/rest/pvms/web/station/v1/overview/energy-balance', {
    stationDn,
    timeDim: 2,
    queryTime: String(dayStart.getTime()),
    timeZone: 1,
    timeZoneStr: 'Europe/Zurich',
    dateTime: dayStart.toISOString().slice(0, 10) + ' 00:00:00',
  });
  if (process.env.FUSIONSOLAR_DEBUG === '1') {
    console.log('WEB-BILANZ-META:', JSON.stringify({
      xAxis: Array.isArray(balance && balance.xAxis) ? balance.xAxis.length : balance && balance.xAxis,
      existMeter: balance && balance.existMeter,
      existInverter: balance && balance.existInverter,
      stationTimezone: balance && balance.stationTimezone,
    }));
  }
  if (process.env.FUSIONSOLAR_DEBUG === '1') {
    console.log('WEB-BALANCE-FELDER:', Object.keys(balance || {}).join(', '));
  }

  // Tagesbilanz enthält auch Leistungsverläufe: usePower = Last,
  // onGridPower = Einspeisung, meterActivePower = Netz (Vorzeichen prüfen)
  if (loadKw === null) loadKw = lastValue(balance && balance.usePower);
  if (gridKw === null) {
    const meter = lastValue(balance && balance.meterActivePower);
    const onGrid = lastValue(balance && balance.onGridPower);
    if (meter !== null) gridKw = meter;
    else if (onGrid !== null && loadKw !== null && pvKw !== null) gridKw = loadKw - pvKw;
  }
  if (process.env.FUSIONSOLAR_DEBUG === '1') {
    console.log('WEB-BILANZ-WERTE:', JSON.stringify({
      usePower: lastValue(balance && balance.usePower),
      onGridPower: lastValue(balance && balance.onGridPower),
      meterActivePower: lastValue(balance && balance.meterActivePower),
      productPower: lastValue(balance && balance.productPower),
      totalSelfUsePower: lastValue(balance && balance.totalSelfUsePower),
      totalUsePower: lastValue(balance && balance.totalUsePower),
    }));
  }

  const selfUseKwh = lastValue(balance && (balance.totalSelfUsePower ?? balance.selfProvide));
  const useKwh = lastValue(balance && balance.totalUsePower);
  const buyKwh = lastValue(balance && balance.totalBuyPower);
  const onGridKwh = lastValue(balance && balance.totalOnGridPower);

  return { pvKw, loadKw, gridKw, selfUseKwh, useKwh, buyKwh, onGridKwh, stationDn };
}

module.exports = { fetchWebData };
