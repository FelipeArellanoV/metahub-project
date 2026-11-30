// Visualizaciones técnicas por sesión (ADR-034): solo con datos del análisis y de la trayectoria de pose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zonasCuerpo, zonaPrioritaria, cuadrosDelPaso, estela, estadoVisual, fraseSimple, ESTADO_SIMPLE } from '../src/services/visualizaciones.js';

const comp = (estado, z, valor = 1) => ({ etiqueta: 'x', unidad: '°', valor, z, estado, referencia: { media: 0, de: 1 } });
const analisis = {
  comparacion_referencia: {
    distancia_relativa_contacto: { ...comp('alteracion', 3.9, 63.9), etiqueta: 'Pie por delante de la cadera al contacto', unidad: '%' },
    rodilla_despegue: comp('dentro_de_la_variabilidad_entre_pasos', -2.7),
    rodilla_contacto: comp('dentro_de_referencia', 1.8),
    muslo_contacto: comp('dentro_de_referencia', 0.1),
    tiempo_apoyo_s: comp('alteracion', 2.3, 0.12)
  },
  recomendaciones: { hallazgos: [{ id: 'distancia_relativa_contacto', correccion: { nombre: 'Apoyo bajo la cadera', que_corregir: 'Pisa debajo.' } }] },
  cinematica_eventos: { pasos: [
    { tramo: 0, t_contacto: 0.0, t_despegue: 0.12, distancia_relativa_contacto: 70, rodilla_despegue: 140 },
    { tramo: 0, t_contacto: 0.21, t_despegue: 0.33, distancia_relativa_contacto: 64, rodilla_despegue: 143 },
    { tramo: 0, t_contacto: 0.42, t_despegue: 0.54, distancia_relativa_contacto: 58, rodilla_despegue: 145 }
  ] }
};

test('el estado visual distingue falla, fuera de 2 DE sin confirmar, dentro y no comparable', () => {
  assert.equal(estadoVisual(comp('alteracion', 3)), 'falla');
  assert.equal(estadoVisual(comp('dentro_de_la_variabilidad_entre_pasos', -2.7)), 'dudosa');
  assert.equal(estadoVisual(comp('dentro_de_referencia', 1.2)), 'ok');
  assert.equal(estadoVisual({ estado: 'no_comparable' }), 'no_comparable');
  assert.equal(estadoVisual(null), 'no_comparable');
});

test('las zonas toman su peor variable y la corrección del hallazgo', () => {
  const z = zonasCuerpo(analisis);
  assert.equal(z.pie.estado, 'falla');
  assert.equal(z.pie.variables[0].correccion.nombre, 'Apoyo bajo la cadera');
  assert.equal(z.rodilla.estado, 'dudosa');
  assert.equal(z.rodilla.variables[0].variable, 'rodilla_despegue');     // la peor primero
  assert.equal(z.muslo.estado, 'ok');
  assert.equal(z.ritmo.estado, 'falla');
  assert.equal(zonaPrioritaria(z), 'pie');
  assert.equal(zonasCuerpo({}), null);
});

const lm = x => Array.from({ length: 33 }, (_, i) => [x + i * 0.001, 0.5, 0.9, 0.9]);
const track = { width: 1920, height: 1080, frames: Array.from({ length: 60 }, (_, k) => ({ time: k / 60, landmarks: lm(k / 100) })) };

test('la secuencia toma el paso típico, del contacto al siguiente, y marca contacto y despegue', () => {
  const s = cuadrosDelPaso(analisis, track, 1, 7);
  assert.equal(s.paso, 2);                                    // 64 % es el más cercano a la media (63,9 %)
  assert.ok(Math.abs(s.desde - 0.21) < 1e-9 && Math.abs(s.hasta - 0.42) < 1e-9);
  assert.ok(s.cuadros.length >= 5 && s.cuadros.length <= 8);
  assert.ok(s.cuadros.every((c, i) => i === 0 || c.time > s.cuadros[i - 1].time));
  assert.equal(s.cuadros.find(c => c.rol === 'contacto').time, Math.round(0.21 * 60) / 60);
  assert.ok(s.cuadros.some(c => c.rol === 'despegue'));
  assert.equal(s.contacto.valor, 64);
  assert.equal(s.contacto.estado, 'falla');
  // Cámara lenta ×2: los tiempos del archivo se duplican.
  assert.ok(Math.abs(cuadrosDelPaso(analisis, { ...track, frames: track.frames.map(f => ({ ...f, time: f.time * 2 })) }, 2).desde - 0.42) < 1e-9);
  // Sin pasos consecutivos o sin trayectoria no hay secuencia.
  assert.equal(cuadrosDelPaso({ cinematica_eventos: { pasos: [analisis.cinematica_eventos.pasos[0]] } }, track), null);
  assert.equal(cuadrosDelPaso(analisis, { frames: [] }), null);
});

test('la estela junta pie y cadera de la ventana, con su antigüedad', () => {
  const e = estela(track, 0.5, 0.2);
  assert.ok(e.cadera.length >= 10 && e.pieA.length === e.cadera.length && e.pieB.length === e.cadera.length);
  assert.ok(e.cadera.every(p => p.edad >= 0 && p.edad <= 1));
  assert.equal(e.cadera.at(-1).edad, 0);
  assert.deepEqual(estela(null, 1), { cadera: [], pieA: [], pieB: [] });
});

test('para el alumno: una frase simple según el sentido, solo si hay algo que trabajar u observar', () => {
  assert.match(fraseSimple({ variable: 'distancia_relativa_contacto', estado: 'falla', z: 3.9 }), /muy por delante de la cadera/);
  assert.match(fraseSimple({ variable: 'rodilla_despegue', estado: 'dudosa', z: -2.7 }), /rodilla doblada/);
  assert.equal(fraseSimple({ variable: 'rodilla_contacto', estado: 'ok', z: 1.8 }), null);
  assert.equal(fraseSimple({ variable: 'rodilla_contacto', estado: 'no_comparable', z: null }), null);
  assert.equal(ESTADO_SIMPLE.falla, 'A trabajar');
  assert.ok(!/DE|°/.test(fraseSimple({ variable: 'tiempo_apoyo_s', estado: 'falla', z: 2.3 })));
});
