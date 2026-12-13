'use strict';

const nf = (digits) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function kw(v) { return v === null || v === undefined ? '–' : `${nf(2).format(v)} kW`; }
function kwh(v) { return v === null || v === undefined ? '–' : `${nf(2).format(v)} kWh`; }
function signedKw(v) {
  if (v === null || v === undefined) return '–';
  const sign = v > 0.005 ? '+' : v < -0.005 ? '−' : '';
  return `${sign}${nf(2).format(Math.abs(v))} kW`;
}
function timeCH(d) {
  return new Intl.DateTimeFormat('de-CH', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Zurich' }).format(d);
}


// Überschuss-Chips (Idee von Markus' Frau, 12.12.2026): freier Überschuss =
// Einspeisung ins Netz. Reihenfolge kleinster -> grösster Verbraucher.
const SURPLUS_DEVICES = [
  { key: 'surplus1', label: 'Geschirr', kw: 2.0 },
  { key: 'surplus2', label: 'Waschen', kw: 2.5 },
  { key: 'surplus3', label: 'Tumbler', kw: 2.5 },
  { key: 'surplus4', label: 'Tesla', kw: 3.7 },
];
function surplusFields(gridKw) {
  const known = gridKw !== null && gridKw !== undefined;
  const surplusKw = known ? Math.max(0, -gridKw) : null;
  const fields = {
    surplusKw,
    surplusLabel: known
      ? `Überschuss reicht für · frei ${nf(1).format(surplusKw)} kW · Werte bis 30 Min. alt`
      : 'Überschuss reicht für · Werte bis 30 Min. alt',
  };
  for (const dev of SURPLUS_DEVICES) {
    const go = known && surplusKw >= dev.kw;
    fields[`${dev.key}Bg`] = !known ? '#16202B' : go ? '#14532D' : '#5B2121';
    fields[`${dev.key}Border`] = !known ? '#44586B' : go ? '#22C55E' : '#EF4444';
    fields[`${dev.key}Color`] = !known ? '#9FB3C8' : go ? '#7CFFB2' : '#FF8A7A';
  }
  return fields;
}

/** Flaches Anzeige-Objekt für APL-DataSource und Geräte-Data-Store. */
function toDisplay(d) {
  const exporting = d.gridKw !== null && d.gridKw < -0.005;
  const importing = d.gridKw !== null && d.gridKw > 0.005;
  const pvActive = d.pvKw !== null && d.pvKw !== undefined && d.pvKw > 0.05;
  const pvDuration = pvActive ? Math.max(350, Math.round(1800 / (1 + d.pvKw))) : 2400;
  const gridDuration = (exporting || importing) ? Math.max(350, Math.round(1800 / (1 + Math.abs(d.gridKw)))) : 2400;
  // Punkte blinken nacheinander in Flussrichtung: PV immer zum Haus,
  // Netz bei Einspeisung zum Mast, bei Bezug vom Mast zur Garage.
  const pvStep = pvActive ? Math.round(pvDuration / 3) : 0;
  const gridStep = (exporting || importing) ? Math.round(gridDuration / 3) : 0;
  return {
    plantName: d.plantName || 'Meine Solaranlage',
    pvText: kw(d.pvKw),
    loadText: kw(d.loadKw),
    gridText: signedKw(d.gridKw),
    gridLabel: exporting ? 'Einspeisung ins Netz' : importing ? 'Bezug aus dem Netz' : 'Netz ausgeglichen',
    gridColor: exporting ? '#7CFFB2' : importing ? '#FF8A7A' : '#D7E6F2',
    flowPvText: pvActive ? '> > >' : '· · ·',
    flowPvColor: pvActive ? '#FFC857' : '#44586B',
    flowGridText: exporting ? '> > >' : importing ? '< < <' : '· · ·',
    flowGridColor: exporting ? '#7CFFB2' : importing ? '#FF8A7A' : '#44586B',
    flowPvDurationMs: pvDuration,
    flowGridDurationMs: gridDuration,
    pvDotDelay1: 0,
    pvDotDelay2: pvStep,
    pvDotDelay3: pvStep * 2,
    gridDotDelay1: importing ? gridStep * 2 : 0,
    gridDotDelay2: gridStep,
    gridDotDelay3: importing ? 0 : gridStep * 2,
    dailyText: kwh(d.dailyKwh),
    monthText: kwh(d.monthKwh),
    totalText: kwh(d.totalKwh),
    incomeText: d.incomeTodayChf === null || d.incomeTodayChf === undefined
      ? 'Einnahmen heute: –'
      : `Einnahmen heute: CHF ${nf(2).format(d.incomeTodayChf)}`,
    selfUseText: d.selfUseKwh === null || d.selfUseKwh === undefined ? '–' : kwh(d.selfUseKwh),
    useText: d.useKwh === null || d.useKwh === undefined ? '–' : kwh(d.useKwh),
    ...surplusFields(d.gridKw),
    updatedAt: timeCH(d.updatedAt instanceof Date ? d.updatedAt : new Date(d.updatedAt)),
  };
}

function speech(d) {
  const disp = toDisplay(d);
  const gridPart = d.gridKw === null ? '' :
    d.gridKw < -0.005 ? ` Davon gehen ${nf(2).format(Math.abs(d.gridKw))} Kilowatt ins Netz.` :
    d.gridKw > 0.005 ? ` Zusätzlich beziehen wir ${nf(2).format(d.gridKw)} Kilowatt aus dem Netz.` : '';
  const loadPart = d.loadKw === null ? '' : ` Das Haus verbraucht ${nf(2).format(d.loadKw)} Kilowatt.`;
  const selfPart = d.selfUseKwh === null || d.selfUseKwh === undefined ? '' :
    ` Eigenverbrauch heute: ${nf(2).format(d.selfUseKwh)} Kilowattstunden.`;
  return `Deine Solaranlage produziert aktuell ${disp.pvText.replace(' kW', ' Kilowatt')}.${loadPart}${gridPart} Der Tagesertrag liegt bei ${disp.dailyText.replace(' kWh', ' Kilowattstunden')}.${selfPart} Die FusionSolar-Daten können bis zu 30 Minuten alt sein.`;
}

module.exports = { toDisplay, speech, kw, kwh, signedKw, surplusFields, SURPLUS_DEVICES };
