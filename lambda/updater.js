'use strict';

/**
 * Optionaler periodischer Updater für das Widget.
 *
 * Alexa-hosted Skills haben keinen eigenen Zeitplan. Wer das Widget auch
 * ohne Skill-Start aktuell halten will, kann diese Funktion als zweite
 * Lambda (oder lokal per Cron) alle 15–30 Minuten laufen lassen.
 * Mehr als alle 15 Minuten lohnt sich nicht: Die Kiosk-Daten sind bei
 * Huawei bis ca. 30 Minuten zwischengespeichert.
 *
 * Zusätzliche Umgebungsvariable: ALEXA_USER_ID
 * (steht in den Skill-Logs, sobald der Skill einmal auf dem Gerät lief).
 */

const { fetchSolarData } = require('./fusionsolar');
const { toDisplay } = require('./format');
const { pushToDataStore } = require('./datastore');

exports.handler = async () => {
  const userId = process.env.ALEXA_USER_ID;
  if (!userId) throw new Error('ALEXA_USER_ID nicht gesetzt');
  const data = await fetchSolarData();
  const result = await pushToDataStore(userId, toDisplay(data));
  console.log('Widget aktualisiert:', toDisplay(data), result);
  return { ok: true };
};

if (require.main === module) {
  exports.handler().catch((err) => { console.error(err); process.exit(1); });
}
