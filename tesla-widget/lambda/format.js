'use strict';
/** Tesla-Anzeigeformat + Lade-Regeln (Vorschau v10, von Markus freigegeben).
 *  Regeln: <30% laden (rot), <40% gelegentlich laden (gelb),
 *  >80% seit >4h fahren, Solar-Ueberschuss -> laden empfehlen. */
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const fmt = (n, d = 0) => n == null ? '–' : n.toLocaleString('de-CH', { minimumFractionDigits: d, maximumFractionDigits: d });

function carDisplay(car, priceChfKwh) {
  const soc = num(car.battery_level);
  const range = num(car.rated_battery_range_km);
  const charging = String(car.charging_state || '') === 'Charging';
  const plugged = car.plugged_in === true || car.plugged_in === 'true';
  const power = num(car.charger_power);
  const consumption = num(car.consumption_kwh_100km);
  const chfPerKm = consumption != null && priceChfKwh ? consumption * priceChfKwh / 100 : null;
  const over80Hours = num(car.over80_hours);
  const odometer = num(car.odometer); // TeslaMate MQTT teslamate/cars/<id>/odometer, km

  let socColor = '#2EE66B', advice = 'Alles gut', adviceColor = '#2EE66B';
  if (charging) { advice = `Lädt${power ? ` · ${fmt(power, 1)} kW` : ''}`; }
  else if (soc != null && soc < 30) { socColor = '#FF3B57'; advice = 'Unter 30 % — jetzt laden'; adviceColor = '#FF3B57'; }
  else if (soc != null && soc < 40) { socColor = '#FFC400'; advice = 'Unter 40 % — gelegentlich laden'; adviceColor = '#FFC400'; }
  else if (soc != null && soc > 80 && over80Hours != null && over80Hours >= 4) {
    advice = `Über 80 % seit ${fmt(Math.floor(over80Hours))} h — fahren`; adviceColor = '#FFC400';
  } else if (plugged) { advice = 'Angesteckt · fertig'; }

  const km = [car.km_today, car.km_week, car.km_month].map(num);
  const stats = km.some((v) => v != null)
    ? `Heute ${fmt(km[0])} km · Woche ${fmt(km[1])} km · Monat ${fmt(km[2])} km${consumption ? ` · Ø${fmt(consumption, 1)}` : ''}`
    : 'km-Statistik sammelt noch Daten';
  const update = car.update_available === true || car.update_available === 'true';
  const version = String(car.version || '').trim();
  return {
    name: (() => { const n = String(car.display_name || '').trim();
      if (n && n.length > 1) return n;
      const m = String(car.model || n || '').trim().toUpperCase();
      return m ? `Model ${m}` : 'Tesla'; })(),
    socText: soc == null ? '– %' : `${fmt(soc)} %`, socColor,
    socBar: soc == null ? '0%' : `${Math.max(0, Math.min(100, soc))}%`,
    rangeText: range == null ? '' : `≈ ${fmt(range)} km`,
    stateText: charging ? 'Lädt gerade' : plugged ? 'Angesteckt' : 'Nicht angesteckt',
    chargeSymbolText: '', chargeSymbolColor: '#FFC400', boltIcon: charging ? 'bolt-yellow' : '', chargeIcon: charging ? 'bolt' : plugged ? 'plug' : '', isPlugged: plugged || charging, isCharging: charging, isPluggedIdle: plugged && !charging, plugIcon: plugged && !charging ? 'plug-green' : '',
    advice, adviceColor, stats,
    totalKmText: odometer != null && odometer > 0 ? `Total ${fmt(Math.round(odometer))} km` : 'Total – km',
    chfText: chfPerKm == null ? '' : `CHF ${fmt(chfPerKm, 2)} / km`,
    softwareText: update ? `↑ Neue Software${version ? `: ${version}` : ''}` : version ? `✓ Software aktuell: ${version}` : '',
    softwareColor: update ? '#FFC400' : '#2EE66B',
  };
}

function toDisplay(payload, now = new Date()) {
  const price = num(process.env.PRICE_CHF_KWH) || 0.30;
  const cars = (Array.isArray(payload.cars) ? payload.cars : [])
    .slice().sort((a, b) => String(a.model).localeCompare(String(b.model))); // X vor Y
  const [c1, c2] = [cars[0] || {}, cars[1] || {}];
  const solarKw = num(payload.solar_kw);
  const solarLive = payload.solar_live === true;
  const time = now.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' });
  const flat = {};
  [carDisplay(c1, price), carDisplay(c2, price)].forEach((c, i) => {
    for (const [k, v] of Object.entries(c)) flat[`car${i + 1}${k[0].toUpperCase()}${k.slice(1)}`] = v;
  });
  return {
    ...flat,
    solarText: !solarLive ? '☀ Solar live: warte auf Daten'
      : solarKw == null ? '☀ Solar live: Verbrauch/Netz gerade nicht verfügbar'
      : solarKw >= 0.05 ? `☀ Solar-Überschuss  ${fmt(solarKw, 1)} kW${payload.solar_stale ? ' (letzter Wert)' : ''}`
      : '☀ Kein Solar-Überschuss gerade',
    solarAdvice: !solarLive || solarKw == null ? 'Banner wird live, sobald die Solar-Lambda meldet'
      : solarKw >= 1.4 ? 'Jetzt laden lohnt sich — Strom vom Dach'
      : solarKw >= 0.05 ? 'Wenig Überschuss — Laden optional'
      : 'Netzbezug — Laden kostet Netzstrom',
    updatedAt: time,
    footer: `Aktualisiert ${time} · Annahme Strompreis CHF ${fmt(price, 2)}/kWh`,
  };
}
module.exports = { toDisplay, carDisplay };
