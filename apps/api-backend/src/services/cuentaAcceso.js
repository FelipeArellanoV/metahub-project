/**
 * Acceso a la cuenta (ADR-039): registro de entrenadores según la política de la instalación y recuperación de la
 * contraseña con un enlace de un solo uso.
 *
 * Registro (REGISTRO_ENTRENADORES):
 *   abierto  cualquiera crea una cuenta de entrenador (valor por defecto en desarrollo);
 *   codigo   se exige el código de invitación CODIGO_REGISTRO, que la institución entrega a sus entrenadores;
 *   cerrado  no se crean cuentas desde la página (las crea el administrador).
 *
 * Recuperación: se guarda solo el hash SHA-256 del enlace, vence en RESET_TTL_MIN minutos y sirve una vez. La
 * respuesta a "olvidé mi contraseña" es la misma exista o no el correo, para no revelar qué cuentas hay.
 * El correo sale por SMTP (SMTP_URL y MAIL_FROM). Sin SMTP, el administrador genera el enlace con
 * `node scripts/enlace-restablecer.js <correo>` y se lo entrega a la persona.
 */
const crypto = require('node:crypto');
const { getPool } = require('../db/pgClient');

const MODOS_REGISTRO = ['abierto', 'codigo', 'cerrado'];
const RESET_TTL_MIN = 30;
const MIN_CODIGO = 12;

function modoRegistro(env = process.env) {
  const m = String(env.REGISTRO_ENTRENADORES || (env.NODE_ENV === 'production' ? 'codigo' : 'abierto')).trim().toLowerCase();
  return MODOS_REGISTRO.includes(m) ? m : 'cerrado';
}

function iguales(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Lanza 403 si la política no permite registrar con los datos recibidos. */
function verificarRegistro(body, env = process.env) {
  const modo = modoRegistro(env);
  const fallo = msg => { const e = new Error(msg); e.statusCode = 403; return e; };
  if (modo === 'cerrado') throw fallo('El registro de entrenadores está cerrado en esta instalación. Pide una cuenta a la institución.');
  if (modo === 'codigo') {
    const esperado = env.CODIGO_REGISTRO || '';
    const recibido = typeof body?.codigoInvitacion === 'string' ? body.codigoInvitacion.trim() : '';
    if (!esperado || !recibido || !iguales(recibido, esperado)) throw fallo('Código de invitación incorrecto. Pídelo a la institución.');
  }
}

function correoDisponible(env = process.env) {
  return Boolean(env.SMTP_URL && env.MAIL_FROM && urlApp(env));
}

function urlApp(env = process.env) {
  return (env.APP_URL || (env.CORS_ORIGINS || '').split(',')[0] || '').trim().replace(/\/+$/, '');
}

function configuracionPublica(env = process.env) {
  return { registro: modoRegistro(env), recuperacionPorCorreo: correoDisponible(env) };
}

const hash = token => crypto.createHash('sha256').update(token).digest('hex');

/** Crea un enlace de restablecimiento para el usuario. Invalida los enlaces anteriores sin usar. */
async function crearEnlace(userId, env = process.env, pool = getPool()) {
  if (!pool) { const e = new Error('La recuperación de contraseña requiere PostgreSQL.'); e.statusCode = 503; throw e; }
  const token = crypto.randomBytes(32).toString('base64url');
  await pool.query('DELETE FROM password_resets WHERE user_id=$1 AND used_at IS NULL', [userId]);
  await pool.query(`INSERT INTO password_resets(user_id, token_hash, expires_at)
    VALUES ($1, $2, now() + make_interval(mins => $3))`, [userId, hash(token), RESET_TTL_MIN]);
  return { token, url: urlApp(env) + '/#/restablecer?token=' + encodeURIComponent(token), minutos: RESET_TTL_MIN };
}

/**
 * Consume el enlace y devuelve el id del usuario, o lanza 400 si no existe, venció o ya se usó.
 * Se marca como usado dentro de la misma consulta para que dos pedidos simultáneos no lo usen dos veces.
 */
async function consumirEnlace(token, pool = getPool()) {
  if (!pool) { const e = new Error('La recuperación de contraseña requiere PostgreSQL.'); e.statusCode = 503; throw e; }
  const invalido = () => { const e = new Error('El enlace no es válido o ya venció. Pide uno nuevo.'); e.statusCode = 400; return e; };
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) throw invalido();
  const r = await pool.query(`UPDATE password_resets SET used_at = now()
    WHERE token_hash=$1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`, [hash(token)]);
  if (!r.rows[0]) throw invalido();
  await pool.query('DELETE FROM password_resets WHERE user_id=$1 AND used_at IS NULL', [r.rows[0].user_id]);
  return r.rows[0].user_id;
}

let transporte = null;
function transportador(env = process.env) {
  if (!transporte) transporte = require('nodemailer').createTransport(env.SMTP_URL);
  return transporte;
}

async function enviarEnlace({ para, nombre, url, minutos }, env = process.env, enviar = m => transportador(env).sendMail(m)) {
  const saludo = nombre ? `Hola, ${nombre}:` : 'Hola:';
  const texto = `${saludo}\n\nAlguien pidió restablecer la contraseña de tu cuenta de VeloPist. Para elegir una nueva, abre este enlace ` +
    `(vence en ${minutos} minutos y sirve una sola vez):\n\n${url}\n\nSi no fuiste tú, ignora este correo: tu contraseña no cambia.\n`;
  return enviar({ from: env.MAIL_FROM, to: para, subject: 'Restablecer tu contraseña de VeloPist', text: texto });
}

module.exports = { modoRegistro, verificarRegistro, configuracionPublica, correoDisponible, crearEnlace, consumirEnlace,
  enviarEnlace, urlApp, MIN_CODIGO, RESET_TTL_MIN, MODOS_REGISTRO, _hash: hash };
