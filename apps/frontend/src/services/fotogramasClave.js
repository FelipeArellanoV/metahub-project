// Fotogramas clave (ADR-031): el cuadro real del video en el contacto, el despegue y el recobro de un paso típico,
// con el esqueleto y la medida de ese paso. Solo se muestran instantes que el análisis midió; la medida que se
// escribe es la del análisis (no se recalcula en el navegador), y el dibujo solo sirve para ubicarla en el cuerpo.

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Índices de MediaPipe Pose por pierna (sin suponer cuál es la izquierda real: se elige por la geometría).
export const PIERNAS = {
  a: { cadera: 23, rodilla: 25, tobillo: 27, talon: 29, punta: 31 },
  b: { cadera: 24, rodilla: 26, tobillo: 28, talon: 30, punta: 32 }
};

/** Ángulo interior en grados en el vértice `b`, con coordenadas en píxeles (no normalizadas). */
export function anguloInterior(a, b, c) {
  const r = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(a[1] - b[1], a[0] - b[0]);
  const g = Math.abs(r * 180 / Math.PI);
  return g > 180 ? 360 - g : g;
}

const px = (p, w, h) => [p[0] * w, p[1] * h];
const visible = p => Array.isArray(p) && p.length >= 4 && p[2] >= 0.4 && p[3] >= 0.4;

/** Pierna de apoyo de un cuadro: la del pie más bajo (mayor y), como en el servicio de visión. */
export function piernaDeApoyo(puntos) {
  const bajo = k => Math.max(...[PIERNAS[k].tobillo, PIERNAS[k].talon, PIERNAS[k].punta]
    .map(i => (visible(puntos?.[i]) ? puntos[i][1] : -Infinity)));
  const ya = bajo('a'), yb = bajo('b');
  if (!Number.isFinite(ya) && !Number.isFinite(yb)) return null;
  return ya >= yb ? 'a' : 'b';
}

/** Paso cuyo valor de `variable` está más cerca de la media del atleta (paso típico, no el más extremo). */
export function pasoTipico(pasos, variable, media) {
  const conValor = (pasos || []).map((p, i) => ({ p, i })).filter(x => num(x.p[variable]) != null);
  if (!conValor.length) return null;
  const m = num(media) ?? conValor.reduce((s, x) => s + x.p[variable], 0) / conValor.length;
  return conValor.reduce((mejor, x) => (Math.abs(x.p[variable] - m) < Math.abs(mejor.p[variable] - m) ? x : mejor));
}

/**
 * Instante del recobro: dentro del vuelo previo al contacto del paso `i`, el cuadro con la rodilla más cerrada
 * entre las dos piernas (la que avanza es la más flexionada). Devuelve el tiempo del archivo o null.
 */
export function instanteRecobro(track, desde, hasta) {
  const w = track?.width || 1, h = track?.height || 1;
  let mejor = null;
  for (const f of track?.frames || []) {
    if (f.time < desde || f.time > hasta || !f.landmarks) continue;
    for (const k of ['a', 'b']) {
      const L = PIERNAS[k], p = f.landmarks;
      if (![L.cadera, L.rodilla, L.tobillo].every(i => visible(p[i]))) continue;
      const ang = anguloInterior(px(p[L.cadera], w, h), px(p[L.rodilla], w, h), px(p[L.tobillo], w, h));
      if (!mejor || ang < mejor.angulo) mejor = { tiempo: f.time, angulo: ang, pierna: k };
    }
  }
  return mejor;
}

const etiquetaEstado = {
  alteracion: { tono: 'bad', texto: 'Falla' },
  dentro_de_la_variabilidad_entre_pasos: { tono: 'warn', texto: 'No confirmada por los pasos' },
  dentro_del_error_del_metodo: { tono: 'warn', texto: 'Dentro del error del método' },
  dentro_de_referencia: { tono: 'ok', texto: 'Dentro de la referencia' }
};

/**
 * Los tres fotogramas de un análisis: contacto, despegue y recobro, cada uno con el tiempo en el archivo de video,
 * el paso elegido, la medida de ese paso y la comparación de la variable con la referencia.
 * `factor` = factor de cámara lenta (tiempo del archivo = tiempo real × factor).
 */
export function fotogramasDeAnalisis(analysis, track, factor = 1) {
  const ce = analysis?.cinematica_eventos;
  const pasos = Array.isArray(ce?.pasos) ? ce.pasos : [];
  const comp = analysis?.comparacion_referencia || ce?.comparacion || {};
  const vars = ce?.variables || {};
  if (!pasos.length) return [];
  const f = num(factor) && factor > 0 ? factor : 1;
  const info = (variable, valor, numeroPaso) => {
    const c = comp[variable] || {};
    return {
      variable, etiqueta: c.etiqueta || variable, unidad: c.unidad || '°',
      valorPaso: num(valor), mediaAtleta: num(c.valor) ?? num(vars[variable]?.media), paso: numeroPaso,
      referencia: c.referencia ? { media: c.referencia.media, de: c.referencia.de } : null,
      estado: etiquetaEstado[c.estado] || (c.estado ? { tono: 'muted', texto: 'No comparable' } : null),
      motivo: etiquetaEstado[c.estado] ? null : (c.motivo || null)
    };
  };
  const out = [];
  const tc = pasoTipico(pasos, 'rodilla_contacto', comp.rodilla_contacto?.valor ?? vars.rodilla_contacto?.media);
  if (tc) out.push({ fase: 'Contacto', tiempo: tc.p.t_contacto * f, ...info('rodilla_contacto', tc.p.rodilla_contacto, tc.i + 1) });
  const td = pasoTipico(pasos, 'rodilla_despegue', comp.rodilla_despegue?.valor ?? vars.rodilla_despegue?.media);
  if (td) out.push({ fase: 'Despegue', tiempo: td.p.t_despegue * f, ...info('rodilla_despegue', td.p.rodilla_despegue, td.i + 1) });
  const tr = pasoTipico(pasos, 'rodilla_min_balanceo', comp.rodilla_min_balanceo?.valor ?? vars.rodilla_min_balanceo?.media);
  if (tr && tr.i > 0 && track) {
    const r = instanteRecobro(track, pasos[tr.i - 1].t_despegue * f, pasos[tr.i].t_contacto * f);
    if (r) out.push({ fase: 'Recobro', tiempo: r.tiempo, pierna: r.pierna, ...info('rodilla_min_balanceo', tr.p.rodilla_min_balanceo, tr.i + 1) });
  }
  return out;
}

const f1 = v => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('es-CL', { maximumFractionDigits: 1 }) : '—');

/** Texto de un instante del paso en la comparación: paso, medida del análisis, referencia y estado; o por qué falta. */
export function etiquetaEvento(fase, info) {
  if (!info) return `${fase}: este análisis no lo midió (sin pasos válidos o sin trayectoria).`;
  const ref = info.referencia ? ` · ref. ${f1(info.referencia.media)} ± ${f1(info.referencia.de)}${info.unidad}` : '';
  return `${fase} · paso ${info.paso} · ${info.etiqueta}: ${f1(info.valorPaso)}${info.unidad}${ref}${info.estado ? ' · ' + info.estado.texto : ''}`;
}
