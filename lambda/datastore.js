'use strict';

/**
 * Schreibt die aktuellen Werte in den Geräte-Data-Store, damit das
 * APL-Widget auf dem Echo Show 15 sie ohne Skill-Start anzeigen kann.
 * Doku: Data Store REST API, POST /v1/datastore/commands (EU-Endpunkt),
 * Auth via Login with Amazon, Scope alexa::datastore.
 *
 * Benötigte Umgebungsvariablen (aus der Developer Console, Skill > Build >
 * Permissions bzw. den Skill-Credentials):
 *   ALEXA_CLIENT_ID, ALEXA_CLIENT_SECRET
 * Optional:
 *   ALEXA_API_ENDPOINT (Default https://api.eu.amazonalexa.com)
 */

async function getAccessToken(fetchImpl = fetch) {
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: process.env.ALEXA_CLIENT_ID || '',
    client_secret: process.env.ALEXA_CLIENT_SECRET || '',
    scope: 'alexa::datastore',
  });
  const res = await fetchImpl('https://api.amazon.com/auth/o2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) throw new Error(`LWA-Token fehlgeschlagen: HTTP ${res.status}`);
  const json = await res.json();
  return json.access_token;
}

async function pushToDataStore(userId, display, fetchImpl = fetch) {
  if (!process.env.ALEXA_CLIENT_ID || !process.env.ALEXA_CLIENT_SECRET) {
    console.log('Data-Store-Push übersprungen: ALEXA_CLIENT_ID/SECRET nicht gesetzt.');
    return { skipped: true };
  }
  const token = await getAccessToken(fetchImpl);
  const endpoint = process.env.ALEXA_API_ENDPOINT || 'https://api.eu.amazonalexa.com';
  const payload = {
    commands: [{
      type: 'PUT_OBJECT',
      namespace: 'FusionSolar',
      key: 'status',
      content: display,
    }],
    target: { type: 'USER', id: userId },
  };
  const res = await fetchImpl(`${endpoint}/v1/datastore/commands`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Data-Store-Push fehlgeschlagen: HTTP ${res.status} ${await res.text()}`);
  return { skipped: false };
}

module.exports = { pushToDataStore, getAccessToken };
