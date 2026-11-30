// Visualizaciones técnicas por sesión (ADR-034): mapa del cuerpo, secuencia del paso y estela del pie y la cadera.
// Todo sale del análisis guardado y de la trayectoria de pose detectada en el video del propio alumno; nada se
// inventa: sin pasos medidos o sin trayectoria, cada función devuelve null y la pantalla dice por qué.
import { pasoTipico } from './fotogramasClave.js';

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Variables de la referencia agrupadas por zona del cuerpo (las de ritmo no tienen zona: se muestran aparte).
export const ZONAS = {
  pie: { nombre: 'Pie al apoyar y despegar', variables: ['distancia_relativa_contacto', 'distancia_relativa_despegue'] },
  rodilla: { nombre: 'Rodilla', variables: ['rodilla_contacto', 'rodilla_despegue', 'rodilla_min_balanceo'] },
  muslo: { nombre: 'Muslo y cadera', variables: ['muslo_contacto', 'muslo_despegue', 'muslo_max_elevacion', 'muslo_contralateral_contacto'] },
  ritmo: { nombre: 'Ritmo', variables: ['tiempo_apoyo_s', 'frecuencia_paso_hz'] }
};

const GRAVEDAD = { falla: 3, dudosa: 2, ok: 1, no_comparable: 0 };

/** Estado visual de una variable: falla confirmada, fuera de 2 DE sin confirmar, dentro o no comparable. */
export function estadoVisual(c) {
  if (!c || typeof c !== 'object') return 'no_comparable';
  if (c.estado === 'alteracion') return 'falla';
  if (['dentro_de_la_variabilidad_entre_pasos', 'dentro_del_error_del_metodo', 'dentro_de_referencia'].includes(c.estado)) {
    return Math.abs(num(c.z) ?? 0) > 2 ? 'dudosa' : 'ok';
  }
  return 'no_comparable';
}

/**
 * Zonas del cuerpo con el estado de su peor variable y el detalle de cada una (valor, referencia, z, estado y la
 * corrección del hallazgo si la hay). Null si el análisis no trae comparación con la referencia.
 */
export function zonasCuerpo(analysis) {
  const comp = analysis?.comparacion_referencia || analysis?.cinematica_eventos?.comparacion;
  if (!comp || typeof comp !== 'object' || !Object.keys(comp).length) return null;
  const hallazgos = new Map((analysis?.recomendaciones?.hallazgos || []).map(h => [h.id, h]));
  const out = {};
  for (const [zona, def] of Object.entries(ZONAS)) {
    const variables = def.variables.filter(v => comp[v]).map(v => {
      const c = comp[v], h = hallazgos.get(v);
      return { variable: v, etiqueta: c.etiqueta || v, unidad: c.unidad || '', valor: num(c.valor), z: num(c.z),
        referencia: c.referencia ? { media: num(c.referencia.media), de: num(c.referencia.de) } : null,
        estado: estadoVisual(c), motivo: c.motivo || null,
        correccion: h?.correccion ? { nombre: h.correccion.nombre, queCorregir: h.correccion.que_corregir } : null,
        sinCorreccion: h && !h.correccion ? h.sin_correccion || null : null };
    });
    const peor = variables.reduce((a, b) => (GRAVEDAD[b.estado] > GRAVEDAD[a.estado]
      || (GRAVEDAD[b.estado] === GRAVEDAD[a.estado] && Math.abs(b.z ?? 0) > Math.abs(a.z ?? 0)) ? b : a), variables[0] || null);
    out[zona] = { zona, nombre: def.nombre, estado: peor ? peor.estado : 'no_comparable', zMax: peor ? peor.z : null,
      variables: variables.sort((a, b) => GRAVEDAD[b.estado] - GRAVEDAD[a.estado] || Math.abs(b.z ?? 0) - Math.abs(a.z ?? 0)) };
  }
  return out;
}

/** Zona que conviene mostrar primero: la de peor estado (y mayor |z|), sin contar el ritmo. */
export function zonaPrioritaria(zonas) {
  if (!zonas) return null;
  return ['pie', 'rodilla', 'muslo'].map(z => zonas[z])
    .sort((a, b) => GRAVEDAD[b.estado] - GRAVEDAD[a.estado] || Math.abs(b.zMax ?? 0) - Math.abs(a.zMax ?? 0))[0].zona;
}

const cercano = (frames, t) => frames.reduce((a, b) => (Math.abs(b.time - t) < Math.abs(a.time - t) ? b : a));

/**
 * Cuadros de un paso típico, del contacto al contacto siguiente, para superponerlos en una sola imagen.
 * Usa el paso cuyo pie al contacto está más cerca de la media del atleta. `factor` = cámara lenta (tiempo del archivo
 * = tiempo real × factor). Devuelve null sin pasos consecutivos o sin trayectoria en ese tramo.
 */
export function cuadrosDelPaso(analysis, track, factor = 1, n = 7) {
  const pasos = analysis?.cinematica_eventos?.pasos;
  const frames = (track?.frames || []).filter(f => Array.isArray(f.landmarks));
  if (!Array.isArray(pasos) || pasos.length < 2 || !frames.length) return null;
  const f = num(factor) && factor > 0 ? factor : 1;
  const comp = analysis?.comparacion_referencia || analysis?.cinematica_eventos?.comparacion || {};
  // Solo pasos con un contacto siguiente en el mismo tramo continuo.
  const candidatos = pasos.map((p, i) => ({ p, i })).filter(({ p, i }) => pasos[i + 1] && pasos[i + 1].tramo === p.tramo);
  if (!candidatos.length) return null;
  const variable = candidatos.some(c => num(c.p.distancia_relativa_contacto) != null) ? 'distancia_relativa_contacto' : 'rodilla_contacto';
  const elegido = pasoTipico(candidatos.map(c => c.p), variable, num(comp[variable]?.valor));
  const { p, i } = candidatos[elegido ? elegido.i : 0];
  const t0 = p.t_contacto * f, t1 = pasos[i + 1].t_contacto * f, td = p.t_despegue * f;
  const enTramo = frames.filter(fr => fr.time >= t0 - 0.02 && fr.time <= t1 + 0.02);
  if (enTramo.length < 3) return null;
  const tiempos = Array.from({ length: n }, (_, k) => t0 + (t1 - t0) * k / (n - 1));
  const usados = new Set();
  const cuadros = [];
  for (const t of tiempos) {
    const fr = cercano(enTramo, t);
    if (usados.has(fr)) continue;
    usados.add(fr);
    cuadros.push({ time: fr.time, landmarks: fr.landmarks, rol: null });
  }
  // El contacto y el despegue se marcan en el cuadro más cercano a su instante medido.
  const marcar = (t, rol) => {
    const fr = cercano(enTramo, t);
    let c = cuadros.find(x => x.time === fr.time);
    if (!c) { c = { time: fr.time, landmarks: fr.landmarks, rol: null }; cuadros.push(c); }
    c.rol = rol;
  };
  marcar(t0, 'contacto');
  if (td > t0 && td < t1) marcar(td, 'despegue');
  cuadros.sort((a, b) => a.time - b.time);
  const medida = (variable, valor) => {
    const c = comp[variable] || {};
    return { variable, etiqueta: c.etiqueta || variable, unidad: c.unidad || '', valor: num(valor),
      referencia: c.referencia ? { media: num(c.referencia.media), de: num(c.referencia.de) } : null, estado: estadoVisual(c) };
  };
  return {
    paso: i + 1, desde: t0, hasta: t1, cuadros,
    contacto: num(p.distancia_relativa_contacto) != null
      ? medida('distancia_relativa_contacto', p.distancia_relativa_contacto) : medida('rodilla_contacto', p.rodilla_contacto),
    despegue: medida('rodilla_despegue', p.rodilla_despegue)
  };
}

// Puntos de MediaPipe: cadera 23/24, punta del pie 31/32, tobillo 27/28.
const visible = p => Array.isArray(p) && p.length >= 4 && p[2] >= 0.4 && p[3] >= 0.4;
const medio = (a, b) => (visible(a) && visible(b) ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : null);
const pie = (lm, punta, tobillo) => (visible(lm[punta]) ? [lm[punta][0], lm[punta][1]] : visible(lm[tobillo]) ? [lm[tobillo][0], lm[tobillo][1]] : null);

/**
 * Estela del pie y la cadera: las posiciones de los últimos `ventana` segundos antes de `tiempo`, con su antigüedad
 * (0 = ahora, 1 = el borde de la ventana). Coordenadas normalizadas (0-1) del cuadro.
 */
export function estela(track, tiempo, ventana = 0.6) {
  const frames = (track?.frames || []).filter(f => Array.isArray(f.landmarks) && f.time <= tiempo && f.time >= tiempo - ventana);
  const punto = (fr, xy) => (xy ? { x: xy[0], y: xy[1], edad: Math.max(0, Math.min(1, (tiempo - fr.time) / ventana)) } : null);
  return {
    cadera: frames.map(fr => punto(fr, medio(fr.landmarks[23], fr.landmarks[24]))).filter(Boolean),
    pieA: frames.map(fr => punto(fr, pie(fr.landmarks, 31, 27))).filter(Boolean),
    pieB: frames.map(fr => punto(fr, pie(fr.landmarks, 32, 28))).filter(Boolean)
  };
}

// Lenguaje para el alumno (ADR-034): qué significa cada diferencia, sin DE ni grados. El sentido sale del signo de z.
const FRASES = {
  distancia_relativa_contacto: ['Apoyas el pie muy por delante de la cadera: eso frena cada paso.', 'Apoyas el pie más cerca de la cadera que los velocistas.'],
  distancia_relativa_despegue: ['Al despegar, tu pie se va muy atrás.', 'Despegas el pie antes de terminar de empujar.'],
  rodilla_contacto: ['Llegas al suelo con la rodilla muy estirada.', 'Llegas al suelo con la rodilla muy doblada.'],
  rodilla_despegue: ['Despegas con la rodilla muy estirada.', 'Despegas con la rodilla doblada: el empuje termina antes.'],
  rodilla_min_balanceo: ['Al recoger la pierna, el talón sube poco.', 'Al recoger la pierna, doblas la rodilla más que los velocistas.'],
  muslo_contacto: ['Al apoyar, tu muslo va muy adelantado.', 'Al apoyar, tu muslo va poco adelantado.'],
  muslo_despegue: ['Al despegar, tu muslo queda poco atrás.', 'Al despegar, tu muslo queda muy atrás.'],
  muslo_max_elevacion: ['Subes la rodilla más que los velocistas.', 'Subes poco la rodilla al correr.'],
  muslo_contralateral_contacto: ['Cuando apoyas, la otra pierna va muy adelantada.', 'Cuando apoyas, la otra pierna va atrasada.'],
  tiempo_apoyo_s: ['Tu pie se queda mucho tiempo en el suelo.', 'Tu pie toca el suelo muy poco tiempo.'],
  frecuencia_paso_hz: ['Das más pasos por segundo que los velocistas.', 'Das menos pasos por segundo que los velocistas.']
};

/** Frase simple de una variable según el sentido de su diferencia; null si está dentro o no se midió. */
export function fraseSimple(v) {
  if (!v || !['falla', 'dudosa'].includes(v.estado) || typeof v.z !== 'number' || !FRASES[v.variable]) return null;
  return FRASES[v.variable][v.z > 0 ? 0 : 1];
}

export const ESTADO_SIMPLE = { falla: 'A trabajar', dudosa: 'A observar', ok: 'Bien', no_comparable: 'Sin medir' };
