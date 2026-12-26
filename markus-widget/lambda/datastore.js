'use strict';
/** Wie Solar-Widget: Werte in den Geräte-Data-Store schreiben (Namespace
 *  'Markus', Key 'status'), damit das APL-Widget sie ohne Skill-Start zeigt.
 *  Env: ALEXA_CLIENT_ID, ALEXA_CLIENT_SECRET (Skill-Credentials von
 *  «Meine Solaranlage», selber in AWS eintragen, nie in den Chat),
 *  optional ALEXA_API_ENDPOINT (Default EU). */
async function getAccessToken(fetchImpl = fetch) {
  const body = new URLSearchParams({ grant_type: 'client_credentials',
    client_id: process.env.ALEXA_CLIENT_ID || '',
    client_secret: process.env.ALEXA_CLIENT_SECRET || '', scope: 'alexa::datastore' });
  const res = await fetchImpl('https://api.amazon.com/auth/o2/token',
    { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  if (!res.ok) throw new Error(`LWA-Token fehlgeschlagen: HTTP ${res.status}`);
  return (await res.json()).access_token;
}
async function pushToDataStore(userId, display, fetchImpl = fetch) {
  if (!process.env.ALEXA_CLIENT_ID || !process.env.ALEXA_CLIENT_SECRET) {
    console.log('Data-Store-Push übersprungen: ALEXA_CLIENT_ID/SECRET nicht gesetzt.');
    return { skipped: true };
  }
  const token = await getAccessToken(fetchImpl);
  const endpoint = process.env.ALEXA_API_ENDPOINT || 'https://api.eu.amazonalexa.com';
  const res = await fetchImpl(`${endpoint}/v1/datastore/commands`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ commands: [{ type: 'PUT_OBJECT', namespace: 'Markus',
      key: 'status', content: display }], target: { type: 'USER', id: userId } }),
  });
  if (!res.ok) throw new Error(`Data-Store-Push fehlgeschlagen: HTTP ${res.status} ${await res.text()}`);
  return { skipped: false };
}
module.exports = { pushToDataStore };
