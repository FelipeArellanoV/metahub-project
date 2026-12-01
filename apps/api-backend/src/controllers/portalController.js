/**
 * =========================================================================================
 * PROYECTO METAHUB — SEGUIMIENTO LONGITUDINAL DE LA TÉCNICA DE CARRERA EN ATLETISMO ESCOLAR
 * Escuela de Ingeniería Civil en Informática — Universidad Católica de Temuco
 *
 * Memoria / Trabajo de Título:
 * Autores: Felipe Arellano Vargas & Sofía Henríquez Soto
 * Profesor Guía: Dr. Marcos Lévano
 *
 * Módulo: Controlador del Portal del Atleta (portalController.js)
 * Descripción: Entrega al atleta SOLO sus propios datos. La identidad proviene exclusivamente
 *              del JWT firmado (req.user.id); ningún identificador de atleta se acepta desde
 *              el cliente, por lo que un atleta no puede consultar a otro.
 * =========================================================================================
 */

const dbRepository = require('../db/repository');
const { evaluable } = require('../services/evaluable');
const { getPool } = require('../db/pgClient');
const { computeProgress } = require('../services/progress');
const { obtener: obtenerPerfil } = require('../services/perfilDeportivo');
const { metricasEvolucion } = require('../services/metricasEvolucion');
const { adjuntar: adjuntarCarga } = require('../services/cargaSesion');

/** Versión principal del IPT de un análisis ("3.0-perfil" → 3); los análisis sin versión son la 1. */
function versionIpt(analysis) {
  if (!analysis || typeof analysis !== 'object') return null;
  const m = /^(\d+)/.exec(String(analysis.version || ''));
  return m ? Number(m[1]) : 1;
}

/** Resumen mínimo de un análisis v3 para la historia técnica del atleta. */
function resumenHistoria(analysis) {
  if (!analysis || versionIpt(analysis) !== 3) return null;
  const comp = analysis.comparacion_referencia || (analysis.cinematica_eventos && analysis.cinematica_eventos.comparacion) || {};
  const comparacion_referencia = {};
  for (const [k, v] of Object.entries(comp)) {
    if (v && typeof v === 'object') comparacion_referencia[k] = { estado: v.estado || null, z: typeof v.z === 'number' ? v.z : null };
  }
  const rec = analysis.recomendaciones && typeof analysis.recomendaciones === 'object' ? analysis.recomendaciones : null;
  return {
    version: analysis.version,
    comparacion_referencia,
    recomendaciones: { disponible: Boolean(rec && rec.disponible),
      hallazgos: (rec && rec.disponible && Array.isArray(rec.hallazgos) ? rec.hallazgos : []).map(h => ({
        id: h.id, titulo: h.titulo, z: h.z,
        correccion: h.correccion ? { objetivo: h.correccion.objetivo, nombre: h.correccion.nombre } : null })) }
  };
}

/**
 * Datos completos del portal del atleta autenticado
 * @route GET /api/portal/me
 */
async function getMyPortal(req, res) {
  try {
    const athlete = await dbRepository.getAthleteByUserId(req.user.id);
    if (!athlete) {
      return res.status(404).json({
        error: 'Tu cuenta no tiene una ficha de atleta vinculada. Consulta con tu entrenador.'
      });
    }

    // Sesiones más recientes primero
    const sessions = await adjuntarCarga(await dbRepository.getSessionsForAthlete(athlete.id));
    const latestWithAnalysis = sessions.find(s => s.analysis);
    const latestAnalysis = latestWithAnalysis ? latestWithAnalysis.analysis : null;
    // Seguimiento de las fallas (ADR-027): análisis anterior de la misma versión del IPT, para que el atleta vea
    // si la corrección funcionó con la misma regla que su entrenador.
    const previousAnalysis = latestWithAnalysis
      ? (sessions.slice(sessions.indexOf(latestWithAnalysis) + 1)
          .find(s => s.analysis && versionIpt(s.analysis) === versionIpt(latestAnalysis) && evaluable(s.analysis)) || {}).analysis || null
      : null;

    // Línea base personal (ADR-030): la primera evaluación v3 en que se comparó alguna variable, si no es la última.
    // Una sesión no evaluable (por ejemplo, un trote) no sirve de base: compararía carreras distintas.
    const v3 = sessions.filter(s => s.analysis && versionIpt(s.analysis) === 3 && evaluable(s.analysis));
    const primera = v3.length ? v3[v3.length - 1] : null;
    const baselineSession = primera && primera !== latestWithAnalysis && versionIpt(latestAnalysis) === 3
      && evaluable(latestAnalysis)
      ? { id: primera.id, sessionDate: primera.sessionDate, analysis: primera.analysis } : null;

    const progress = computeProgress(sessions, latestAnalysis);

    // Estado de la subida de cada sesión sin análisis: distinguir «en análisis» de «el análisis falló».
    const estadoVideo = new Map();
    const pool = getPool();
    const sinAnalisis = sessions.filter(s => !s.analysis).map(s => Number(s.id)).filter(Number.isSafeInteger);
    if (pool && sinAnalisis.length) {
      const r = await pool.query('SELECT session_id, status FROM athlete_video_uploads WHERE session_id = ANY($1::int[])', [sinAnalisis]);
      for (const row of r.rows) estadoVideo.set(Number(row.session_id), row.status);
    }

    return res.json({
      athlete: {
        id: athlete.id,
        name: athlete.name,
        age: athlete.age,
        consent: athlete.consent,
        trainerName: athlete.trainerName || null,
        sportProfile: await obtenerPerfil(athlete.id)
      },
      progress,
      sessions: sessions.map(s => ({
        id: s.id,
        sessionDate: s.sessionDate,
        iptScore: s.iptScore,
        sectorPrioritario: s.analysis && s.iptScore != null ? s.analysis.sector_prioritario || null : null,
        analizada: Boolean(s.analysis),
        estadoVideo: s.analysis ? null : estadoVideo.get(Number(s.id)) || null,
        badge: s.analysis ? s.analysis.badge || null : null,
        // Para el gráfico de evolución (ADR-025): solo el IPT v3 es comparable entre sesiones.
        iptVersion: versionIpt(s.analysis),
        metricasEvolucion: metricasEvolucion(s.analysis),
        ic95: s.analysis && Array.isArray(s.analysis.ic95) && s.analysis.ic95.length === 2 ? s.analysis.ic95 : null,
        provisional: Boolean(s.analysis && s.analysis.provisional),
        carga: s.carga,
        // Historia técnica (ADR-031): solo el estado de cada variable y las fallas con su corrección, sin el análisis completo.
        historia: resumenHistoria(s.analysis)
      })),
      latestAnalysis,
      previousAnalysis,
      baselineSession
    });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err.message });
  }
}

module.exports = {
  getMyPortal
};
