// Avisos en tiempo real (ADR-040). Una sola conexión por pestaña o app a /api/eventos (Server-Sent Events, leída
// con fetch para poder enviar el token). Cada aviso dice qué cambió ({tipo, athleteId, sessionId}); la pantalla
// vuelve a pedir sus datos por la API, que aplica los permisos. Si la conexión se corta, se reintenta con espera
// creciente; mientras tanto las pantallas siguen actualizándose solas cada 15-20 s, como antes.
import { useEffect, useRef } from 'react';

const oyentes = new Set();
let control = null;
let espera = 2000;
let reintento = null;
let estado = 'desconectado';
const avisosEstado = new Set();

function cambiarEstado(e) {
  if (estado === e) return;
  estado = e;
  avisosEstado.forEach(fn => { try { fn(e); } catch { /* oyente con error */ } });
}

export function estadoConexion() { return estado; }
export function alCambiarEstado(fn) { avisosEstado.add(fn); return () => avisosEstado.delete(fn); }

function repartir(evento) {
  oyentes.forEach(fn => { try { fn(evento); } catch { /* una pantalla con error no corta a las demás */ } });
}

/** Separa el texto recibido en eventos SSE completos; devuelve el resto incompleto. */
export function procesarBloques(texto, alEvento) {
  const partes = texto.split(/\r?\n\r?\n/);
  const resto = partes.pop();
  for (const bloque of partes) {
    let tipo = 'message', datos = '';
    for (const linea of bloque.split(/\r?\n/)) {
      if (linea.startsWith(':')) continue;
      if (linea.startsWith('event:')) tipo = linea.slice(6).trim();
      else if (linea.startsWith('data:')) datos += linea.slice(5).trim();
    }
    if (tipo === 'cambio' && datos) { try { alEvento(JSON.parse(datos)); } catch { /* aviso malformado */ } }
  }
  return resto;
}

async function abrir() {
  if (control || !oyentes.size) return;
  if (!localStorage.getItem('metahub_token')) { cambiarEstado('desconectado'); return; }
  control = new AbortController();
  cambiarEstado('conectando');
  try {
    const r = await fetch('/api/eventos', {
      headers: { Authorization: 'Bearer ' + localStorage.getItem('metahub_token'), Accept: 'text/event-stream' },
      signal: control.signal, cache: 'no-store'
    });
    if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
    cambiarEstado('en_vivo');
    espera = 2000;
    const lector = r.body.getReader();
    const deco = new TextDecoder();
    let pendiente = '';
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      pendiente = procesarBloques(pendiente + deco.decode(value, { stream: true }), repartir);
    }
  } catch (e) {
    if (e?.name === 'AbortError') return;
    espera = Math.min(espera * 2, 30000);
  } finally {
    control = null;
  }
  // El servidor cierra la conexión al vencer el acceso (15 min): se reabre con el renovado.
  if (oyentes.size) {
    cambiarEstado('conectando');
    clearTimeout(reintento);
    reintento = setTimeout(abrir, espera);
  } else cambiarEstado('desconectado');
}

function cerrar() {
  clearTimeout(reintento);
  if (control) control.abort();
  control = null;
  cambiarEstado('desconectado');
}

/** Suscribe una función a los avisos. Devuelve la función para anular la suscripción. */
export function suscribir(fn) {
  oyentes.add(fn);
  abrir();
  return () => { oyentes.delete(fn); if (!oyentes.size) cerrar(); };
}

/**
 * Hook: vuelve a cargar cuando llega un aviso de alguno de los tipos indicados (y del atleta, si se indica).
 * Agrupa avisos seguidos en una sola recarga.
 */
export function useCambios(tipos, alCambio, { athleteId = null, activo = true } = {}) {
  const fn = useRef(alCambio);
  fn.current = alCambio;
  const clave = (Array.isArray(tipos) ? tipos : [tipos]).join(',');
  useEffect(() => {
    if (!activo) return undefined;
    const lista = clave.split(',');
    let t = null;
    const quitar = suscribir(ev => {
      if (!lista.includes(ev.tipo)) return;
      if (athleteId != null && ev.athleteId != null && Number(ev.athleteId) !== Number(athleteId)) return;
      clearTimeout(t);
      t = setTimeout(() => fn.current(ev), 400);
    });
    return () => { clearTimeout(t); quitar(); };
  }, [clave, athleteId, activo]);
}
