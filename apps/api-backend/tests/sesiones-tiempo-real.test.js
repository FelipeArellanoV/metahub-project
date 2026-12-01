// Sesiones renovables y avisos en tiempo real (ADR-040). Modo sin PostgreSQL (memoria).
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const sesiones = require('../src/services/sesiones');
const tiempoReal = require('../src/services/tiempoReal');
const { sign } = require('../src/config/jwt');

test('el token de renovación rota, no se puede reutilizar y su reutilización cierra todas las sesiones', async () => {
  sesiones._memoria.clear();
  const a = await sesiones.emitir(10, null);
  const otraSesion = await sesiones.emitir(10, null);
  assert.ok(![...sesiones._memoria.keys()].includes(a), 'se guarda solo el hash');
  const r1 = await sesiones.rotar(a, null);
  assert.equal(r1.userId, 10);
  assert.notEqual(r1.refreshToken, a);
  // Reusar el token ya rotado: se revocan todas las sesiones de la cuenta, incluida la nueva y la otra.
  await assert.rejects(sesiones.rotar(a, null), /seguridad/);
  await assert.rejects(sesiones.rotar(r1.refreshToken, null), e => e.statusCode === 401);
  await assert.rejects(sesiones.rotar(otraSesion, null), e => e.statusCode === 401);
});

test('cerrar sesión revoca solo ese dispositivo; cambiar la contraseña revoca todos', async () => {
  sesiones._memoria.clear();
  const celular = await sesiones.emitir(20, null);
  const pc = await sesiones.emitir(20, null);
  await sesiones.revocar(celular, null);
  await assert.rejects(sesiones.rotar(celular, null));
  const sigue = await sesiones.rotar(pc, null);
  await sesiones.revocarTodas(20, null);
  await assert.rejects(sesiones.rotar(sigue.refreshToken, null));
  for (const malo of [undefined, '', 'corto', 'x'.repeat(200)]) await assert.rejects(sesiones.rotar(malo, null), e => e.statusCode === 401);
});

test('la duración de la sesión se configura con SESION_DIAS dentro de 1 a 365', () => {
  assert.equal(sesiones.diasDeSesion({}), 30);
  assert.equal(sesiones.diasDeSesion({ SESION_DIAS: '7' }), 7);
  assert.equal(sesiones.diasDeSesion({ SESION_DIAS: '0' }), 30);
  assert.equal(sesiones.diasDeSesion({ SESION_DIAS: 'abc' }), 30);
});

function conexion(token) {
  const req = new EventEmitter();
  req.headers = token ? { authorization: 'Bearer ' + token } : {};
  const res = { statusCode: 200, escrito: [], cabeceras: null, terminado: false,
    writeHead(c, h) { this.statusCode = c; this.cabeceras = h; },
    setHeader() {}, write(t) { this.escrito.push(t); }, end(t) { this.terminado = true; if (t) this.escrito.push(t); } };
  return { req, res };
}

test('la conexión de avisos exige un token válido y entrega los cambios sin datos personales', async () => {
  tiempoReal._suscriptores.clear();
  const sin = conexion(null);
  tiempoReal.conectar(sin.req, sin.res);
  assert.equal(sin.res.statusCode, 401);

  const c = conexion(sign({ id: 7, role: 'entrenador' }));
  tiempoReal.conectar(c.req, c.res);
  assert.equal(c.res.statusCode, 200);
  assert.match(c.res.cabeceras['Content-Type'], /text\/event-stream/);
  assert.equal(c.res.cabeceras['X-Accel-Buffering'], 'no');
  assert.equal(tiempoReal.conectados(), 1);

  tiempoReal.publicar('revision', { athleteId: 3, sessionId: 14, nombre: 'no debe viajar' });
  await new Promise(r => setImmediate(r));
  const ultimo = c.res.escrito.at(-1);
  assert.match(ultimo, /^event: cambio\ndata: /);
  const evento = JSON.parse(ultimo.split('data: ')[1]);
  assert.deepEqual(Object.keys(evento).sort(), ['athleteId', 'sessionId', 't', 'tipo']);
  assert.equal(evento.tipo, 'revision');

  tiempoReal.publicar('inventado', { athleteId: 3 });
  await new Promise(r => setImmediate(r));
  assert.equal(c.res.escrito.at(-1), ultimo, 'un tipo desconocido no se publica');

  c.req.emit('close');
  assert.equal(tiempoReal.conectados(), 0);
});

test('una cuenta no puede abrir conexiones sin límite', () => {
  tiempoReal._suscriptores.clear();
  const token = sign({ id: 8, role: 'atleta' });
  const abiertas = [];
  for (let i = 0; i < 6; i++) { const c = conexion(token); tiempoReal.conectar(c.req, c.res); abiertas.push(c); }
  const extra = conexion(token);
  tiempoReal.conectar(extra.req, extra.res);
  assert.equal(extra.res.statusCode, 429);
  abiertas.forEach(c => c.req.emit('close'));
  assert.equal(tiempoReal.conectados(), 0);
});
