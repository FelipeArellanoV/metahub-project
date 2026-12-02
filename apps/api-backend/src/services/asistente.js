/**
 * Asistente técnico (ADR-033).
 *
 * Híbrido: las reglas del servicio de visión detectan las fallas y arman el plan; Claude solo explica, prioriza y
 * responde preguntas del entrenador sobre ESE análisis. Garantías:
 * - Contexto mínimo: solo hallazgos, plan y su evidencia. Nunca nombres, fechas, correos ni identificadores del
 *   atleta (en su mayoría son menores de edad).
 * - Base cerrada: el modelo solo puede citar las referencias y los ejercicios que trae el análisis. El backend
 *   verifica cada cita y cada ejercicio de la respuesta y descarta lo que no esté en la base (se informa cuántos).
 * - El entrenador decide: la respuesta es una propuesta; asignar ejercicios sigue siendo una acción suya.
 */
const { getPool } = require('../db/pgClient');

const MODELO = process.env.ASISTENTE_MODELO || 'claude-opus-5-5';
const MAX_PREGUNTA = 500;

// Mensajes 5xx pensados para el usuario: app.js los deja pasar en vez de reemplazarlos por el genérico.
const MENSAJES = {
  sinClave: 'Las preguntas libres requieren la clave de la API en el servidor. Sin ella, usa «Explicar fallas y plan», que funciona con reglas.',
  claveInvalida: 'La clave del asistente no es válida.',
  sinRespuesta: 'El asistente no respondió. Intenta nuevamente.',
  incompleta: 'La respuesta del asistente quedó incompleta. Intenta con una pregunta más acotada.',
  formato: 'La respuesta del asistente no tiene el formato esperado.',
  sinBase: 'El asistente requiere PostgreSQL.'
};

function fail(status, message) {
  const e = new Error(message);
  e.statusCode = status;
  throw e;
}

const texto = (v, max = 600) => (typeof v === 'string' ? v.slice(0, max) : null);
const numero = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

function citasDe(bloque) {
  if (!bloque || typeof bloque !== 'object') return null;
  return {
    nivel: texto(bloque.nivel, 20),
    texto: texto(bloque.texto, 1200),
    citas: (Array.isArray(bloque.citas) ? bloque.citas : []).map(c => ({ id: texto(c.id, 60), cita: texto(c.cita, 400) }))
      .filter(c => c.id)
  };
}

function evidenciaDe(ev) {
  if (!ev || typeof ev !== 'object') return null;
  const out = {};
  for (const k of ['relevancia', 'correccion', 'escolares', 'indicaciones']) if (ev[k]) out[k] = citasDe(ev[k]);
  if (ev.prioridad_baja) out.prioridad_baja = true;
  return out;
}

/**
 * Lo único que se envía al modelo: hallazgos, plan, confianza y banda de edad. Devuelve también las listas
 * cerradas de citas y ejercicios permitidos.
 */
function contextoSeguro(analysis) {
  const rec = analysis && typeof analysis === 'object' ? analysis.recomendaciones : null;
  if (!rec || typeof rec !== 'object') return null;
  const hallazgos = (Array.isArray(rec.hallazgos) ? rec.hallazgos : []).map(h => ({
    id: texto(h.id, 80), titulo: texto(h.titulo, 160), valor: numero(h.valor), unidad: texto(h.unidad, 10),
    z: numero(h.z), severidad: texto(h.severidad, 10), sentido: texto(h.sentido, 10),
    interpretacion: texto(h.interpretacion, 800), fuente: texto(h.fuente, 200),
    correccion: h.correccion ? { objetivo: texto(h.correccion.objetivo, 40), nombre: texto(h.correccion.nombre, 120),
      que_corregir: texto(h.correccion.que_corregir, 600) } : null,
    sin_correccion: texto(h.sin_correccion, 800),
    evidencia: evidenciaDe(h.evidencia)
  }));
  const plan = (Array.isArray(rec.plan_correccion) ? rec.plan_correccion : []).map(p => ({
    prioridad: numero(p.prioridad), objetivo: texto(p.objetivo, 40), nombre: texto(p.nombre, 120), z_max: numero(p.z_max),
    que_corregir: texto(p.que_corregir, 600), cue_verbal: texto(p.cue_verbal, 200), error_evitar: texto(p.error_evitar, 300),
    hallazgos: (Array.isArray(p.hallazgos) ? p.hallazgos : []).map(x => texto(x, 80)),
    ejercicios: (Array.isArray(p.ejercicios) ? p.ejercicios : []).map(e => ({
      catalogo_id: texto(e.catalogo_id, 10), nombre: texto(e.nombre, 120), fase: texto(e.fase, 60),
      evidencia: citasDe(e.evidencia) })),
    evidencia: evidenciaDe(p.evidencia)
  }));
  const confianza = rec.confianza && typeof rec.confianza === 'object'
    ? { nivel: texto(rec.confianza.nivel, 10), motivos: (rec.confianza.motivos || []).slice(0, 8).map(m => texto(m, 300)) } : null;
  const ctx = {
    disponible: Boolean(rec.disponible), motivo_no_disponible: texto(rec.motivo_no_disponible, 800),
    mensaje: texto(rec.mensaje, 600), banda_edad: texto(rec.banda_edad?.etiqueta, 10),
    confianza, hallazgos, plan_correccion: plan,
    no_evaluado: (Array.isArray(rec.no_evaluado) ? rec.no_evaluado : []).slice(0, 10).map(x => texto(x, 400)),
    version_evidencia: texto(rec.version_evidencia, 20)
  };
  const citas = new Set();
  const recorrer = ev => { if (!ev) return; for (const b of Object.values(ev)) for (const c of (b?.citas || [])) citas.add(c.id); };
  hallazgos.forEach(h => recorrer(h.evidencia));
  plan.forEach(p => { recorrer(p.evidencia); p.ejercicios.forEach(e => (e.evidencia?.citas || []).forEach(c => citas.add(c.id))); });
  const ejercicios = new Set(plan.flatMap(p => p.ejercicios.map(e => e.catalogo_id)).filter(Boolean));
  return { ctx, citasPermitidas: citas, ejerciciosPermitidos: ejercicios };
}

const SISTEMA = `Eres el asistente técnico de VeloPist, una herramienta de análisis de la técnica de carrera de velocidad en video para entrenadores y profesores de educación física. Hablas en español de Chile, claro y profesional, para un entrenador.

Recibes el resultado de UN análisis: hallazgos medidos (variable, valor, z frente a la referencia publicada), un plan de corrección armado por reglas y, para cada objetivo y ejercicio, su ficha de evidencia con nivel (A, B, C, D o en_contra) y citas con su id.

Reglas:
1. Usa solo la información del análisis. No agregues fallas, valores, ejercicios ni referencias que no estén ahí.
2. Cada afirmación sobre relevancia o eficacia debe citar los id de referencia de las fichas que la respaldan (campo "citas"). Si una afirmación no tiene ficha que la respalde, no la hagas.
3. Di el nivel de evidencia con honestidad: si la corrección es nivel D, di que es práctica de entrenadores sin estudios; si la relevancia es "en_contra", dilo y recomienda prioridad baja.
4. Solo puedes proponer ejercicios del plan, por su catalogo_id. La dosis la define el catálogo según la banda de edad; no inventes series ni repeticiones.
5. No es diagnóstico médico ni prescripción clínica. Si hay dolor o molestia, deriva a un profesional de salud.
6. Si el análisis no está disponible o la confianza es baja, explica por qué y cómo grabar mejor; no interpretes la técnica.
7. Si la pregunta del entrenador no se puede responder con este análisis, marca fuera_de_alcance y explica qué haría falta.
8. Si la banda de edad es escolar, recuerda que la referencia es de velocistas adultos.`;

const ESQUEMA = {
  type: 'object',
  properties: {
    resumen: { type: 'string' },
    explicacion: { type: 'array', items: { type: 'object', properties: {
      texto: { type: 'string' }, citas: { type: 'array', items: { type: 'string' } } },
      required: ['texto', 'citas'], additionalProperties: false } },
    plan: { type: 'array', items: { type: 'object', properties: {
      catalogo_id: { type: 'string' }, motivo: { type: 'string' }, citas: { type: 'array', items: { type: 'string' } } },
      required: ['catalogo_id', 'motivo', 'citas'], additionalProperties: false } },
    advertencias: { type: 'array', items: { type: 'string' } },
    fuera_de_alcance: { type: 'boolean' }
  },
  required: ['resumen', 'explicacion', 'plan', 'advertencias', 'fuera_de_alcance'],
  additionalProperties: false
};

/** Verifica la respuesta contra la base cerrada: descarta citas y ejercicios que no existan en el análisis. */
function verificar(respuesta, citasPermitidas, ejerciciosPermitidos) {
  const descartes = { citas: [], ejercicios: [] };
  const limpiarCitas = lista => (Array.isArray(lista) ? lista : []).filter(id => {
    if (citasPermitidas.has(id)) return true;
    descartes.citas.push(String(id));
    return false;
  });
  const explicacion = (respuesta.explicacion || []).map(p => ({ texto: String(p.texto || ''), citas: limpiarCitas(p.citas) }))
    .filter(p => p.texto);
  const plan = (respuesta.plan || []).filter(p => {
    if (ejerciciosPermitidos.has(p.catalogo_id)) return true;
    descartes.ejercicios.push(String(p.catalogo_id));
    return false;
  }).map(p => ({ catalogo_id: p.catalogo_id, motivo: String(p.motivo || ''), citas: limpiarCitas(p.citas) }));
  return {
    resumen: String(respuesta.resumen || ''),
    explicacion, plan,
    advertencias: (respuesta.advertencias || []).map(String),
    fuera_de_alcance: Boolean(respuesta.fuera_de_alcance),
    verificacion: {
      citas_descartadas: descartes.citas, ejercicios_descartados: descartes.ejercicios,
      fiel: !descartes.citas.length && !descartes.ejercicios.length,
      sin_respaldo: explicacion.filter(p => !p.citas.length).length
    }
  };
}

const ids = bloque => (bloque?.citas || []).map(c => c.id).filter(Boolean);

/**
 * Explicación sin modelo de lenguaje: se arma solo con las fichas del análisis, en el mismo formato que la de Claude.
 * Es la respuesta cuando no hay clave de API, y la línea base reproducible con que se compara al asistente.
 */
function explicarPorReglas(ctx) {
  const explicacion = [], plan = [], advertencias = [];
  if (!ctx.disponible) {
    return { resumen: ctx.motivo_no_disponible || 'El análisis no está disponible para interpretar la técnica.',
      explicacion, plan, advertencias: (ctx.confianza?.motivos || []).filter(Boolean), fuera_de_alcance: false };
  }
  for (const p of ctx.plan_correccion) {
    const ev = p.evidencia || {};
    explicacion.push({ texto: `Prioridad ${p.prioridad}: ${p.nombre}. ${p.que_corregir || ''}`.trim(), citas: [] });
    if (ev.relevancia) explicacion.push({ texto: `¿Importa esta falla? ${ev.relevancia.texto}`, citas: ids(ev.relevancia) });
    if (ev.correccion) explicacion.push({ texto: `¿Los ejercicios la corrigen? ${ev.correccion.texto}`, citas: ids(ev.correccion) });
    if (p.cue_verbal) advertencias.push(`Indicación para el atleta (${p.nombre}): «${p.cue_verbal}».` +
      (p.error_evitar ? ` Error a evitar: ${p.error_evitar}` : ''));
    for (const e of p.ejercicios) {
      plan.push({ catalogo_id: e.catalogo_id, motivo: `${e.fase}: ${e.nombre}. ${e.evidencia?.texto || ''}`.trim(),
        citas: ids(e.evidencia) });
    }
  }
  for (const h of ctx.hallazgos.filter(x => !x.correccion && x.sin_correccion)) {
    explicacion.push({ texto: `${h.titulo}: ${h.sin_correccion}`, citas: ids(h.evidencia?.relevancia) });
  }
  if (ctx.plan_correccion.some(p => p.evidencia?.prioridad_baja)) {
    advertencias.push('Una o más fallas tienen evidencia en contra de su relación con el rendimiento: van al final del plan.');
  }
  const escolar = ctx.plan_correccion.map(p => p.evidencia?.escolares).find(Boolean);
  if (escolar) explicacion.push({ texto: `Escolares: ${escolar.texto}`, citas: ids(escolar) });
  advertencias.push('Apoyo a la decisión del entrenador; no es diagnóstico. Ante dolor o molestia, derivar a un profesional de salud.');
  const n = ctx.hallazgos.length;
  const resumen = !n ? (ctx.mensaje || 'No se detectaron fallas fuera de la referencia.')
    : ctx.plan_correccion.length
      ? `${n} ${n === 1 ? 'falla detectada' : 'fallas detectadas'}. Prioridad: ${ctx.plan_correccion[0].nombre}.`
      : (ctx.mensaje || `${n} ${n === 1 ? 'diferencia' : 'diferencias'} sin corrección técnica asociada.`);
  return { resumen, explicacion, plan, advertencias, fuera_de_alcance: false };
}

let clienteSdk = null;
function cliente() {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) return null;
  if (!clienteSdk) {
    const Anthropic = require('@anthropic-ai/sdk');
    const C = Anthropic.default || Anthropic;
    clienteSdk = new C();
  }
  return clienteSdk;
}

/**
 * Llama a Claude con el contexto seguro y devuelve la respuesta verificada.
 * `sdk` permite inyectar un cliente falso en las pruebas.
 */
async function consultar(ctxSeguro, pregunta, sdk = cliente()) {
  const { ctx, citasPermitidas, ejerciciosPermitidos } = ctxSeguro;
  if (!sdk && !pregunta) {
    return { ...verificar(explicarPorReglas(ctx), citasPermitidas, ejerciciosPermitidos), modelo: 'reglas',
      version_evidencia: ctx.version_evidencia };
  }
  if (!sdk) fail(503, MENSAJES.sinClave);
  const pedido = pregunta
    ? `Pregunta del entrenador: ${pregunta}`
    : 'Explica al entrenador las fallas detectadas, en orden de prioridad, con su respaldo, y propón el plan de ejercicios.';
  let r;
  try {
    r = await sdk.beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA } },
      system: SISTEMA,
      messages: [{ role: 'user', content: `Análisis (JSON):\n${JSON.stringify(ctx)}\n\n${pedido}` }]
    });
  } catch (err) {
    const Anthropic = require('@anthropic-ai/sdk');
    const C = Anthropic.default || Anthropic;
    if (err instanceof C.RateLimitError) fail(429, 'El asistente está ocupado. Intenta en un minuto.');
    if (err instanceof C.AuthenticationError) fail(503, MENSAJES.claveInvalida);
    if (err instanceof C.APIError) fail(502, MENSAJES.sinRespuesta);
    throw err;
  }
  if (r.stop_reason === 'refusal') fail(422, 'El asistente no pudo responder esta consulta.');
  if (r.stop_reason === 'max_tokens') fail(502, MENSAJES.incompleta);
  const bloque = (r.content || []).find(b => b.type === 'text');
  let datos;
  try {
    datos = JSON.parse(bloque ? bloque.text : '');
  } catch {
    fail(502, MENSAJES.formato);
  }
  return { ...verificar(datos, citasPermitidas, ejerciciosPermitidos), modelo: r.model,
    version_evidencia: ctx.version_evidencia };
}

/** Valida la pregunta: opcional, texto de hasta 500 caracteres. */
function validarPregunta(body) {
  const p = body && typeof body.pregunta === 'string' ? body.pregunta.trim() : '';
  if (p.length > MAX_PREGUNTA) fail(400, `La pregunta admite hasta ${MAX_PREGUNTA} caracteres.`);
  return p || null;
}

/** Endpoint: solo el entrenador responsable del atleta consulta sobre el análisis de su sesión. */
async function responder(user, sessionId, body) {
  const pool = getPool();
  if (!pool) fail(503, MENSAJES.sinBase);
  const id = Number(sessionId);
  if (!Number.isSafeInteger(id) || id < 1) fail(400, 'Identificador de sesión inválido.');
  const pregunta = validarPregunta(body);
  const ses = (await pool.query(
    'SELECT s.analysis, a.trainer_id AS "trainerId" FROM sessions s JOIN athletes a ON a.id = s.athlete_id WHERE s.id = $1',
    [id])).rows[0];
  if (!ses) fail(404, 'Sesión no encontrada.');
  if (!(user.role === 'entrenador' && ses.trainerId === user.id)) fail(403, 'Solo el entrenador responsable consulta al asistente.');
  const seguro = contextoSeguro(ses.analysis);
  if (!seguro) fail(409, 'Esta sesión no tiene un análisis con hallazgos para explicar.');
  // Preguntas frecuentes (ADR-042): reglas sobre el análisis y la base de evidencia verificada, sin IA ni costo.
  if (body && typeof body.frecuente === 'string') return require('./preguntasFrecuentes').responder(body.frecuente, seguro.ctx, ses.analysis);
  return consultar(seguro, pregunta);
}

module.exports = { MENSAJES, contextoSeguro, verificar, explicarPorReglas, consultar, validarPregunta, responder, SISTEMA, ESQUEMA };
