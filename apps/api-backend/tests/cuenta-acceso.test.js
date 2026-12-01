// Registro según la política de la instalación y recuperación de contraseña (ADR-039).
const test = require('node:test');
const assert = require('node:assert/strict');
const acceso = require('../src/services/cuentaAcceso');
const { assertProductionConfig } = require('../src/config/security');

test('modo de registro: abierto en desarrollo, código en producción y cerrado si el valor es desconocido', () => {
  assert.equal(acceso.modoRegistro({}), 'abierto');
  assert.equal(acceso.modoRegistro({ NODE_ENV: 'production' }), 'codigo');
  assert.equal(acceso.modoRegistro({ REGISTRO_ENTRENADORES: 'CERRADO' }), 'cerrado');
  assert.equal(acceso.modoRegistro({ REGISTRO_ENTRENADORES: 'cualquiera' }), 'cerrado');
});

test('verificarRegistro exige el código correcto y bloquea el registro cerrado', () => {
  const env = { REGISTRO_ENTRENADORES: 'codigo', CODIGO_REGISTRO: 'liceo-2026-abcd' };
  assert.doesNotThrow(() => acceso.verificarRegistro({ codigoInvitacion: ' liceo-2026-abcd ' }, env));
  for (const body of [{}, { codigoInvitacion: 'otro' }, { codigoInvitacion: 123 }]) {
    assert.throws(() => acceso.verificarRegistro(body, env), e => e.statusCode === 403);
  }
  assert.throws(() => acceso.verificarRegistro({ codigoInvitacion: 'x' }, { REGISTRO_ENTRENADORES: 'codigo' }), e => e.statusCode === 403);
  assert.throws(() => acceso.verificarRegistro({}, { REGISTRO_ENTRENADORES: 'cerrado' }), /cerrado/);
  assert.doesNotThrow(() => acceso.verificarRegistro({}, { REGISTRO_ENTRENADORES: 'abierto' }));
});

test('configuración pública y correo disponible solo con SMTP, remitente y URL de la app', () => {
  assert.deepEqual(acceso.configuracionPublica({}), { registro: 'abierto', recuperacionPorCorreo: false });
  const env = { SMTP_URL: 'smtps://u:p@smtp.x:465', MAIL_FROM: 'MetaHub <no-responder@x.cl>', CORS_ORIGINS: 'https://metahub.x.cl/' };
  assert.equal(acceso.correoDisponible(env), true);
  assert.equal(acceso.urlApp(env), 'https://metahub.x.cl');
  assert.equal(acceso.correoDisponible({ ...env, MAIL_FROM: '' }), false);
});

test('producción exige un código largo con registro por código y remitente si hay SMTP', () => {
  const base = { NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), DATABASE_URL: 'postgres://x', CORS_ORIGINS: 'https://m.cl' };
  assert.throws(() => assertProductionConfig(base), /CODIGO_REGISTRO/);
  assert.throws(() => assertProductionConfig({ ...base, CODIGO_REGISTRO: 'corto' }), /CODIGO_REGISTRO/);
  assert.doesNotThrow(() => assertProductionConfig({ ...base, CODIGO_REGISTRO: 'abcdef0123456789' }));
  assert.doesNotThrow(() => assertProductionConfig({ ...base, REGISTRO_ENTRENADORES: 'cerrado' }));
  assert.throws(() => assertProductionConfig({ ...base, REGISTRO_ENTRENADORES: 'cerrado', SMTP_URL: 'smtp://x' }), /MAIL_FROM/);
  assert.throws(() => assertProductionConfig({ ...base, REGISTRO_ENTRENADORES: 'raro' }), /abierto, codigo o cerrado/);
});

// Base en memoria que imita las dos consultas de password_resets.
function poolFalso() {
  const filas = [];
  return {
    filas,
    async query(sql, p) {
      if (sql.startsWith('DELETE')) { for (let i = filas.length - 1; i >= 0; i--) if (filas[i].user_id === p[0] && !filas[i].used_at) filas.splice(i, 1); return { rows: [] }; }
      if (sql.startsWith('INSERT')) { filas.push({ user_id: p[0], token_hash: p[1], expires_at: Date.now() + p[2] * 60e3, used_at: null }); return { rows: [] }; }
      if (sql.startsWith('UPDATE')) {
        const f = filas.find(x => x.token_hash === p[0] && !x.used_at && x.expires_at > Date.now());
        if (!f) return { rows: [] };
        f.used_at = Date.now();
        return { rows: [{ user_id: f.user_id }] };
      }
      throw new Error('consulta inesperada');
    }
  };
}

test('el enlace guarda solo el hash, sirve una vez y el nuevo invalida al anterior', async () => {
  const pool = poolFalso();
  const env = { APP_URL: 'https://m.cl' };
  const a = await acceso.crearEnlace(7, env, pool);
  assert.match(a.url, /^https:\/\/m\.cl\/#\/restablecer\?token=/);
  assert.ok(!JSON.stringify(pool.filas).includes(a.token), 'no se guarda el enlace en claro');
  const b = await acceso.crearEnlace(7, env, pool);
  await assert.rejects(acceso.consumirEnlace(a.token, pool), e => e.statusCode === 400);
  assert.equal(await acceso.consumirEnlace(b.token, pool), 7);
  await assert.rejects(acceso.consumirEnlace(b.token, pool), /ya venció/);
  await assert.rejects(acceso.consumirEnlace('corto', pool), e => e.statusCode === 400);
  await assert.rejects(acceso.consumirEnlace(b.token, null), e => e.statusCode === 503);
});

test('el correo de recuperación lleva el enlace, el plazo y no revela la contraseña', async () => {
  let enviado = null;
  await acceso.enviarEnlace({ para: 'a@b.cl', nombre: 'Ana', url: 'https://m.cl/#/restablecer?token=abc', minutos: 30 },
    { MAIL_FROM: 'MetaHub <no@m.cl>' }, m => { enviado = m; return Promise.resolve(); });
  assert.equal(enviado.to, 'a@b.cl');
  assert.equal(enviado.from, 'MetaHub <no@m.cl>');
  assert.match(enviado.text, /Hola, Ana:/);
  assert.match(enviado.text, /30 minutos/);
  assert.match(enviado.text, /token=abc/);
});
