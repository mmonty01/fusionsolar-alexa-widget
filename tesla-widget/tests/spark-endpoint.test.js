'use strict';
const assert = require('assert');
const zlib = require('zlib');
const { handler } = require('../lambda/index');
// Markus-Sparkline per HTTPS: ?spark=acn&c=FF5C6C&v=...
(async () => {
  const r = await handler({ requestContext: { http: { method: 'GET' } },
    queryStringParameters: { spark: 'acn', c: 'FF5C6C', v: '240,235,214,257,226' }, headers: {} });
  assert.strictEqual(r.statusCode, 200);
  assert.strictEqual(r.headers['Content-Type'], 'image/png');
  assert.strictEqual(r.isBase64Encoded, true);
  const buf = Buffer.from(r.body, 'base64');
  assert.strictEqual(buf.subarray(1, 4).toString(), 'PNG');
  assert.strictEqual(buf.readUInt32BE(16), 600);
  assert.strictEqual(buf.readUInt32BE(20), 56);
  let off = 8; const idat = [];
  while (off < buf.length) { const len = buf.readUInt32BE(off), type = buf.subarray(off+4, off+8).toString();
    if (type === 'IDAT') idat.push(buf.subarray(off+8, off+8+len)); off += 12 + len; if (type === 'IEND') break; }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  assert.strictEqual(raw.length, 56 * (1 + 600 * 4));
  assert.ok(raw.some(b => b > 0), 'Kurven-Pixel vorhanden');
  // Fallback leer/ungueltig: flache Linie, kein Crash, keine Auth noetig
  const r2 = await handler({ requestContext: { http: { method: 'GET' } },
    queryStringParameters: { spark: 'eur', c: 'kaputt', v: 'x,y' }, headers: {} });
  assert.strictEqual(r2.statusCode, 200);
  assert.strictEqual(Buffer.from(r2.body, 'base64').subarray(1, 4).toString(), 'PNG');
  console.log('spark-endpoint.test.js: alle Tests grün');
})().catch(e => { console.error(e); process.exit(1); });
