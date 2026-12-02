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

test('nivelAnalisis lee los aspectos a revisar y la condición no validada (ADR-044)', () => {
  const a = nivelAnalisis({
    nivel_analisis: {
      nivel: 'basico', comparadas: [], no_comparadas: [], para_mejorar: [],
      aspectos_a_revisar: [{ variable: 'rodilla_min_balanceo', etiqueta: 'Rodilla mínima en el recobro', unidad: '°',
        valor: 48.2, error_video: 11.4, n: 4, z: 2.9, referencia: { media: 31.6, de: 5.6 },
        lectura: 'En el recobro el talón sube menos.', por_que_no_se_confirma: 'Diferencia de 16.6° dentro del error.',
        momentos_s: [1.0, 1.25, 'x'] }, { variable: 'sin_valor', valor: null }],
      nota_aspectos: 'No son fallas.',
      fuera_de_condicion_validada: ['El atleta ocupa 16 % del alto.', ''],
      descriptivo: { precision: 'adecuada', error_rodilla_cuadro: 5.7, variables: [] }
    },
    video_info: { factor_camara_lenta: 4 }
  });
  assert.equal(a.aspectos.length, 1);
  assert.equal(a.aspectos[0].error, 11.4);
  assert.equal(a.aspectos[0].motivo, 'Diferencia de 16,6° dentro del error.');
  assert.deepEqual(a.aspectos[0].momentos, [4, 5]);          // tiempo del archivo con cámara lenta ×4
  assert.equal(a.notaAspectos, 'No son fallas.');
  assert.deepEqual(a.fueraDeCondicion, ['El atleta ocupa 16 % del alto.']);
  assert.equal(a.descriptivo.errorRodilla, 5.7);
});

test('nivelAnalisis sin aspectos (análisis anteriores a ADR-044) devuelve listas vacías', () => {
  const n = nivelAnalisis({ nivel_analisis: { nivel: 'descriptivo' } });
  assert.deepEqual(n.aspectos, []);
  assert.deepEqual(n.fueraDeCondicion, []);
});

test('nivelAnalisis avisa cuando el corredor se encontró en mosaico (ADR-045)', () => {
  const n = nivelAnalisis({ nivel_analisis: { nivel: 'descriptivo' },
    video_info: { tramo_corredor: { aplicado: true, inicio_s: 3.2, fin_s: 12.6, zoom_busqueda: 3.43, busqueda: 'mosaico' } } });
  assert.match(n.avisos[0], /por partes de la imagen/);
});

test('nivelAnalisis expone la sospecha de cámara lenta con un factor válido (ADR-047)', () => {
  const n = nivelAnalisis({ nivel_analisis: { nivel: 'descriptivo', sospecha_camara_lenta: { factor_probable: 4, paso_s: 0.89 } } });
  assert.deepEqual(n.sospechaLenta, { factor: 4, paso: 0.89 });
  assert.equal(nivelAnalisis({ nivel_analisis: { nivel: 'descriptivo', sospecha_camara_lenta: { factor_probable: 3 } } }).sospechaLenta, null);
  assert.equal(nivelAnalisis({ nivel_analisis: { nivel: 'descriptivo' } }).sospechaLenta, null);
});
