// Línea base personal (ADR-030): el atleta se compara consigo mismo. Responde a la limitación principal del método
// (la referencia publicada es de velocistas adultos): para seguir a un escolar en el tiempo, su propia evaluación
// inicial sirve de escala. Solo compara análisis v3, con el criterio de IC de los pasos.
import { diferenciasEntre, evaluable } from './detalleAnalisis.js';
export { evaluable };
import { versionIpt, cambioEntre } from './informeIpt.js';
import { lecturaCambio } from './analisisSesion.js';

const numero = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ic = a => (Array.isArray(a?.ic95) && a.ic95.length === 2 ? a.ic95 : null);

/**
 * Sesiones con análisis v3 evaluable, de la más antigua a la más reciente. Una sesión en que nada se pudo comparar
 * no sirve de línea base: compararía carreras distintas (por ejemplo, un trote con un sprint).
 */
export function sesionesComparables(sessions) {
  return (sessions || [])
    .filter(s => s && s.analysis && typeof s.analysis === 'object' && versionIpt(s.analysis) === 3 && evaluable(s.analysis))
    .slice()
    .sort((a, b) => new Date(a.sessionDate) - new Date(b.sessionDate) || a.id - b.id);
}

/**
 * Comparación de la sesión más reciente con la línea base, variable por variable.
 * `baseId` elige la sesión base (por defecto, la primera v3). Sin dos sesiones comparables devuelve null.
 */
export function comparacionConLineaBase(sessions, baseId = null) {
  const lista = sesionesComparables(sessions);
  if (lista.length < 2) return null;
  const actual = lista.at(-1);
  const base = (baseId != null && lista.find(s => String(s.id) === String(baseId) && s !== actual)) || lista[0];
  const variables = diferenciasEntre(base.analysis, actual.analysis).map(d => ({ ...d, lectura: lecturaCambio(d) }));
  const iptBase = numero(base.analysis.ipt_score ?? base.iptScore);
  const iptActual = numero(actual.analysis.ipt_score ?? actual.iptScore);
  const ipt = iptBase != null && iptActual != null
    ? { base: iptBase, actual: iptActual, ...cambioEntre({ ipt: iptBase, ic95: ic(base.analysis) }, { ipt: iptActual, ic95: ic(actual.analysis) }) }
    : null;
  return {
    base: { id: base.id, fecha: base.sessionDate },
    actual: { id: actual.id, fecha: actual.sessionDate },
    opciones: lista.filter(s => s !== actual).map(s => ({ id: s.id, fecha: s.sessionDate })),
    ipt,
    variables,
    resumen: {
      mejoran: variables.filter(v => v.real === true && v.seAcerca === true).length,
      empeoran: variables.filter(v => v.real === true && v.seAcerca === false).length,
      sinCambioReal: variables.filter(v => v.real !== true).length
    }
  };
}
