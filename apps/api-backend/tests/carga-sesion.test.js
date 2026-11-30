// Carga percibida de la sesión y fallas del equipo (ADR-030): validación y lectura, sin base de datos.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validar, ZONAS } = require('../src/services/cargaSesion');
const { hallazgosDe, evaluacionDe } = require('../src/services/fallasEquipo');

test('la carga acepta RPE entero de 0 a 10 y molestia de la lista', () => {
  assert.deepEqual(validar({ rpe: '7', molestia: 'isquiotibiales', nota: '  tirón leve  ' }),
    { rpe: 7, molestia: 'isquiotibiales', nota: 'tirón leve' });
  assert.deepEqual(validar({ rpe: 0 }), { rpe: 0, molestia: 'ninguna', nota: null });
  assert.equal(validar({ rpe: 5, nota: 'x'.repeat(300) }).nota.length, 140);
  assert.ok(ZONAS.includes('ninguna'));
});

test('la carga rechaza RPE ausente, decimal o fuera de rango y zonas desconocidas', () => {
  for (const rpe of [undefined, null, '', 11, -1, 6.5, 'alto']) assert.throws(() => validar({ rpe }), /RPE/);
  assert.throws(() => validar({ rpe: 5, molestia: 'muñeca' }), /molestia/);
});

test('las fallas del equipo salen solo de recomendaciones disponibles y conservan la corrección', () => {
  const a = { recomendaciones: { disponible: true, hallazgos: [
    { id: 'distancia_relativa_contacto', titulo: 'Pie…', z: 4.5, severidad: 'alta', correccion: { objetivo: 'overstriding', que_corregir: 'x', criterio: 'y' } },
    { id: 'frecuencia_paso_hz', titulo: 'Frec…', z: 2.6, severidad: 'media', correccion: null }] } };
  const h = hallazgosDe(a);
  assert.equal(h[0].correccion.objetivo, 'overstriding');
  assert.equal(h[0].correccion.criterio, undefined);                  // solo lo necesario para el plan
  assert.equal(h[1].correccion, null);
  assert.deepEqual(hallazgosDe({ recomendaciones: { disponible: false, hallazgos: [{ id: 'x' }] } }), []);
  assert.deepEqual(hallazgosDe(null), []);
});

test('un análisis en que no se comparó ninguna variable no cuenta como "sin fallas" en el plan del equipo', () => {
  assert.deepEqual(evaluacionDe({ disponible: true, sin_comparacion: true, mensaje: 'No se pudo comparar ninguna variable.' }),
    { disponible: false, motivo: 'No se pudo comparar ninguna variable.' });
  assert.deepEqual(evaluacionDe({ disponible: true, hallazgos: [] }), { disponible: true, motivo: null });
  assert.deepEqual(evaluacionDe({ disponible: false, motivo_no_disponible: 'Baja confianza.' }), { disponible: false, motivo: 'Baja confianza.' });
  assert.equal(evaluacionDe(null).disponible, false);
});
