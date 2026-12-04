// Subida de video con progreso real (XMLHttpRequest informa los bytes enviados; fetch no).

import { servidor, tokenVigente, borrarSesionLocal } from './conexion.js';

function expireSession() {
  try { borrarSesionLocal(); } catch { /* almacenamiento no disponible */ }
  location.hash = '#/login';
}

/**
 * Sube un archivo al endpoint de captura.
 * @param {object} p
 * @param {string} p.query      parámetros (requestId, filename, athleteId)
 * @param {File}   p.file
 * @param {(sent:number,total:number)=>void} [p.onProgress]
 * @param {AbortSignal} [p.signal]
 * @returns {Promise<object>} respuesta JSON de la API
 */
export async function uploadVideo({ query, file, onProgress, signal }) {
  // Acceso renovado antes de empezar: una subida larga no debe fallar por una sesión a punto de vencer (ADR-040).
  const acceso = (await tokenVigente()) || '';
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', servidor() + '/api/capture/videos?' + query);
    xhr.setRequestHeader('Authorization', 'Bearer ' + acceso);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.responseType = 'json';
    xhr.upload.onprogress = event => {
      if (onProgress) onProgress(event.loaded, event.lengthComputable ? event.total : file.size);
    };
    xhr.onload = () => {
      const data = xhr.response || {};
      if (xhr.status === 401) { expireSession(); return reject(new Error('Tu sesión expiró. Inicia sesión de nuevo.')); }
      if (xhr.status === 429) return reject(new Error(data.error || 'Demasiadas subidas seguidas. Espera un momento.'));
      if (xhr.status < 200 || xhr.status >= 300) return reject(new Error(data.error || 'No se pudo subir el video.'));
      resolve(data);
    };
    xhr.onerror = () => reject(new Error('Se perdió la conexión durante la subida. Puedes reintentar: no se duplicará el video.'));
    xhr.ontimeout = () => reject(new Error('La subida tardó demasiado. Revisa tu conexión y reintenta.'));
    xhr.onabort = () => { const e = new Error('Subida cancelada.'); e.name = 'AbortError'; reject(e); };
    if (signal) {
      if (signal.aborted) return xhr.abort();
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }
    xhr.send(file);
  });
}

/** Llamadas JSON a la API de videos (historial, reintento, estado). */
export async function videoRequest(path, options = {}) {
  // Antes usaba BASE y token(), que ya no existían desde el cambio de conexión de la app Android: la lista de videos
  // y «Reintentar análisis» fallaban siempre con «BASE is not defined».
  const acceso = (await tokenVigente()) || '';
  const response = await fetch(servidor() + path, {
    ...options,
    headers: { Authorization: 'Bearer ' + acceso, ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) { expireSession(); throw new Error('Tu sesión expiró.'); }
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la solicitud.');
  return data;
}
