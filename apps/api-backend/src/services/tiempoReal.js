/**
 * Avisos en tiempo real entre atleta y entrenador (ADR-040).
 *
 * Cuando algo cambia (un análisis termina, el entrenador guarda una revisión, el atleta marca un día del plan…),
 * el código llama a publicar(tipo, { athleteId }). El aviso viaja por PostgreSQL (NOTIFY en el canal
 * metahub_eventos) y cada proceso de la API que escucha (LISTEN) lo reenvía a las conexiones abiertas de quienes
 * pueden ver a ese atleta: su propia cuenta, su entrenador y los entrenadores que comparten club (la misma regla
 * de athleteAccess, consultada en la base en cada aviso).
 *
 * El aviso no lleva datos personales: solo el tipo y los identificadores. La interfaz, al recibirlo, vuelve a
 * pedir los datos por la API normal, que aplica sus permisos. Si la conexión se corta, la interfaz reintenta y,
 * mientras tanto, sigue actualizándose cada 15 s como antes.
 *
 * Conexión del navegador: GET /api/eventos (Server-Sent Events) con el token de acceso en la cabecera
 * Authorization. Se cierra al vencer el token (15 min); la interfaz la reabre con el token renovado.
 */
const { getPool } = require('../db/pgClient');
const { verify } = require('../config/jwt');

const CANAL = 'metahub_eventos';
const TIPOS = new Set(['analisis', 'subida', 'revision', 'plan', 'carga', 'colaboracion', 'consentimiento', 'atleta']);
const LATIDO_MS = 25000;
const MAX_CONEXIONES_POR_USUARIO = 6;

const suscriptores = new Map();   // userId -> Set<res>
let oyente = null;
let latido = null;

async function destinatarios(athleteId, pool = getPool()) {
  if (!pool) return null;   // sin base: se avisa a todos los conectados (solo desarrollo con archivo)
  const r = await pool.query(`
    SELECT a.user_id AS id FROM athletes a WHERE a.id = $1 AND a.user_id IS NOT NULL
    UNION SELECT a.trainer_id FROM athletes a WHERE a.id = $1
    UNION SELECT viewer.user_id FROM athletes a
      JOIN club_memberships owner ON owner.user_id = a.trainer_id
      JOIN club_memberships viewer ON viewer.club_id = owner.club_id
      WHERE a.id = $1`, [athleteId]);
  return new Set(r.rows.map(x => Number(x.id)));
}

function escribir(res, evento) {
  try { res.write(`event: cambio\ndata: ${JSON.stringify(evento)}\n\n`); } catch { /* conexión cerrada */ }
}

async function repartir(evento) {
  if (!suscriptores.size) return;
  const para = evento.athleteId ? await destinatarios(evento.athleteId) : null;
  for (const [userId, conexiones] of suscriptores) {
    if (para && !para.has(userId)) continue;
    for (const res of conexiones) escribir(res, evento);
  }
}

/**
 * Publica un cambio. Nunca lanza: un aviso perdido no debe hacer fallar la operación que lo originó.
 * @param {string} tipo uno de TIPOS
 * @param {{athleteId?: number, sessionId?: number}} datos identificadores, sin datos personales
 */
function publicar(tipo, datos = {}) {
  if (!TIPOS.has(tipo)) return;
  const evento = { tipo, athleteId: Number(datos.athleteId) || null, sessionId: Number(datos.sessionId) || null, t: Date.now() };
  const pool = getPool();
  if (pool && oyente) {
    pool.query('SELECT pg_notify($1, $2)', [CANAL, JSON.stringify(evento)]).catch(e => console.error('Tiempo real: no se publicó', e.message));
  } else {
    repartir(evento).catch(e => console.error('Tiempo real:', e.message));
  }
}

/** Escucha el canal de PostgreSQL. Si la conexión se cae, reintenta cada 5 s. */
async function iniciar() {
  const pool = getPool();
  if (!latido) {
    latido = setInterval(() => {
      for (const conexiones of suscriptores.values()) for (const res of conexiones) { try { res.write(': latido\n\n'); } catch { /* cerrada */ } }
    }, LATIDO_MS);
    latido.unref();
  }
  if (!pool || oyente) return;
  try {
    const cliente = await pool.connect();
    oyente = cliente;
    cliente.on('notification', m => {
      if (m.channel !== CANAL) return;
      let evento; try { evento = JSON.parse(m.payload); } catch { return; }
      repartir(evento).catch(e => console.error('Tiempo real:', e.message));
    });
    cliente.on('error', e => {
      console.error('Tiempo real: se perdió la conexión de escucha', e.message);
      try { cliente.release(true); } catch { /* ya liberada */ }
      oyente = null;
      setTimeout(() => iniciar().catch(() => {}), 5000).unref();
    });
    await cliente.query(`LISTEN ${CANAL}`);
    console.log('Tiempo real: escuchando cambios.');
  } catch (e) {
    oyente = null;
    console.error('Tiempo real: no se pudo escuchar', e.message);
    setTimeout(() => iniciar().catch(() => {}), 5000).unref();
  }
}

function detener() {
  if (latido) { clearInterval(latido); latido = null; }
  for (const conexiones of suscriptores.values()) for (const res of conexiones) { try { res.end(); } catch { /* cerrada */ } }
  suscriptores.clear();
  if (oyente) { try { oyente.release(true); } catch { /* cerrada */ } oyente = null; }
}

/**
 * GET /api/eventos. Valida el token de la cabecera y deja la conexión abierta hasta que el token vence.
 */
function conectar(req, res) {
  const auth = req.headers.authorization || '';
  let user;
  try { user = verify(auth.startsWith('Bearer ') ? auth.slice(7) : ''); }
  catch { res.statusCode = 401; return res.end(JSON.stringify({ error: 'Sesión vencida.' })); }
  const userId = Number(user.id);
  const propias = suscriptores.get(userId) || new Set();
  if (propias.size >= MAX_CONEXIONES_POR_USUARIO) {
    res.statusCode = 429; res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'Demasiadas conexiones abiertas para esta cuenta.' }));
  }
  res.writeHead(200, {
    // Exactamente 'text/event-stream', sin charset: cloudflared (túnel) solo entrega al instante ese tipo; con
    // parámetros lo retiene en un búfer (prueba del 2026-12-01). SSE es UTF-8 por definición.
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  res.write('retry: 5000\n\n');
  escribir(res, { tipo: 'conectado', t: Date.now() });
  propias.add(res);
  suscriptores.set(userId, propias);
  // Se cierra al vencer el token: la interfaz se reconecta con el renovado.
  const restante = user.exp ? Math.max(1000, user.exp * 1000 - Date.now()) : 15 * 60 * 1000;
  const cierre = setTimeout(() => { try { res.end(); } catch { /* cerrada */ } }, restante);
  cierre.unref();
  req.on('close', () => {
    clearTimeout(cierre);
    propias.delete(res);
    if (!propias.size) suscriptores.delete(userId);
  });
}

function conectados() {
  let n = 0;
  for (const c of suscriptores.values()) n += c.size;
  return n;
}

module.exports = { publicar, iniciar, detener, conectar, conectados, destinatarios, TIPOS, _suscriptores: suscriptores, _repartir: repartir };
