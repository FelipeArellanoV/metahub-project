// Carga percibida de la sesión (ADR-030): RPE de la sesión en la escala CR-10 modificada por Foster et al. (2001),
// registrada unos 30 minutos después, y molestia física declarada. No entra al IPT: es contexto para leer la técnica
// y aviso de seguridad para el entrenador.

const BASE = import.meta.env?.VITE_API_BASE || '';

/** Escala CR-10 de esfuerzo de la sesión (Foster et al., 2001). */
export const ESCALA_RPE = [
  { valor: 0, texto: 'Reposo' }, { valor: 1, texto: 'Muy, muy fácil' }, { valor: 2, texto: 'Fácil' },
  { valor: 3, texto: 'Moderado' }, { valor: 4, texto: 'Algo duro' }, { valor: 5, texto: 'Duro' },
  { valor: 6, texto: 'Entre duro y muy duro' }, { valor: 7, texto: 'Muy duro' }, { valor: 8, texto: 'Entre muy duro y máximo' },
  { valor: 9, texto: 'Entre muy duro y máximo' }, { valor: 10, texto: 'Máximo' }
];

export const ZONAS_MOLESTIA = [
  { valor: 'ninguna', texto: 'Sin molestias' }, { valor: 'isquiotibiales', texto: 'Parte posterior del muslo' },
  { valor: 'cuadriceps', texto: 'Parte anterior del muslo' }, { valor: 'gemelos', texto: 'Pantorrilla' },
  { valor: 'tobillo', texto: 'Tobillo o pie' }, { valor: 'rodilla', texto: 'Rodilla' }, { valor: 'cadera', texto: 'Cadera o ingle' },
  { valor: 'espalda', texto: 'Espalda' }, { valor: 'otra', texto: 'Otra zona' }
];

/** Desde "Muy duro" (7) en la escala, la técnica medida puede reflejar fatiga. Criterio de diseño anclado a la escala. */
export const RPE_ALTO = 7;

export const textoRpe = n => ESCALA_RPE.find(e => e.valor === n)?.texto || '';
export const textoZona = z => ZONAS_MOLESTIA.find(e => e.valor === z)?.texto || z;

/**
 * Lectura de la carga para mostrar junto al análisis. Una molestia es un aviso de seguridad; un esfuerzo alto,
 * contexto para interpretar la técnica.
 */
export function lecturaCarga(carga) {
  if (!carga || typeof carga.rpe !== 'number') return [];
  const avisos = [];
  if (carga.molestia && carga.molestia !== 'ninguna') {
    avisos.push({ tono: 'bad', texto: `Molestia declarada: ${textoZona(carga.molestia).toLowerCase()}. Revisar antes de la próxima sesión de velocidad.` });
  }
  if (carga.rpe >= RPE_ALTO) {
    avisos.push({ tono: 'warn', texto: `Sesión con esfuerzo alto (${carga.rpe}/10): parte de la técnica medida puede reflejar fatiga.` });
  }
  return avisos;
}

/** Guarda la carga de una sesión (entrenador responsable o el propio atleta). */
export async function guardarCarga(sessionId, { rpe, molestia, nota }) {
  let token = '';
  try { token = localStorage.getItem('metahub_token') || ''; } catch { /* sin almacenamiento */ }
  const r = await fetch(BASE + '/api/sessions/' + encodeURIComponent(sessionId) + '/carga', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ rpe, molestia, nota })
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'No se pudo guardar la carga de la sesión.');
  return data.carga;
}
