// Conexión con el servidor (ADR-040). Se instala una vez al iniciar la app y cubre todas las llamadas a /api:
//  1. Dirección del servidor: en la web es el mismo origen; en la app Android es la que viene en el APK o la que
//     el usuario configuró (se puede cambiar en "Servidor").
//  2. Sesión renovable: antes de que el acceso de 15 min venza se pide uno nuevo con el token de renovación, y si
//     una llamada responde 401 se renueva una vez y se reintenta. Si la renovación falla, se cierra la sesión.
// Las pantallas siguen usando fetch('/api/...') como antes.

const CLAVE_SERVIDOR = 'metahub_servidor';
const CLAVE_TOKEN = 'metahub_token';
const CLAVE_RENOVACION = 'metahub_refresh';
const CLAVE_USUARIO = 'metahub_user';
const MARGEN_S = 90;   // renueva si al acceso le quedan menos de 90 s

const fetchOriginal = typeof window !== 'undefined' && window.fetch ? window.fetch.bind(window) : null;

/** ¿Corre dentro de la app Android (Capacitor)? */
export function esAppNativa() {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
}

/** Dirección del servidor sin barra final: '' en la web (mismo origen). */
export function servidor() {
  if (esAppNativa()) {
    const guardado = localStorage.getItem(CLAVE_SERVIDOR);
    return (guardado || import.meta.env?.VITE_SERVIDOR_APP || '').replace(/\/+$/, '');
  }
  return (import.meta.env?.VITE_API_BASE || '').replace(/\/+$/, '');
}

export function guardarServidor(url) {
  const limpio = String(url || '').trim().replace(/\/+$/, '');
  if (limpio) localStorage.setItem(CLAVE_SERVIDOR, limpio); else localStorage.removeItem(CLAVE_SERVIDOR);
  return limpio;
}

/** Valida una dirección escrita por el usuario y comprueba que responde como un servidor de VeloPist. */
export async function probarServidor(url) {
  let u;
  try { u = new URL(String(url).trim()); } catch { throw new Error('Escribe una dirección completa, por ejemplo https://metahub.tucolegio.cl'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('La dirección debe empezar con https:// (o http:// solo en tu red local).');
  const base = u.origin + u.pathname.replace(/\/+$/, '');
  let r;
  try { r = await fetchOriginal(base + '/api/health', { cache: 'no-store' }); }
  catch { throw new Error('No se pudo conectar. Revisa la dirección y que el celular tenga internet o esté en la misma red.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.service !== 'metahub-api-backend') throw new Error('En esa dirección no hay un servidor de VeloPist.');
  return { base, cifrado: u.protocol === 'https:' };
}

/** Guarda la sesión que entrega el inicio de sesión, el registro o la renovación. */
export function guardarSesion({ token, refreshToken, user }) {
  if (token) localStorage.setItem(CLAVE_TOKEN, token);
  if (refreshToken) localStorage.setItem(CLAVE_RENOVACION, refreshToken);
  if (user) localStorage.setItem(CLAVE_USUARIO, JSON.stringify(user));
}

export function borrarSesionLocal() {
  [CLAVE_TOKEN, CLAVE_RENOVACION, CLAVE_USUARIO].forEach(k => localStorage.removeItem(k));
}

/** Cierra la sesión en el servidor (revoca el token de renovación de este dispositivo) y en el dispositivo. */
export async function cerrarSesion() {
  const refreshToken = localStorage.getItem(CLAVE_RENOVACION);
  borrarSesionLocal();
  if (refreshToken) {
    await fetchOriginal(servidor() + '/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }) }).catch(() => {});
  }
}

function venceEn(token) {
  try {
    const p = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof p.exp === 'number' ? p.exp - Date.now() / 1000 : Infinity;
  } catch { return -1; }
}

let renovando = null;
/** Pide un acceso nuevo. Una sola renovación a la vez aunque varias llamadas la necesiten. */
export function renovar() {
  if (renovando) return renovando;
  const refreshToken = localStorage.getItem(CLAVE_RENOVACION);
  if (!refreshToken) return Promise.resolve(false);
  renovando = fetchOriginal(servidor() + '/api/auth/refresh', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken })
  }).then(async r => {
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.token) { guardarSesion(d); return true; }
    if (r.status === 401) borrarSesionLocal();   // vencida o revocada: hay que volver a entrar
    return false;
  }).catch(() => false).finally(() => { renovando = null; });
  return renovando;
}

/** Devuelve un acceso vigente, renovándolo si está por vencer. */
export async function tokenVigente() {
  const t = localStorage.getItem(CLAVE_TOKEN);
  if (!t) return null;
  if (venceEn(t) > MARGEN_S) return t;
  await renovar();
  return localStorage.getItem(CLAVE_TOKEN);
}

function irAlInicioDeSesion() {
  if (typeof window !== 'undefined' && !String(window.location.hash).startsWith('#/login')) window.location.hash = '#/login';
}

const sinRenovar = ruta => /^\/api\/auth\/(login|register|refresh|logout|config|password\/)/.test(ruta);

/** Envuelve window.fetch: dirección del servidor y renovación de la sesión para las rutas /api. */
export function instalarConexion() {
  if (!fetchOriginal || window.__metahubConexion) return;
  window.__metahubConexion = true;
  window.fetch = async (entrada, opciones = {}) => {
    if (typeof entrada !== 'string' || !entrada.startsWith('/api/')) return fetchOriginal(entrada, opciones);
    const url = servidor() + entrada;
    const cabeceras = new Headers(opciones.headers || {});
    const autenticada = cabeceras.has('Authorization') && !sinRenovar(entrada);
    if (autenticada) {
      const t = await tokenVigente();
      if (t) cabeceras.set('Authorization', 'Bearer ' + t);
    }
    let r = await fetchOriginal(url, { ...opciones, headers: cabeceras });
    if (r.status === 401 && autenticada && !(opciones.body instanceof ReadableStream)) {
      if (await renovar()) {
        cabeceras.set('Authorization', 'Bearer ' + localStorage.getItem(CLAVE_TOKEN));
        r = await fetchOriginal(url, { ...opciones, headers: cabeceras });
      }
      if (r.status === 401) { borrarSesionLocal(); irAlInicioDeSesion(); }
    }
    return r;
  };
}

export const _internos = { venceEn, sinRenovar, CLAVE_RENOVACION, CLAVE_TOKEN };
