// Plan del equipo (ADR-030): agrupa las fallas del último análisis de cada atleta por objetivo de corrección
// (ADR-027), para que un profesor trabaje con el grupo. Solo usa lo que el servicio de visión reconoció como falla.
import { CATALOGO_EJERCICIOS, bandaDeEdad, dosisPara } from './catalogoEjercicios.js';

const NIVEL = { iniciacion: 0, intermedio: 1, avanzado: 2 };

/**
 * @param {Array} atletas filas de GET /api/roster/equipo/fallas
 * @returns {{objetivos:Array, sinAnalisis:Array, noEvaluables:Array, sinFallas:Array, conMolestia:Array}}
 *   objetivos ordenados por número de atletas y luego por el mayor |z|; cada uno con sus atletas y ejercicios.
 */
export function planDelEquipo(atletas, catalogo = CATALOGO_EJERCICIOS) {
  const grupos = new Map();
  const sinAnalisis = [], noEvaluables = [], sinFallas = [], conMolestia = [];
  for (const a of atletas || []) {
    const molestia = a.carga && a.carga.molestia && a.carga.molestia !== 'ninguna' ? a.carga.molestia : null;
    if (molestia) conMolestia.push({ id: a.id, name: a.name, molestia });
    if (!a.sesion) { sinAnalisis.push(a); continue; }
    if (!a.disponible) { noEvaluables.push(a); continue; }
    const corregibles = (a.hallazgos || []).filter(h => h.correccion && h.correccion.objetivo);
    if (!corregibles.length) { sinFallas.push(a); continue; }
    // Un atleta cuenta una vez por objetivo, con su falla más alejada de ese objetivo.
    const porObjetivo = new Map();
    for (const h of corregibles) {
      const prev = porObjetivo.get(h.correccion.objetivo);
      if (!prev || Math.abs(h.z || 0) > Math.abs(prev.z || 0)) porObjetivo.set(h.correccion.objetivo, h);
    }
    for (const [obj, h] of porObjetivo) {
      const g = grupos.get(obj) || { objetivo: obj, nombre: h.correccion.nombre || obj, queCorregir: h.correccion.que_corregir || '', atletas: [] };
      g.atletas.push({ id: a.id, name: a.name, age: a.age, banda: bandaDeEdad(a.age), z: h.z, severidad: h.severidad, molestia });
      grupos.set(obj, g);
    }
  }
  const objetivos = [...grupos.values()].map(g => {
    const zMax = Math.max(0, ...g.atletas.map(x => Math.abs(Number(x.z) || 0)));
    const bandas = [...new Set(g.atletas.map(x => x.banda))].sort((x, y) => String(x).localeCompare(String(y), 'es', { numeric: true }));
    const ejercicios = catalogo.filter(d => (d.objetivos || []).includes(g.objetivo))
      .sort((x, y) => (NIVEL[x.difficulty] ?? 9) - (NIVEL[y.difficulty] ?? 9))
      .map(d => ({ ...d, dosisPorBanda: bandas.map(b => ({ banda: b, dosis: dosisPara(d, b) })) }));
    return { ...g, atletas: g.atletas.sort((x, y) => Math.abs(y.z || 0) - Math.abs(x.z || 0)), zMax, ejercicios };
  }).sort((x, y) => y.atletas.length - x.atletas.length || y.zMax - x.zMax);
  return { objetivos, sinAnalisis, noEvaluables, sinFallas, conMolestia };
}
