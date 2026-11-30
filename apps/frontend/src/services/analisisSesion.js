// Lectura común del análisis de una sesión (ADR-023). La usan el Inicio y Ejercicios del entrenador y el
// Portal del atleta, para que las dos vistas muestren el mismo "último análisis" con los mismos datos.

import { diferenciasEntre, evaluable, tablaVariables } from './detalleAnalisis.js';
import { versionIpt } from './informeIpt.js';

const tieneAnalisis = s => Boolean(s && s.analysis && typeof s.analysis === 'object');
const numero = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Sesión más reciente que ya tiene análisis (las sesiones llegan de la más reciente a la más antigua). */
export function ultimaSesionConAnalisis(sessions) {
  return (sessions || []).find(tieneAnalisis) || null;
}

/** IPT de una sesión: el guardado en la sesión o, si falta, el del análisis. */
export function iptDeSesion(s) {
  return numero(s?.iptScore) ?? numero(s?.analysis?.ipt_score);
}

/**
 * Datos del análisis que comparten ambas vistas. Nunca inventa: lo que falta queda en null.
 * - ipt y motivoSinIpt: un análisis puede no tener IPT (trote, pies tapados…) y entonces trae el motivo.
 * - rodillaRecobro: rodilla mínima en el recobro medida por paso; en análisis antiguos, la mínima del video.
 * - simetriaPasos: puntaje del sector de simetría por pasos alternos (pierna A y B). La simetría por rótulos
 *   izquierda/derecha de MediaPipe no se usa: no es fiable en vista lateral.
 */
export function resumenDeAnalisis(sesion) {
  const a = sesion?.analysis || {};
  const rec = a.recomendaciones && typeof a.recomendaciones === 'object' ? a.recomendaciones : null;
  const hallazgos = rec && rec.disponible ? (rec.hallazgos || []) : [];
  const recobro = a.cinematica_eventos?.variables?.rodilla_min_balanceo;
  const sectorSim = a.desglose_sectores?.simetria_bilateral;
  return {
    ipt: iptDeSesion(sesion),
    motivoSinIpt: iptDeSesion(sesion) == null ? (a.motivo || rec?.motivo_no_disponible || null) : null,
    version: a.version || null,
    ic95: Array.isArray(a.ic95) && a.ic95.length === 2 ? a.ic95 : null,
    sectorPrioritario: iptDeSesion(sesion) != null && typeof a.sector_prioritario === 'string' ? a.sector_prioritario : null,
    confianza: rec?.confianza?.nivel || null,
    hallazgos,
    recomendaciones: rec,
    rodillaRecobro: numero(recobro?.media) ?? numero(a.summary_metrics?.min_knee_flexion),
    simetriaPasos: a.version && Array.isArray(sectorSim?.variables) && sectorSim.variables.length ? numero(sectorSim.score) : null
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Seguimiento de las fallas (ADR-027): ¿la corrección funcionó? Compara cada falla del último análisis con la misma
// variable del análisis anterior de la misma versión del IPT. Un cambio es real solo si los IC 95 % de los pasos
// no se superponen; si no, puede ser variación entre pasos.


// "No confirmada por los pasos" no cuenta: la media sigue fuera de 2 DE, solo que la variación no permite afirmarlo.
const ESTADOS_SIN_FALLA = new Set(['dentro_de_referencia', 'dentro_del_error_del_metodo']);

/**
 * Análisis anterior al de `sesion`, de la misma versión del IPT y evaluable (las sesiones llegan de la más reciente a la
 * más antigua). Un análisis en que nada se pudo comparar no sirve para decir si una falla mejoró.
 */
export function analisisAnteriorComparable(sessions, sesion) {
  const lista = sessions || [];
  const i = lista.indexOf(sesion);
  if (!sesion?.analysis || i < 0) return null;
  const v = versionIpt(sesion.analysis);
  return lista.slice(i + 1).find(s => tieneAnalisis(s) && versionIpt(s.analysis) === v && evaluable(s.analysis))?.analysis || null;
}

/** Lectura breve del cambio de una variable entre dos análisis. */
export function lecturaCambio(c) {
  if (!c || c.seAcerca == null) return null;
  if (c.delta === 0 || (c.zAntes != null && Math.abs(c.zAntes) === Math.abs(c.zDespues))) return { tono: 'muted', texto: 'Sin cambio' };
  const sentido = c.seAcerca ? 'Se acercó a la referencia' : 'Se alejó de la referencia';
  if (c.real === true) return { tono: c.seAcerca ? 'ok' : 'bad', texto: sentido + ' (cambio real)' };
  if (c.real === false) return { tono: 'muted', texto: sentido + ', pero dentro de la variación entre pasos' };
  return { tono: 'muted', texto: sentido + ' (sin intervalo para confirmarlo)' };
}

/**
 * Seguimiento entre el análisis anterior y el actual:
 * - porHallazgo: para cada falla actual, el valor antes y ahora y su lectura;
 * - corregidas: fallas del análisis anterior cuya variable ahora está dentro de la referencia o del error del método.
 * Sin análisis anterior comparable devuelve null: no se inventa una tendencia.
 */
export function seguimientoDeFallas(actual, anterior) {
  if (!actual || !anterior || versionIpt(actual) !== versionIpt(anterior)) return null;
  const difs = new Map(diferenciasEntre(anterior, actual).map(d => [d.variable, d]));
  const hallazgosDe = a => (a?.recomendaciones?.disponible ? a.recomendaciones.hallazgos || [] : []);
  const actuales = hallazgosDe(actual);
  const porHallazgo = {};
  for (const h of actuales) {
    const d = difs.get(h.id);
    if (d) porHallazgo[h.id] = { antes: d.antes, despues: d.despues, unidad: d.unidad, lectura: lecturaCambio(d) };
  }
  const idsActuales = new Set(actuales.map(h => h.id));
  const estadoAhora = new Map(tablaVariables(actual).flatMap(g => g.filas).map(f => [f.variable, f]));
  const corregidas = hallazgosDe(anterior)
    .filter(h => !idsActuales.has(h.id) && ESTADOS_SIN_FALLA.has(estadoAhora.get(h.id)?.estado))
    .map(h => ({ id: h.id, titulo: h.titulo, antes: difs.get(h.id)?.antes ?? h.valor, despues: estadoAhora.get(h.id).media,
                 unidad: h.unidad || estadoAhora.get(h.id).unidad }));
  return { porHallazgo, corregidas };
}
