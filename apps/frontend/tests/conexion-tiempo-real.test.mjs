// Conexión con el servidor, sesión renovable y avisos en tiempo real (ADR-040).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const almacen = new Map();
globalThis.localStorage = { getItem: k => (almacen.has(k) ? almacen.get(k) : null), setItem: (k, v) => almacen.set(k, String(v)), removeItem: k => almacen.delete(k) };
globalThis.window = { location: { hash: '#/' } };
globalThis.atob = s => Buffer.from(s, 'base64').toString('binary');

const llamadas = [];
let respuestas = [];
window.fetch = async (url, op = {}) => {
  llamadas.push({ url, op });
  const r = respuestas.shift() || { status: 200, body: {} };
  return { status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => r.body };
};

const conexion = await import('../src/services/conexion.js');
const { procesarBloques } = await import('../src/services/tiempoReal.js');

const jwt = segundos => 'h.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + segundos })).toString('base64url') + '.f';

test('venceEn lee el vencimiento del acceso y sinRenovar excluye las rutas de autenticación', () => {
  const { venceEn, sinRenovar } = conexion._internos;
  assert.ok(venceEn(jwt(600)) > 590);
  assert.equal(venceEn('basura'), -1);
  assert.ok(sinRenovar('/api/auth/login') && sinRenovar('/api/auth/refresh') && sinRenovar('/api/auth/password/reset'));
  assert.ok(!sinRenovar('/api/roster') && !sinRenovar('/api/auth/me'));
});

test('en la web el servidor es el mismo origen; en la app Android, el guardado', () => {
  assert.equal(conexion.servidor(), '');
  window.Capacitor = { isNativePlatform: () => true };
  conexion.guardarServidor('https://metahub.colegio.cl///');
  assert.equal(conexion.servidor(), 'https://metahub.colegio.cl');
  conexion.guardarServidor('');
  delete window.Capacitor;
});

test('una llamada con 401 renueva la sesión una sola vez y se reintenta con el acceso nuevo', async () => {
  conexion.instalarConexion();
  conexion.guardarSesion({ token: jwt(600), refreshToken: 'r'.repeat(40) });
  llamadas.length = 0;
  const nuevo = jwt(900);
  respuestas = [{ status: 401 }, { status: 200, body: { token: nuevo, refreshToken: 's'.repeat(40), user: { id: 1 } } }, { status: 200, body: { ok: 1 } }];
  const r = await window.fetch('/api/roster', { headers: { Authorization: 'Bearer viejo' } });
  assert.equal(r.status, 200);
  assert.deepEqual(llamadas.map(l => l.url), ['/api/roster', '/api/auth/refresh', '/api/roster']);
  assert.equal(llamadas[2].op.headers.get('Authorization'), 'Bearer ' + nuevo);
  assert.equal(localStorage.getItem('metahub_refresh'), 's'.repeat(40));
});

test('si la renovación falla se borra la sesión y se vuelve al inicio de sesión', async () => {
  conexion.guardarSesion({ token: jwt(600), refreshToken: 'r'.repeat(40), user: { id: 1 } });
  respuestas = [{ status: 401 }, { status: 401, body: { error: 'vencida' } }];
  const r = await window.fetch('/api/roster', { headers: { Authorization: 'Bearer x' } });
  assert.equal(r.status, 401);
  assert.equal(localStorage.getItem('metahub_token'), null);
  assert.equal(localStorage.getItem('metahub_refresh'), null);
  assert.equal(window.location.hash, '#/login');
});

test('un acceso por vencer se renueva antes de llamar', async () => {
  conexion.guardarSesion({ token: jwt(30), refreshToken: 'r'.repeat(40) });
  llamadas.length = 0;
  const nuevo = jwt(900);
  respuestas = [{ status: 200, body: { token: nuevo, refreshToken: 't'.repeat(40) } }, { status: 200, body: {} }];
  await window.fetch('/api/plan', { headers: { Authorization: 'Bearer x' } });
  assert.deepEqual(llamadas.map(l => l.url), ['/api/auth/refresh', '/api/plan']);
  assert.equal(llamadas[1].op.headers.get('Authorization'), 'Bearer ' + nuevo);
});

test('procesarBloques reparte solo los eventos "cambio" completos y guarda el resto', () => {
  const vistos = [];
  const resto = procesarBloques(': latido\n\nevent: cambio\ndata: {"tipo":"plan","athleteId":2}\n\nevent: cambio\ndata: {"tipo":"rev', e => vistos.push(e));
  assert.deepEqual(vistos, [{ tipo: 'plan', athleteId: 2 }]);
  assert.equal(resto, 'event: cambio\ndata: {"tipo":"rev');
  procesarBloques('retry: 5000\n\nevent: cambio\ndata: no-es-json\n\n', e => vistos.push(e));
  assert.equal(vistos.length, 1);
});

test('si un intermediario retiene la conexión (sin datos), se corta y se marca sin tiempo real', async () => {
  const tr = await import('../src/services/tiempoReal.js');
  const estados = [];
  tr.alCambiarEstado(e => estados.push(e));
  localStorage.setItem('metahub_token', jwt(900));
  // Respuesta 200 cuyo cuerpo nunca entrega datos hasta que se aborta.
  const anterior = window.fetch;
  globalThis.fetch = window.fetch = async (url, op = {}) => ({
    ok: true, status: 200,
    body: { getReader: () => ({ read: () => new Promise((_, rechazar) => op.signal.addEventListener('abort', () => rechazar(Object.assign(new Error('abort'), { name: 'AbortError' })))) }) }
  });
  const reloj = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => reloj(fn, ms >= 10000 && ms < 100000 ? 5 : ms);   // acelera la vigilancia
  const quitar = tr.suscribir(() => {});
  await new Promise(r => reloj(r, 60));
  globalThis.setTimeout = reloj;
  quitar();
  window.fetch = anterior;
  assert.ok(estados.includes('sin_tiempo_real'), 'estados: ' + estados.join(','));
});
