// Plan de entrenamiento con calendario (ADR-035): cliente de la API y funciones puras de calendario.
// Las fechas son de calendario ('AAAA-MM-DD') y se calculan en UTC para que la zona horaria no corra los días.
import { CATALOGO_EJERCICIOS, dosisPara, ejerciciosParaHallazgos } from './catalogoEjercicios.js';

const BASE = import.meta.env?.VITE_API_BASE || '';

async function request(path, method = 'GET', body) {
  const token = localStorage.getItem('metahub_token');
  const response = await fetch(BASE + '/api/plan' + path, {
    method, cache: 'no-store',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'No se pudo conectar con el plan de entrenamiento.');
    error.status = response.status;
    if (response.status === 401) {
      localStorage.removeItem('metahub_token');
      localStorage.removeItem('metahub_user');
      window.location.assign('/#/login');
    }
    throw error;
  }
  return result;
}

export const planApi = {
  listar: athleteId => request(athleteId ? '?athleteId=' + encodeURIComponent(athleteId) : ''),
  crear: body => request('', 'POST', body),
  marcar: (id, done, version) => request('/actividades/' + encodeURIComponent(id), 'PUT', { done, version }),
  cancelar: id => request('/' + encodeURIComponent(id) + '/cancelar', 'POST')
};

const dia = s => new Date(s + 'T00:00:00Z');
const iso = d => d.toISOString().slice(0, 10);
export const sumarDias = (s, n) => iso(new Date(dia(s).getTime() + n * 86400000));
/** Día de la semana ISO: 1 = lunes … 7 = domingo. */
export const diaSemana = s => ((dia(s).getUTCDay() + 6) % 7) + 1;
/** Lunes de la semana de `s`. */
export const lunesDe = s => sumarDias(s, 1 - diaSemana(s));
/** Fecha local de hoy como 'AAAA-MM-DD'. */
export function hoyLocal(ahora = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return ahora.getFullYear() + '-' + p(ahora.getMonth() + 1) + '-' + p(ahora.getDate());
}

export const DIAS = [
  { n: 1, corto: 'L', nombre: 'Lunes' }, { n: 2, corto: 'M', nombre: 'Martes' }, { n: 3, corto: 'M', nombre: 'Miércoles' },
  { n: 4, corto: 'J', nombre: 'Jueves' }, { n: 5, corto: 'V', nombre: 'Viernes' }, { n: 6, corto: 'S', nombre: 'Sábado' },
  { n: 7, corto: 'D', nombre: 'Domingo' }
];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const nombreMes = s => MESES[dia(s).getUTCMonth()] + ' ' + dia(s).getUTCFullYear();
export const fechaLarga = s => DIAS[diaSemana(s) - 1].nombre + ' ' + dia(s).getUTCDate() + ' de ' + MESES[dia(s).getUTCMonth()];
export const fechaCorta = s => dia(s).getUTCDate() + ' ' + MESES[dia(s).getUTCMonth()].slice(0, 3);

/** Actividades de los planes vigentes (no cancelados) agrupadas por fecha. */
export function porFecha(planes) {
  const mapa = new Map();
  for (const p of planes || []) {
    if (p.cancelled) continue;
    for (const i of p.items || []) {
      if (!mapa.has(i.fecha)) mapa.set(i.fecha, []);
      mapa.get(i.fecha).push({ ...i, planTitle: p.title });
    }
  }
  return mapa;
}

/** Estado de un día para pintarlo: sin actividades, hecho, parcial, pendiente (hoy o futuro) o no cumplido (pasado). */
export function estadoDia(actividades, fecha, hoy) {
  if (!actividades || !actividades.length) return 'libre';
  const hechas = actividades.filter(a => a.done).length;
  if (hechas === actividades.length) return 'hecho';
  if (fecha > hoy) return 'futuro';
  if (hechas > 0) return 'parcial';
  return fecha === hoy ? 'pendiente' : 'no_cumplido';
}

/** Los 7 días (lunes a domingo) de la semana de `fecha`. */
export const semanaDe = fecha => Array.from({ length: 7 }, (_, k) => sumarDias(lunesDe(fecha), k));

/** Cuadrícula del mes de `fecha`: semanas de lunes a domingo; los días de otro mes vienen con `fuera: true`. */
export function mesDe(fecha) {
  const primero = fecha.slice(0, 8) + '01';
  const mes = primero.slice(0, 7);
  const semanas = [];
  let d = lunesDe(primero);
  do {
    semanas.push(Array.from({ length: 7 }, (_, k) => { const f = sumarDias(d, k); return { fecha: f, fuera: f.slice(0, 7) !== mes }; }));
    d = sumarDias(d, 7);
  } while (d.slice(0, 7) === mes);
  return semanas;
}

export const mesSiguiente = (fecha, n) => {
  const d = dia(fecha.slice(0, 8) + '01');
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d);
};

/** Plan activo o por empezar más reciente (el primero de la lista que no esté cancelado ni terminado). */
export const planVigente = planes => (planes || []).find(p => p.estado === 'activo' || p.estado === 'por_empezar') || null;

/**
 * Plan sugerido desde el último análisis: los ejercicios que corrigen sus hallazgos (máximo `max`, del más urgente al
 * menos), con la dosis del catálogo para la banda de edad. Los días por defecto los fija el entrenador; se proponen
 * lunes y jueves solo como punto de partida editable. Sin hallazgos con corrección, devuelve [] (no se inventa un plan).
 */
export function planSugerido(hallazgos, banda, { max = 3, dias = [1, 4], catalogo = CATALOGO_EJERCICIOS } = {}) {
  return ejerciciosParaHallazgos(hallazgos, catalogo).slice(0, max).map(d => ({
    drillId: d.id, title: d.name, dose: dosisPara(d, banda),
    details: [d.cues && 'Consigna: ' + d.cues, d.commonErrors && 'Evitar: ' + d.commonErrors].filter(Boolean).join(' ').slice(0, 600),
    days: [...dias], respondeA: d.respondeA.map(h => h.titulo).filter(Boolean)
  }));
}

/** Cantidad de actividades que generará la plantilla (para avisar antes de enviar). */
export function contarActividades(ejercicios, semanas, controles) {
  const porSemana = (ejercicios || []).reduce((n, e) => n + new Set(e.days || []).size, 0);
  const videos = controles === 'ninguno' ? 0 : controles === 'mitad_y_final' && semanas >= 2 ? 2 : 1;
  return porSemana * semanas + videos;
}
