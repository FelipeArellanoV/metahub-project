// La lista de videos y «Reintentar análisis» usan videoRequest: debe llamar al servidor con el acceso vigente.
// Antes usaba BASE y token(), que no existían: fallaba siempre con «BASE is not defined».
import { test } from 'node:test';
import assert from 'node:assert/strict';

const almacen = new Map();
globalThis.localStorage = { getItem: k => (almacen.has(k) ? almacen.get(k) : null), setItem: (k, v) => almacen.set(k, String(v)), removeItem: k => almacen.delete(k) };
globalThis.window = { location: { hash: '#/' } };
globalThis.location = globalThis.window.location;
globalThis.atob = s => Buffer.from(s, 'base64').toString('binary');
const llamadas = [];
globalThis.fetch = async (url, op = {}) => { llamadas.push({ url, op }); return { status: 200, ok: true, json: async () => ({ videos: [{ id: 1 }] }) }; };
window.fetch = globalThis.fetch;

const { _internos } = await import('../src/services/conexion.js');
const { videoRequest } = await import('../src/services/videoUpload.js');
const jwt = s => 'h.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + s })).toString('base64url') + '.f';

test('videoRequest pide la lista de videos con el acceso vigente', async () => {
  const t = jwt(3600);
  localStorage.setItem(_internos.CLAVE_TOKEN, t);
  const r = await videoRequest('/api/capture/videos?athleteId=9');
  assert.deepEqual(r, { videos: [{ id: 1 }] });
  const ultima = llamadas.at(-1);
  assert.ok(ultima.url.endsWith('/api/capture/videos?athleteId=9'), ultima.url);
  assert.equal(ultima.op.headers.Authorization, 'Bearer ' + t);
});
