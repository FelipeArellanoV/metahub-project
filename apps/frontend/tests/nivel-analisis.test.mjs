// Qué se pudo medir con el video (ADR-037): solo lo que el análisis guardó.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nivelAnalisis, NIVELES_ANALISIS } from '../src/services/detalleAnalisis.js';

const descriptivo = {
  nivel_analisis: {
    nivel: 'descriptivo', titulo: 'Observación descriptiva', resumen: 'Se midió 1.5 veces.',
    comparadas: [], limitado_por_calidad: true,
    no_comparadas: [{ variable: 'rodilla_contacto', etiqueta: 'Rodilla al contacto', motivo: 'Apoyos de 0.03 s.' }, null],
    para_mejorar: ['Acercar la cámara.', '', 7],
    descriptivo: { precision: 'baja', nota: 'La pierna mide 54 px.', variables: [
      { clave: 'tronco', etiqueta: 'Inclinación del tronco', valor: 19.3, unidad: '°' }, { clave: 'x', etiqueta: 'Sin valor', valor: null }] }
  },
  video_info: {
    tramo_corredor: { aplicado: true, inicio_s: 1.133, fin_s: 3.065, zoom_busqueda: 2.68 },
    detecciones_descartadas_otra_persona: 1,
    verificacion_factor: { advertencias: ['Se aplicó ×8 por 240.0 c/s.'] }
  }
};

test('nivelAnalisis lee el nivel, lo no medido, cómo mejorar y los rangos descriptivos', () => {
  const n = nivelAnalisis(descriptivo);
  assert.equal(n.nivel, 'descriptivo');
  assert.equal(n.tono, NIVELES_ANALISIS.descriptivo.tono);
  assert.equal(n.resumen, 'Se midió 1,5 veces.');
  assert.equal(n.limitadoPorCalidad, true);
  assert.deepEqual(n.noComparadas, [{ variable: 'rodilla_contacto', etiqueta: 'Rodilla al contacto', motivo: 'Apoyos de 0,03 s.' }]);
  assert.deepEqual(n.paraMejorar, ['Acercar la cámara.']);
  assert.equal(n.descriptivo.variables.length, 1);
  assert.equal(n.descriptivo.precision, 'baja');
  assert.match(n.avisos[0], /1,133–3,065 s/);
  assert.match(n.avisos[0], /zoom ×2,68/);
  assert.match(n.avisos[1], /1 detección de otra persona/);
  assert.match(n.avisos[2], /240,0 c\/s/);
});

test('nivelAnalisis devuelve null sin nivel o con un nivel desconocido (análisis anteriores a ADR-037)', () => {
  assert.equal(nivelAnalisis({}), null);
  assert.equal(nivelAnalisis(null), null);
  assert.equal(nivelAnalisis({ nivel_analisis: { nivel: 'inventado' } }), null);
});

test('nivel con comparaciones y sin avisos', () => {
  const n = nivelAnalisis({ nivel_analisis: { nivel: 'tecnico', comparadas: [{ variable: 'rodilla_contacto' }] } });
  assert.equal(n.titulo, 'Técnico');
  assert.deepEqual(n.comparadas, [{ variable: 'rodilla_contacto', etiqueta: 'Rodilla al contacto' }]);
  assert.deepEqual(n.avisos, []);
  assert.equal(n.descriptivo, null);
});
