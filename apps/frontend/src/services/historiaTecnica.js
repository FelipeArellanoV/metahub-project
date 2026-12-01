// Historia técnica (ADR-031): por cada falla que tuvo el atleta, su recorrido sesión a sesión — cuándo se detectó,
// qué ejercicios se asignaron para corregirla y si hoy persiste, mejora o quedó corregida. Solo lee análisis v3
// guardados y tareas registradas; lo que no se puede saber (por ejemplo, la fecha exacta de una asignación) no se
// muestra como si se supiera.
import { versionIpt } from './informeIpt.js';
import { CATALOGO_EJERCICIOS } from './catalogoEjercicios.js';

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Estado de una variable en un análisis, agrupado para la línea de tiempo. */
export function estadoVariable(analysis, variable) {
  const c = (analysis?.comparacion_referencia || analysis?.cinematica_eventos?.comparacion || {})[variable];
  if (!c || !c.estado) return { clase: 'sin_dato', z: null };
  const z = num(c.z);
  if (c.estado === 'alteracion') return { clase: 'falla', z };
  if (c.estado === 'dentro_de_la_variabilidad_entre_pasos' || c.estado === 'dentro_del_error_del_metodo') return { clase: 'dudosa', z };
  if (c.estado === 'dentro_de_referencia') return { clase: 'ok', z };
  return { clase: 'no_comparable', z: null };
}

const hallazgosDe = a => (a?.recomendaciones?.disponible ? a.recomendaciones.hallazgos || [] : []);

/**
 * @param sessions sesiones del atleta (cualquier orden), con `analysis`
 * @param tasks    tareas asignadas al atleta ({title, done})
 * @returns [{variable, etiqueta, objetivo, nombreObjetivo, puntos:[{sesionId, fecha, clase, z}], detectada, situacion, ejercicios}]
 *   ordenadas: primero las que persisten, luego las que mejoran y al final las corregidas.
 */
export function historiaTecnica(sessions, tasks = [], catalogo = CATALOGO_EJERCICIOS) {
  const v3 = (sessions || []).filter(s => s?.analysis && versionIpt(s.analysis) === 3)
    .slice().sort((a, b) => new Date(a.sessionDate) - new Date(b.sessionDate) || a.id - b.id);
  if (!v3.length) return [];
  // Fallas que aparecieron alguna vez (las de simetría tienen su propio criterio y no se siguen aquí).
  const fallas = new Map();
  for (const s of v3) {
    for (const h of hallazgosDe(s.analysis)) {
      if (!h?.id || h.id.startsWith('simetria_') || fallas.has(h.id)) continue;
      fallas.set(h.id, { variable: h.id, etiqueta: (h.titulo || h.id).replace(' fuera del rango de referencia', ''),
        objetivo: h.correccion?.objetivo || null, nombreObjetivo: h.correccion?.nombre || null });
    }
  }
  const nombres = new Map(catalogo.map(d => [d.name.trim().toLowerCase(), d]));
  const orden = { persiste: 0, nueva: 1, mejora: 2, sin_evaluar: 3, sin_correccion: 4, corregida: 5 };
  return [...fallas.values()].map(f => {
    const puntos = v3.map(s => ({ sesionId: s.id, fecha: s.sessionDate, ...estadoVariable(s.analysis, f.variable) }));
    const primera = puntos.find(p => p.clase === 'falla');
    const evaluados = puntos.filter(p => p.clase !== 'sin_dato' && p.clase !== 'no_comparable');
    const ultimo = evaluados.at(-1);
    let situacion;
    if (!ultimo || ultimo === undefined) situacion = 'sin_evaluar';
    else if (puntos.at(-1).clase === 'sin_dato' || puntos.at(-1).clase === 'no_comparable') situacion = 'sin_evaluar';
    else if (ultimo.clase === 'ok') situacion = 'corregida';
    // "Mejorando" solo cuando la falla ya no se confirma (dentro del error o de la variación entre pasos). Una falla
    // confirmada con un |z| algo menor sigue como "persiste": esa baja puede ser ruido; la vista muestra el z de cada sesión.
    else if (ultimo.clase === 'dudosa') situacion = 'mejora';
    // Una diferencia en un sentido sin corrección técnica asociada (ADR-027) no "persiste" como falla a corregir.
    else if (!f.objetivo) situacion = 'sin_correccion';
    // "Persiste" exige que ya hubiera estado fuera de la referencia en una sesión evaluada anterior; si no, es nueva.
    else situacion = evaluados.slice(0, -1).some(p => p.clase === 'falla' || p.clase === 'dudosa') ? 'persiste' : 'nueva';
    const asignadas = f.objetivo ? (tasks || []).filter(t => {
      const d = nombres.get(String(t.title || '').trim().toLowerCase());
      return d && (d.objetivos || []).includes(f.objetivo);
    }) : [];
    return { ...f, puntos, detectada: primera ? primera.fecha : null, situacion,
      ejercicios: { total: asignadas.length, completados: asignadas.filter(t => t.done).length } };
  }).sort((a, b) => orden[a.situacion] - orden[b.situacion]);
}

export const TEXTO_SITUACION = {
  persiste: { tono: 'bad', texto: 'Persiste' },
  nueva: { tono: 'bad', texto: 'Detectada en la última sesión' },
  mejora: { tono: 'warn', texto: 'Mejorando' },
  corregida: { tono: 'ok', texto: 'Corregida' },
  sin_evaluar: { tono: 'muted', texto: 'Sin evaluar en la última sesión' },
  sin_correccion: { tono: 'muted', texto: 'Sin corrección asociada' }
};
