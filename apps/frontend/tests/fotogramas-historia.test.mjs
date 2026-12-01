// Fotogramas clave e historia técnica (ADR-031).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anguloInterior, piernaDeApoyo, pasoTipico, instanteRecobro, fotogramasDeAnalisis, etiquetaEvento } from '../src/services/fotogramasClave.js';
import { historiaTecnica, estadoVariable } from '../src/services/historiaTecnica.js';

test('el ángulo interior se mide en píxeles y vale 180° con la pierna recta', () => {
  assert.equal(Math.round(anguloInterior([0, 0], [0, 10], [0, 20])), 180);
  assert.equal(Math.round(anguloInterior([0, 0], [0, 10], [10, 10])), 90);
});

const punto = (x, y) => [x, y, 0.9, 0.9];
function cuerpo({ yPieA = 0.9, yPieB = 0.8, rodillaB = [0.55, 0.6] } = {}) {
  const p = Array.from({ length: 33 }, () => [0, 0, 0, 0]);
  p[23] = punto(0.5, 0.5); p[25] = punto(0.5, 0.7); p[27] = punto(0.5, yPieA); p[29] = punto(0.49, yPieA); p[31] = punto(0.52, yPieA);
  p[24] = punto(0.5, 0.5); p[26] = punto(...rodillaB); p[28] = punto(0.45, yPieB); p[30] = punto(0.44, yPieB); p[32] = punto(0.47, yPieB);
  return p;
}

test('la pierna de apoyo es la del pie más bajo, y el paso típico es el más cercano a la media', () => {
  assert.equal(piernaDeApoyo(cuerpo({ yPieA: 0.9, yPieB: 0.7 })), 'a');
  assert.equal(piernaDeApoyo(cuerpo({ yPieA: 0.7, yPieB: 0.95 })), 'b');
  const pasos = [{ rodilla_contacto: 140 }, { rodilla_contacto: 151 }, { rodilla_contacto: 165 }, {}];
  assert.equal(pasoTipico(pasos, 'rodilla_contacto', 152).i, 1);
  assert.equal(pasoTipico(pasos, 'inexistente', 1), null);
});

test('el recobro es el cuadro con la rodilla más cerrada dentro del vuelo', () => {
  const frames = [
    { time: 1.0, landmarks: cuerpo({ rodillaB: [0.6, 0.62] }) },
    { time: 1.1, landmarks: cuerpo({ rodillaB: [0.62, 0.55] }) },
    { time: 1.2, landmarks: cuerpo({ rodillaB: [0.6, 0.62] }) },
    { time: 2.0, landmarks: cuerpo({ rodillaB: [0.64, 0.5] }) }   // fuera de la ventana
  ];
  const r = instanteRecobro({ width: 1920, height: 1080, frames }, 0.95, 1.25);
  assert.equal(r.tiempo, 1.1);
  assert.equal(r.pierna, 'b');
});

test('los fotogramas usan el tiempo del archivo (tiempo real × factor) y la medida del propio análisis', () => {
  const analysis = {
    comparacion_referencia: {
      rodilla_contacto: { etiqueta: 'Rodilla al contacto', unidad: '°', valor: 150, referencia: { media: 152.3, de: 5.6 }, estado: 'dentro_de_referencia' },
      rodilla_despegue: { etiqueta: 'Rodilla al despegue', unidad: '°', valor: 170, referencia: { media: 155.4, de: 4.8 }, estado: 'alteracion' }
    },
    cinematica_eventos: { pasos: [
      { t_contacto: 0.25, t_despegue: 0.35, rodilla_contacto: 149, rodilla_despegue: 171 },
      { t_contacto: 0.50, t_despegue: 0.60, rodilla_contacto: 160, rodilla_despegue: 168 }
    ] }
  };
  const f = fotogramasDeAnalisis(analysis, null, 4);
  assert.deepEqual(f.map(x => x.fase), ['Contacto', 'Despegue']);          // sin trayectoria no se busca el recobro
  assert.equal(f[0].tiempo, 1.0); assert.equal(f[0].valorPaso, 149); assert.equal(f[0].paso, 1);
  assert.equal(f[1].tiempo, 1.4); assert.equal(f[1].estado.texto, 'Falla');
  assert.deepEqual(fotogramasDeAnalisis({}, null), []);
});

const comp = (estado, z) => ({ estado, z });
const ses = (id, fecha, estadoRec, zRec, hallazgo = true) => ({
  id, sessionDate: fecha,
  analysis: { version: '3.0-perfil',
    comparacion_referencia: { rodilla_min_balanceo: comp(estadoRec, zRec) },
    recomendaciones: { disponible: true, hallazgos: hallazgo ? [{ id: 'rodilla_min_balanceo', titulo: 'Rodilla mínima en el recobro fuera del rango de referencia', z: zRec,
      correccion: { objetivo: 'knee_flexion', nombre: 'Recobro con talón alto' } }] : [] } }
});

test('la historia técnica sigue cada falla: detectada, ejercicios asignados y situación actual', () => {
  const tasks = [{ title: 'Talón al Glúteo Dinámico', done: true }, { title: 'Skipping A sobre Vallas Bajas (40cm)', done: false },
    { title: 'Bote de Tobillo Continuo (Pogo Jumps)', done: true }];
  const corregida = historiaTecnica([ses(1, '2026-10-01', 'alteracion', 5.1), ses(2, '2026-11-01', 'dentro_de_referencia', 0.3, false)], tasks);
  assert.equal(corregida.length, 1);
  const h = corregida[0];
  assert.equal(h.etiqueta, 'Rodilla mínima en el recobro');
  assert.equal(h.detectada, '2026-10-01');
  assert.equal(h.situacion, 'corregida');
  assert.deepEqual(h.puntos.map(p => p.clase), ['falla', 'ok']);
  assert.deepEqual(h.ejercicios, { total: 2, completados: 1 });            // solo los ejercicios de ese objetivo
  // Sigue confirmada con un |z| algo menor: persiste (la baja puede ser ruido).
  assert.equal(historiaTecnica([ses(1, '2026-10-01', 'alteracion', 5.1), ses(2, '2026-11-01', 'alteracion', 4.0)])[0].situacion, 'persiste');
  // Detectada solo en la última sesión evaluada: es nueva, no «persiste».
  assert.equal(historiaTecnica([ses(1, '2026-10-01', 'no_comparable', null), ses(2, '2026-11-01', 'alteracion', 3.9)])[0].situacion, 'nueva');
  // Ya no se confirma por los pasos: mejorando.
  assert.equal(historiaTecnica([ses(1, '2026-10-01', 'alteracion', 5.1), ses(2, '2026-11-01', 'dentro_de_la_variabilidad_entre_pasos', 2.4, false)])[0].situacion, 'mejora');
  // La última sesión no la pudo evaluar: no se da por corregida.
  assert.equal(historiaTecnica([ses(1, '2026-10-01', 'alteracion', 5.1), ses(2, '2026-11-01', 'no_comparable', null, false)])[0].situacion, 'sin_evaluar');
  // Diferencia sin corrección asociada: no se presenta como falla que persiste.
  const sinCorr = s => { s.analysis.recomendaciones.hallazgos[0].correccion = null; return s; };
  assert.equal(historiaTecnica([sinCorr(ses(1, '2026-10-01', 'alteracion', 2.9)), sinCorr(ses(2, '2026-11-01', 'alteracion', 2.9))])[0].situacion, 'sin_correccion');
  assert.deepEqual(historiaTecnica([]), []);
  assert.equal(estadoVariable({}, 'x').clase, 'sin_dato');
});

test('comparación por evento: cada video dice su paso, su medida, la referencia y el estado, o por qué falta', () => {
  const info = { paso: 4, etiqueta: 'Rodilla al contacto', valorPaso: 163.04, unidad: '°', referencia: { media: 152.3, de: 5.6 },
    estado: { tono: 'bad', texto: 'Falla' } };
  assert.equal(etiquetaEvento('Contacto', info), 'Contacto · paso 4 · Rodilla al contacto: 163°' + ' · ref. 152,3 ± 5,6° · Falla');
  assert.match(etiquetaEvento('Recobro', null), /no lo midió/);
});
