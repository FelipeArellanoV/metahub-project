/**
 * Carga percibida de la sesión (ADR-030): RPE de la sesión en la escala CR-10 (0 a 10; Foster et al., 2001) y
 * molestia física declarada. La registran el entrenador responsable o el propio atleta. Es contexto para leer la
 * técnica y para avisar al entrenador; no entra al IPT. Sin PostgreSQL o sin la migración 010 no hay carga (null).
 */
const { getPool } = require('../db/pgClient');

const ZONAS = ['ninguna', 'isquiotibiales', 'cuadriceps', 'gemelos', 'tobillo', 'rodilla', 'cadera', 'espalda', 'otra'];

function fail(status, message) {
  const e = new Error(message);
  e.statusCode = status;
  throw e;
}

const fila = r => ({
  rpe: Number(r.rpe),
  molestia: r.molestia,
  nota: r.nota || null,
  updatedAt: r.updated_at
});

/** Valida el cuerpo: RPE entero de 0 a 10, zona de molestia de la lista y nota breve opcional. */
function validar(body) {
  const b = body && typeof body === 'object' ? body : {};
  const rpe = Number(b.rpe);
  if (b.rpe === undefined || b.rpe === null || b.rpe === '' || !Number.isInteger(rpe) || rpe < 0 || rpe > 10) {
    fail(400, 'El esfuerzo (RPE) debe ser un número entero de 0 a 10.');
  }
  const molestia = b.molestia === undefined || b.molestia === null || b.molestia === '' ? 'ninguna' : String(b.molestia);
  if (!ZONAS.includes(molestia)) fail(400, 'Zona de molestia no válida.');
  const nota = b.nota === undefined || b.nota === null ? '' : String(b.nota).trim().slice(0, 140);
  return { rpe, molestia, nota: nota || null };
}

/** Cargas de varias sesiones, como Map(sessionId -> carga). */
async function porSesiones(ids) {
  const pool = getPool();
  const lista = [...new Set((ids || []).map(Number).filter(Number.isSafeInteger))];
  if (!pool || !lista.length) return new Map();
  try {
    const r = await pool.query('SELECT * FROM session_load WHERE session_id = ANY($1::int[])', [lista]);
    return new Map(r.rows.map(x => [Number(x.session_id), fila(x)]));
  } catch (err) {
    if (err.code === '42P01') return new Map();   // base sin la migración 010
    throw err;
  }
}

/** Agrega `carga` (o null) a cada sesión de la lista. */
async function adjuntar(sessions) {
  const mapa = await porSesiones((sessions || []).map(s => s.id));
  return (sessions || []).map(s => ({ ...s, carga: mapa.get(Number(s.id)) || null }));
}

/**
 * Guarda la carga de una sesión. Pueden hacerlo el entrenador responsable del atleta o el atleta dueño de la sesión.
 * @returns {{sessionId:number, carga:object}}
 */
async function guardar(user, sessionId, body) {
  const pool = getPool();
  if (!pool) fail(503, 'El registro de carga requiere PostgreSQL.');
  const id = Number(sessionId);
  if (!Number.isSafeInteger(id) || id < 1) fail(400, 'Identificador de sesión inválido.');
  const d = validar(body);
  const ses = (await pool.query(
    'SELECT s.id, s.athlete_id AS "athleteId", a.trainer_id AS "trainerId", a.user_id AS "userId" FROM sessions s JOIN athletes a ON a.id = s.athlete_id WHERE s.id = $1',
    [id])).rows[0];
  if (!ses) fail(404, 'Sesión no encontrada.');
  const permitido = (user.role === 'entrenador' && ses.trainerId === user.id) || (user.role === 'atleta' && ses.userId === user.id);
  if (!permitido) fail(403, 'Solo el entrenador responsable o el propio atleta registran la carga de esta sesión.');
  const r = await pool.query(`
    INSERT INTO session_load (session_id, rpe, molestia, nota, recorded_by, updated_at)
    VALUES ($1,$2,$3,$4,$5,CURRENT_TIMESTAMP)
    ON CONFLICT (session_id) DO UPDATE SET rpe=EXCLUDED.rpe, molestia=EXCLUDED.molestia, nota=EXCLUDED.nota,
      recorded_by=EXCLUDED.recorded_by, updated_at=CURRENT_TIMESTAMP
    RETURNING *`, [id, d.rpe, d.molestia, d.nota, user.id]);
  require('./tiempoReal').publicar('carga', { athleteId: ses.athleteId, sessionId: id });
  return { sessionId: id, carga: fila(r.rows[0]) };
}

module.exports = { ZONAS, validar, porSesiones, adjuntar, guardar };
