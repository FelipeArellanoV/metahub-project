/**
 * Fallas del equipo (ADR-030): para cada atleta propio, las fallas de su último análisis con la corrección que
 * corresponde (ADR-027) y la carga de esa sesión. El frontend las agrupa por objetivo para armar un plan grupal.
 * Solo atletas del entrenador (canEdit): un plan se asigna a atletas propios.
 */
const repo = require('../db/repository');
const { getPool } = require('../db/pgClient');
const access = require('./athleteAccess');
const { porSesiones } = require('./cargaSesion');

const hallazgosDe = a => {
  const rec = a && a.recomendaciones;
  if (!rec || typeof rec !== 'object' || !rec.disponible || !Array.isArray(rec.hallazgos)) return [];
  return rec.hallazgos.map(h => ({
    id: h.id, titulo: h.titulo, z: typeof h.z === 'number' ? h.z : null, severidad: h.severidad || null,
    correccion: h.correccion && typeof h.correccion === 'object' ? { objetivo: h.correccion.objetivo, nombre: h.correccion.nombre, que_corregir: h.correccion.que_corregir } : (h.correccion === null ? null : undefined)
  }));
};

/**
 * ¿El análisis permite juzgar la técnica? No, si no está disponible o si no se pudo comparar ninguna variable
 * (por ejemplo, un trote): en ese caso el atleta no es "sin fallas", sino "no evaluable", con su motivo.
 */
function evaluacionDe(rec) {
  if (!rec || typeof rec !== 'object' || !rec.disponible) return { disponible: false, motivo: rec?.motivo_no_disponible || null };
  if (rec.sin_comparacion) return { disponible: false, motivo: rec.mensaje || null };
  return { disponible: true, motivo: null };
}

async function fallasEquipo(user) {
  const propios = (await access.list(user)).filter(a => a.canEdit);
  const pool = getPool();
  const ultimos = new Map();
  if (pool && propios.length) {
    const r = await pool.query(`
      SELECT DISTINCT ON (s.athlete_id) s.athlete_id AS "athleteId", s.id, s.session_date AS "sessionDate",
             s.ipt_score AS "iptScore", s.analysis
        FROM sessions s JOIN athletes a ON a.id = s.athlete_id
       WHERE a.trainer_id = $1 AND s.analysis IS NOT NULL
       ORDER BY s.athlete_id, s.session_date DESC, s.id DESC`, [user.id]);
    for (const row of r.rows) ultimos.set(Number(row.athleteId), row);
  } else {
    for (const a of propios) {
      const s = (await repo.getSessionsForAthlete(a.id)).find(x => x.analysis);
      if (s) ultimos.set(Number(a.id), s);
    }
  }
  const cargas = await porSesiones([...ultimos.values()].map(s => s.id));
  return propios.map(a => {
    const s = ultimos.get(Number(a.id));
    const rec = s && s.analysis && s.analysis.recomendaciones;
    return {
      id: a.id, name: a.name, age: a.age,
      sesion: s ? { id: s.id, fecha: s.sessionDate, ipt: s.iptScore, version: s.analysis.version || null } : null,
      ...evaluacionDe(rec),
      hallazgos: s ? hallazgosDe(s.analysis) : [],
      carga: s ? cargas.get(Number(s.id)) || null : null
    };
  });
}

module.exports = { fallasEquipo, hallazgosDe, evaluacionDe };
