/**
 * Sesiones renovables (ADR-040).
 *
 * El acceso sigue siendo un JWT de 15 minutos. Además, al iniciar sesión se entrega un token de renovación
 * (32 bytes aleatorios) que permite pedir un acceso nuevo sin volver a escribir la contraseña:
 *   - en la base se guarda solo su hash SHA-256;
 *   - rota en cada uso: el anterior queda revocado y se entrega uno nuevo;
 *   - vence a los SESION_DIAS días sin uso (por defecto 30);
 *   - si alguien presenta uno ya rotado (posible robo), se revocan todas las sesiones de esa cuenta;
 *   - cerrar sesión lo revoca, y cambiar la contraseña revoca todas las sesiones de la cuenta.
 * Sin PostgreSQL (modo de desarrollo con archivo), los tokens viven en memoria.
 */
const crypto = require('node:crypto');
const { getPool } = require('../db/pgClient');

const DIAS_POR_DEFECTO = 30;
const hash = t => crypto.createHash('sha256').update(String(t)).digest('hex');
const memoria = new Map();   // hash -> { userId, expira, revocado, motivo }
// Motivos de revocación: 'rotado' (se cambió por uno nuevo), 'cierre' (cerró sesión), 'todas' (cierre general).
// Solo reutilizar un token 'rotado' indica robo: uno cerrado a propósito simplemente ya no sirve.

function diasDeSesion(env = process.env) {
  const d = Number(env.SESION_DIAS);
  return Number.isInteger(d) && d >= 1 && d <= 365 ? d : DIAS_POR_DEFECTO;
}

function invalido(msg = 'La sesión venció. Inicia sesión nuevamente.') {
  const e = new Error(msg);
  e.statusCode = 401;
  return e;
}

/** Emite un token de renovación para el usuario y lo devuelve en claro (solo esta vez). */
async function emitir(userId, pool = getPool()) {
  const token = crypto.randomBytes(32).toString('base64url');
  const dias = diasDeSesion();
  if (pool) {
    await pool.query(`INSERT INTO refresh_tokens(user_id, token_hash, expires_at)
      VALUES ($1, $2, now() + make_interval(days => $3))`, [userId, hash(token), dias]);
  } else {
    memoria.set(hash(token), { userId, expira: Date.now() + dias * 864e5, revocado: false, motivo: null });
  }
  return token;
}

/**
 * Valida y rota el token. Devuelve { userId, refreshToken } con el token nuevo.
 * La revocación del anterior es atómica: dos pedidos simultáneos con el mismo token no obtienen dos sesiones.
 */
async function rotar(token, pool = getPool()) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) throw invalido();
  const h = hash(token);
  if (!pool) {
    const f = memoria.get(h);
    if (!f || f.expira < Date.now()) throw invalido();
    if (f.revocado) {
      if (f.motivo === 'rotado') { revocarTodasMemoria(f.userId); throw invalido('La sesión se cerró por seguridad. Inicia sesión nuevamente.'); }
      throw invalido();
    }
    f.revocado = true; f.motivo = 'rotado';
    return { userId: f.userId, refreshToken: await emitir(f.userId, null) };
  }
  const r = await pool.query(`UPDATE refresh_tokens SET revoked_at = now(), revoke_reason = 'rotado'
    WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now() RETURNING user_id`, [h]);
  if (!r.rows[0]) {
    // ¿Era un token ya rotado? Entonces alguien más lo tiene: se cierran todas las sesiones de la cuenta.
    const previo = await pool.query("SELECT user_id FROM refresh_tokens WHERE token_hash = $1 AND revoke_reason = 'rotado'", [h]);
    if (previo.rows[0]) {
      await revocarTodas(previo.rows[0].user_id, pool);
      throw invalido('La sesión se cerró por seguridad. Inicia sesión nuevamente.');
    }
    throw invalido();
  }
  const userId = r.rows[0].user_id;
  return { userId, refreshToken: await emitir(userId, pool) };
}

async function revocar(token, pool = getPool()) {
  if (typeof token !== 'string' || !token) return;
  if (!pool) { const f = memoria.get(hash(token)); if (f && !f.revocado) { f.revocado = true; f.motivo = 'cierre'; } return; }
  await pool.query("UPDATE refresh_tokens SET revoked_at = now(), revoke_reason = 'cierre' WHERE token_hash = $1 AND revoked_at IS NULL", [hash(token)]);
}

function revocarTodasMemoria(userId) {
  for (const f of memoria.values()) if (f.userId === userId && !f.revocado) { f.revocado = true; f.motivo = 'todas'; }
}

async function revocarTodas(userId, pool = getPool()) {
  if (!pool) return revocarTodasMemoria(userId);
  await pool.query("UPDATE refresh_tokens SET revoked_at = now(), revoke_reason = 'todas' WHERE user_id = $1 AND revoked_at IS NULL", [userId]);
}

/** Limpieza: borra tokens vencidos o revocados hace más de 7 días. */
async function limpiar(pool = getPool()) {
  if (!pool) return 0;
  const r = await pool.query(`DELETE FROM refresh_tokens WHERE expires_at < now() - interval '7 days'
    OR (revoked_at IS NOT NULL AND revoked_at < now() - interval '7 days')`);
  return r.rowCount;
}

module.exports = { emitir, rotar, revocar, revocarTodas, limpiar, diasDeSesion, _hash: hash, _memoria: memoria };
