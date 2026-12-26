'use strict';
/** Markus Combo Widget V1 – eigene Lambda 'markus-widget' (eu-west-1),
 *  getrennt von meine-solaranlage, damit Solar/PostAuto/Tesla unberührt bleiben.
 *  Aufruf: EventBridge-Zeitplan (z.B. alle 30 Min) oder Test-Event {}.
 *  Env: ALEXA_USER_ID, ALEXA_CLIENT_ID, ALEXA_CLIENT_SECRET. */
const { fetchAll } = require('./sources');
const { toDisplay } = require('./format');
const { pushToDataStore } = require('./datastore');

exports.handler = async () => {
  const display = toDisplay(await fetchAll());
  const userId = process.env.ALEXA_USER_ID;
  if (!userId) { console.log('ALEXA_USER_ID nicht gesetzt, nur Anzeige:', JSON.stringify(display)); return { ok: true, display }; }
  const r = await pushToDataStore(userId, display);
  console.log('Markus-Widget aktualisiert.', r.skipped ? '(Push übersprungen)' : '');
  return { ok: true, updatedAt: display.updatedAt };
};
