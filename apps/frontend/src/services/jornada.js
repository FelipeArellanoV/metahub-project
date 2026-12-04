// IPT de la jornada (ADR-050): texto y resumen de cada jornada que devuelve la API.
import { GLOSARIO } from './detalleAnalisis.js';

/** Resumen legible de una jornada. */
export function resumenJornada(j) {
  const comp = j.comparacion_referencia || {};
  // En menores, frecuencia y tiempo de apoyo se muestran como dato (ADR-048): no cuentan como evaluables.
  const evaluables = Object.keys(comp).filter(k => !(comp[k]?.motivo || '').startsWith('En menores'));
  const fallas = Object.entries(comp).filter(([, v]) => v?.estado === 'alteracion').map(([k, v]) => ({
    variable: k, etiqueta: v.etiqueta || GLOSARIO[k]?.nombre || k,
    enPasadas: v.consistencia_entre_pasadas?.en_pasadas ?? null,
    mismaDireccion: v.consistencia_entre_pasadas?.misma_direccion ?? null, de: v.consistencia_entre_pasadas?.de ?? null
  }));
  return {
    dia: j.dia,
    disponible: Boolean(j.disponible),
    ipt: typeof j.ipt_score === 'number' ? j.ipt_score : null,
    pasadas: (j.pasadas_incluidas || []).length,
    pasos: j.pasos_totales || 0,
    comparables: (j.variables_comparables || []).length,
    evaluables: evaluables.length,
    fallas,
    excluidas: j.pasadas_excluidas || [],
    ejercicios: (j.prescripcion?.ejercicios || []).map(e => e.nombre),
    objetivo: j.prescripcion?.objetivo || null,
    motivo: j.motivo || null
  };
}

export const fechaJornada = dia => new Date(dia + 'T12:00:00').toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' });
