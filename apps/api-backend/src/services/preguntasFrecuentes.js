/**
 * Preguntas frecuentes del asistente técnico, sin IA y sin costo (ADR-042).
 *
 * Cada respuesta se arma con reglas a partir de dos fuentes y nada más:
 *   1. el análisis de la sesión (valores medidos, fallas, plan, nivel y confianza);
 *   2. la base de evidencia verificada (evidenciaBase.json, exportada de cv-service/evidencia.py; sus 20 referencias
 *      se contrastaron con Crossref, ver analysis/validacion_bibliografia.json).
 * Cada párrafo declara su origen:
 *   - "analisis":  dato de este video; no necesita cita.
 *   - "evidencia": afirmación de la literatura, con su nivel (A, B, C, D, en_contra) y al menos una referencia de la base.
 *   - "criterio":  decisión de diseño de VeloPist sin estudio que la respalde; se dice explícitamente.
 * validar() descarta todo párrafo de evidencia sin referencias o con una referencia que no esté en la base.
 */
const BASE = require('./evidenciaBase.json');

const PREGUNTAS = [
  { id: 'prioridad', texto: '¿Qué corrijo primero y por qué?' },
  { id: 'importa', texto: '¿Estas fallas importan para el rendimiento?' },
  { id: 'ejercicios', texto: '¿Los ejercicios propuestos funcionan?' },
  { id: 'velocidad', texto: '¿Qué entrenamiento mejora más la velocidad?' },
  { id: 'indicaciones', texto: '¿Cómo le doy las indicaciones al atleta?' },
  { id: 'escolar', texto: '¿Sirve la referencia para un escolar?' },
  { id: 'asimetria', texto: '¿Debo corregir la diferencia entre piernas?' },
  { id: 'lesion', texto: '¿Hay riesgo de lesión?' },
  { id: 'medicion', texto: '¿Por qué no se pudo medir todo?' },
  { id: 'confianza', texto: '¿Cuánto confío en este resultado?' },
  { id: 'repetir', texto: '¿Cuándo grabo el próximo video?' }
];
const IDS = new Set(PREGUNTAS.map(p => p.id));

const NIVEL_TEXTO = {
  A: 'Evidencia A: síntesis de estudios o ensayo controlado',
  B: 'Evidencia B: estudio con medición directa',
  C: 'Evidencia C: revisión narrativa, consenso o simulación',
  D: 'Evidencia D: práctica de entrenadores, sin estudio que la pruebe',
  en_contra: 'Evidencia en contra: los estudios no encuentran la asociación'
};

const analisis = texto => ({ origen: 'analisis', texto });
const criterio = texto => ({ origen: 'criterio', texto });
/** Párrafo de evidencia desde un bloque {nivel, texto, referencias} de la base (o {citas:[{id}]} del análisis). */
function evidencia(bloque, prefijo = '') {
  if (!bloque) return null;
  const refs = Array.isArray(bloque.referencias) ? bloque.referencias
    : (Array.isArray(bloque.citas) ? bloque.citas.map(c => (typeof c === 'string' ? c : c?.id)) : []);
  return { origen: 'evidencia', nivel: bloque.nivel, texto: (prefijo + (bloque.texto || '')).trim(), citas: refs.filter(Boolean) };
}

function edadDe(analysis) {
  const e = analysis?.recomendaciones?.banda_edad?.edad;
  return Number.isInteger(e) ? e : null;
}

const RESPUESTAS = {
  prioridad(ctx) {
    const p = ctx.plan_correccion[0];
    if (!p) return [analisis(ctx.hallazgos.length
      ? 'Las diferencias detectadas no tienen una corrección técnica asociada: no hay un ejercicio que priorizar.'
      : 'Este análisis no tiene fallas comparadas con la referencia, así que no hay nada que priorizar.')];
    const out = [analisis(`Primero: ${p.nombre}. ${p.que_corregir || ''}`.trim())];
    out.push(criterio('El plan se ordena por cuánto se aleja cada variable de la referencia (|z| mayor primero) y, a igual '
      + 'urgencia, de ejercicios de iniciación a avanzados. Las fallas con evidencia en contra de su relación con el '
      + 'rendimiento van al final (reglas de VeloPist, ADR-027 y ADR-033).'));
    out.push(evidencia(p.evidencia?.relevancia, '¿Importa? '));
    out.push(evidencia(p.evidencia?.correccion, '¿Los ejercicios la corrigen? '));
    return out;
  },
  importa(ctx) {
    const out = [];
    for (const p of ctx.plan_correccion) {
      out.push(evidencia(p.evidencia?.relevancia, `${p.nombre}: `));
    }
    for (const h of ctx.hallazgos.filter(x => !x.correccion && x.sin_correccion)) out.push(analisis(`${h.titulo}: ${h.sin_correccion}`));
    if (!out.length) out.push(analisis('Este análisis no tiene fallas comparadas con la referencia.'));
    return out;
  },
  ejercicios(ctx) {
    const out = [];
    for (const p of ctx.plan_correccion) {
      for (const e of p.ejercicios) {
        out.push(evidencia(e.evidencia || BASE.ejercicios[e.catalogo_id], `${e.catalogo_id} · ${e.nombre}: `));
      }
    }
    if (!out.length) out.push(analisis('Este análisis no propone ejercicios.'));
    out.push(criterio('La dosis (series y repeticiones) sale del catálogo según la banda de edad; es una propuesta que el '
      + 'entrenador ajusta, no una prescripción validada.'));
    return out;
  },
  velocidad() {
    return [
      evidencia(BASE.fichas.propulsion.correccion),
      evidencia(BASE.ejercicios['D-04'], 'Pliometría: '),
      evidencia(BASE.fichas.front_side.relevancia, 'Mover las piernas más rápido: ')
    ];
  },
  indicaciones(ctx) {
    const out = ctx.plan_correccion.filter(p => p.cue_verbal).slice(0, 3)
      .map(p => analisis(`${p.nombre}: «${p.cue_verbal}»${p.error_evitar ? `. Error a evitar: ${p.error_evitar}` : ''}`));
    out.push(evidencia(BASE.indicaciones));
    return out;
  },
  escolar(ctx, analysis) {
    const edad = edadDe(analysis);
    const out = [analisis(edad == null ? 'La ficha no tiene la edad del atleta.' : `Edad registrada: ${edad} años.`)];
    out.push(evidencia(BASE.escolares));
    if (edad != null && edad >= 18) out.push(analisis('Es adulto: la referencia de velocistas adultos se aplica directamente.'));
    return out;
  },
  asimetria() {
    return [evidencia(BASE.asimetria)];
  },
  lesion() {
    return [
      evidencia(BASE.ejercicios['D-12'], 'Nórdico de isquiosurales: '),
      evidencia(BASE.fichas.overstriding.relevancia, 'Apoyo por delante de la cadera: '),
      criterio('VeloPist no evalúa lesiones ni dolor: no es diagnóstico. Ante dolor o molestia, el atleta debe ver a un '
        + 'profesional de la salud antes de seguir entrenando.')
    ];
  },
  medicion(ctx, analysis) {
    const n = analysis?.nivel_analisis;
    if (!n || typeof n !== 'object') return [analisis('Este análisis es anterior al informe de lo que se pudo medir.')];
    const out = [analisis(`${n.titulo || n.nivel}: ${n.resumen || ''}`.trim())];
    for (const c of (Array.isArray(n.no_comparadas) ? n.no_comparadas : []).slice(0, 6)) {
      if (c?.motivo) out.push(analisis(`${c.etiqueta || c.variable}: ${c.motivo}`));
    }
    for (const t of (Array.isArray(n.para_mejorar) ? n.para_mejorar : []).slice(0, 4)) out.push(analisis(`Para la próxima toma: ${t}`));
    out.push(criterio('Los mínimos de cuadros por segundo, pasos y calidad de la toma son reglas de medición de VeloPist '
      + '(ADR-019, ADR-023 y ADR-037); varios umbrales son de diseño y se calibran en la validación contra Kinovea.'));
    return out;
  },
  confianza(ctx, analysis) {
    const out = [];
    if (ctx.confianza) out.push(analisis(`Confianza del análisis: ${ctx.confianza.nivel}. ${(ctx.confianza.motivos || []).filter(Boolean).join(' ')}`.trim()));
    out.push(criterio('El índice técnico (IPT) usa un método publicado (adaptado de GDI y GPS) y la referencia de '
      + 'Miyashiro et al. (2019), pero su adaptación a sprint en video 2D todavía no está validada contra Kinovea: '
      + 'sirve para seguir al mismo atleta, no como nota definitiva.'));
    out.push(evidencia({ nivel: 'B', texto: 'Los valores de referencia de máxima velocidad provienen de 79 velocistas varones adultos '
      + '(Miyashiro et al., 2019): en mujeres, escolares o principiantes, una diferencia no siempre es una falla.', referencias: ['miyashiro_2019'] }));
    return out;
  },
  repetir() {
    return [
      criterio('No hay un estudio en la base que fije cada cuánto grabar. Criterio de VeloPist: grabar el video de control '
        + 'al final del plan de entrenamiento (ADR-035), en las mismas condiciones que el anterior (distancia, cámara '
        + 'lenta y zona de la pista), para que la comparación sea justa.'),
      criterio('Un cambio se considera real solo si los intervalos de confianza de ambas sesiones no se superponen '
        + '(ADR-024); una diferencia menor puede ser variación entre pasos.')
    ];
  }
};

/**
 * Valida y completa la respuesta: resuelve cada referencia en la base (cita y DOI) y descarta los párrafos de
 * evidencia sin referencia válida. Devuelve también cuántos se descartaron.
 */
function validar(parrafos) {
  const usadas = new Set();
  let descartados = 0;
  const limpios = [];
  for (const p of parrafos) {
    if (!p || !p.texto) continue;
    if (p.origen === 'evidencia') {
      const citas = (p.citas || []).filter(id => BASE.bibliografia[id]);
      if (!citas.length || !NIVEL_TEXTO[p.nivel]) { descartados++; continue; }
      citas.forEach(id => usadas.add(id));
      limpios.push({ origen: 'evidencia', nivel: p.nivel, nivel_texto: NIVEL_TEXTO[p.nivel], texto: p.texto, citas });
    } else if (p.origen === 'analisis' || p.origen === 'criterio') {
      limpios.push({ origen: p.origen, texto: p.texto });
    } else descartados++;
  }
  const referencias = [...usadas].map(id => ({ id, cita: BASE.bibliografia[id].cita, doi: BASE.bibliografia[id].doi || null }));
  return { parrafos: limpios, referencias, descartados };
}

/** Responde una pregunta frecuente sobre el análisis. ctx es el contexto seguro de asistente.contextoSeguro. */
function responder(id, ctx, analysis) {
  if (!IDS.has(id)) {
    const e = new Error('Pregunta frecuente desconocida.');
    e.statusCode = 400;
    throw e;
  }
  const r = validar(RESPUESTAS[id](ctx, analysis));
  return {
    pregunta: PREGUNTAS.find(p => p.id === id).texto,
    ...r,
    modelo: 'reglas',
    version_evidencia: BASE.version,
    validacion_bibliografica: 'Referencias contrastadas con Crossref (título, año, primer autor y DOI).'
  };
}

module.exports = { PREGUNTAS, responder, validar, BASE, NIVEL_TEXTO };
