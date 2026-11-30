// Respaldo bibliográfico de las correcciones (ADR-033). Solo lee lo que el análisis trae; no agrega referencias.
// Los niveles de los ejercicios del catálogo vienen de evidenciaEjercicios.json, generado desde cv-service/evidencia.py.
import EVIDENCIA_EJERCICIOS from './evidenciaEjercicios.json' with { type: 'json' };

export const NIVEL_EVIDENCIA = {
  A: { etiqueta: 'Evidencia A', tono: 'ok', texto: 'Metaanálisis, revisión sistemática o ensayo controlado.' },
  B: { etiqueta: 'Evidencia B', tono: 'ok', texto: 'Estudio con medición directa.' },
  C: { etiqueta: 'Evidencia C', tono: 'warn', texto: 'Revisión narrativa, consenso o simulación.' },
  D: { etiqueta: 'Práctica de entrenadores', tono: 'warn', texto: 'Sin estudios que lo prueben.' },
  en_contra: { etiqueta: 'Evidencia en contra', tono: 'bad', texto: 'Estudios no encuentran la asociación que la práctica supone.' }
};

const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);

function bloque(b) {
  const x = obj(b);
  if (!x || typeof x.nivel !== 'string') return null;
  return {
    nivel: x.nivel,
    etiqueta: NIVEL_EVIDENCIA[x.nivel]?.etiqueta || x.nivel,
    tono: NIVEL_EVIDENCIA[x.nivel]?.tono || 'muted',
    texto: typeof x.texto === 'string' ? x.texto : '',
    citas: (Array.isArray(x.citas) ? x.citas : []).filter(c => c && typeof c.id === 'string' && typeof c.cita === 'string')
      .map(c => ({ id: c.id, cita: c.cita, doi: typeof c.doi === 'string' ? c.doi : null }))
  };
}

/** Respaldo de la prescripción principal: relevancia de la falla, eficacia de la corrección y nota escolar. */
export function respaldoDe(analysis) {
  const ev = obj(analysis?.prescripcion_completa?.evidencia);
  if (!ev) return null;
  const r = { relevancia: bloque(ev.relevancia), correccion: bloque(ev.correccion), escolares: bloque(ev.escolares),
    prioridadBaja: Boolean(ev.prioridad_baja) };
  return r.relevancia || r.correccion ? r : null;
}

/** Todas las referencias que trae el análisis (plan, ejercicios y hallazgos), por id. */
export function bibliografiaDe(analysis) {
  const mapa = new Map();
  const agregar = b => { for (const c of bloque(b)?.citas || []) mapa.set(c.id, c); };
  const rec = obj(analysis?.recomendaciones);
  for (const p of Array.isArray(rec?.plan_correccion) ? rec.plan_correccion : []) {
    for (const b of Object.values(obj(p.evidencia) || {})) agregar(b);
    for (const e of Array.isArray(p.ejercicios) ? p.ejercicios : []) agregar(e.evidencia);
  }
  for (const h of Array.isArray(rec?.hallazgos) ? rec.hallazgos : []) for (const b of Object.values(obj(h.evidencia) || {})) agregar(b);
  return mapa;
}

/** «Hunter JP, Marshall RN, McNair PJ. Título. 2005;…» → «Hunter et al., 2005». */
export function citaCorta(cita) {
  if (typeof cita !== 'string' || !cita.trim()) return '';
  const autores = cita.split('. ')[0].split(',').map(a => a.trim()).filter(Boolean);
  const primero = (autores[0] || '').split(' ').filter(p => !/^[A-ZÁÉÍÓÚÑØ]{1,3}$/.test(p)).join(' ');
  const anio = (cita.match(/(?:19|20)[0-9]{2}(?![0-9])/) || [""])[0];
  const quien = autores.length > 2 || /et al/.test(cita.split('. ')[0]) ? `${primero} et al.` : autores.length === 2
    ? `${primero} y ${(autores[1] || '').split(' ').filter(p => !/^[A-ZÁÉÍÓÚÑØ]{1,3}$/.test(p)).join(' ')}` : primero;
  return anio ? `${quien}, ${anio}` : quien;
}

/** Nivel de evidencia de un ejercicio del catálogo; sin ficha, se dice que no se prescribe automáticamente. */
export function nivelDeEjercicio(id) {
  const e = EVIDENCIA_EJERCICIOS.ejercicios[id];
  if (!e) return { etiqueta: 'Sin ficha de evidencia', tono: 'muted', texto: 'Ejercicio de catálogo: no se prescribe automáticamente a partir de una falla.', citas: [] };
  const n = NIVEL_EVIDENCIA[e.nivel] || { etiqueta: e.nivel, tono: 'muted' };
  return { nivel: e.nivel, etiqueta: n.etiqueta, tono: n.tono, texto: e.texto, citas: e.citas };
}
