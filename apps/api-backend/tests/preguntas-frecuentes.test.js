// Preguntas frecuentes del asistente: respuestas por reglas con respaldo bibliográfico verificado (ADR-042).
const test = require('node:test');
const assert = require('node:assert/strict');
const pf = require('../src/services/preguntasFrecuentes');
const { contextoSeguro } = require('../src/services/asistente');

const B = pf.BASE;
const conCitas = bloque => ({ ...bloque, citas: bloque.referencias.map(id => ({ id, cita: B.bibliografia[id].cita })) });

// Análisis como los que guarda el servicio de visión: una falla con corrección y su evidencia, y otra sin corrección.
const ANALISIS = {
  recomendaciones: {
    disponible: true, banda_edad: { etiqueta: 'Sub-16', edad: 15 }, version_evidencia: B.version,
    confianza: { nivel: 'media', motivos: ['Resolución baja.'] },
    hallazgos: [
      { id: 'distancia_relativa_contacto', titulo: 'Pie por delante de la cadera', valor: 30, unidad: '%', z: 3.1,
        correccion: { objetivo: 'overstriding', nombre: 'Apoyo bajo la cadera' },
        evidencia: { relevancia: conCitas(B.fichas.overstriding.relevancia), correccion: conCitas(B.fichas.overstriding.correccion) } },
      { id: 'frecuencia_paso_hz', titulo: 'Frecuencia de paso', sin_correccion: 'Depende de la velocidad y del largo de pierna.' }
    ],
    plan_correccion: [{
      prioridad: 1, objetivo: 'overstriding', nombre: 'Apoyo bajo la cadera', que_corregir: 'Apoyar más cerca de la cadera.',
      cue_verbal: 'Pisa debajo de ti', error_evitar: 'Estirar la pierna adelante',
      evidencia: { relevancia: conCitas(B.fichas.overstriding.relevancia), correccion: conCitas(B.fichas.overstriding.correccion) },
      ejercicios: [{ catalogo_id: 'D-11', nombre: 'Marcha A', fase: 'Iniciación', evidencia: conCitas(B.ejercicios['D-11']) },
        { catalogo_id: 'D-12', nombre: 'Nórdico', fase: 'Prevención', evidencia: conCitas(B.ejercicios['D-12']) }]
    }]
  },
  nivel_analisis: { nivel: 'basico', titulo: 'Análisis básico', resumen: 'Se comparó el recobro.',
    no_comparadas: [{ variable: 'tiempo_apoyo_s', etiqueta: 'Tiempo de apoyo', motivo: 'Se necesitan 240 cuadros/s.' }],
    para_mejorar: ['Grabar en cámara lenta.'] }
};
const VACIO = { recomendaciones: { disponible: false, hallazgos: [], plan_correccion: [] } };

test('la base exportada es íntegra: toda referencia citada existe, tiene DOI y nivel válido', () => {
  assert.equal(Object.keys(B.bibliografia).length, 20);
  for (const [id, r] of Object.entries(B.bibliografia)) {
    assert.ok(r.cita && r.doi, `${id} sin cita o DOI`);
    assert.match(r.doi, /^10\.\d{4,9}\/\S+$/, `${id}: DOI mal formado`);
  }
  const bloques = [...Object.values(B.fichas).flatMap(f => [f.relevancia, f.correccion]), ...Object.values(B.ejercicios),
    B.asimetria, B.escolares, B.indicaciones];
  for (const b of bloques) {
    assert.ok(pf.NIVEL_TEXTO[b.nivel], 'nivel inválido: ' + b.nivel);
    assert.ok(b.referencias.length > 0);
    for (const id of b.referencias) assert.ok(B.bibliografia[id], 'referencia inexistente: ' + id);
  }
});

test('cada pregunta frecuente responde, y toda afirmación de evidencia trae nivel y referencias de la base', () => {
  const ctx = contextoSeguro(ANALISIS).ctx;
  for (const { id } of pf.PREGUNTAS) {
    const r = pf.responder(id, ctx, ANALISIS);
    assert.ok(r.parrafos.length > 0, id);
    assert.equal(r.descartados, 0, `${id}: se descartaron párrafos`);
    for (const p of r.parrafos) {
      assert.ok(['analisis', 'evidencia', 'criterio'].includes(p.origen));
      if (p.origen === 'evidencia') {
        assert.ok(p.citas.length && p.nivel_texto, id);
        for (const c of p.citas) assert.ok(r.referencias.some(x => x.id === c && x.doi), `${id}: ${c} sin DOI`);
      }
    }
  }
});

test('responde también sin fallas, sin inventar evidencia', () => {
  const ctx = contextoSeguro(VACIO).ctx;
  for (const { id } of pf.PREGUNTAS) assert.ok(pf.responder(id, ctx, VACIO).parrafos.length > 0, id);
  assert.match(pf.responder('prioridad', ctx, VACIO).parrafos[0].texto, /no hay nada que priorizar/);
});

test('lo que no tiene estudio se declara como criterio de MetaHub, no como evidencia', () => {
  const ctx = contextoSeguro(ANALISIS).ctx;
  const repetir = pf.responder('repetir', ctx, ANALISIS);
  assert.ok(repetir.parrafos.every(p => p.origen === 'criterio'));
  assert.match(repetir.parrafos[0].texto, /No hay un estudio en la base/);
  const asim = pf.responder('asimetria', ctx, ANALISIS);
  assert.equal(asim.parrafos[0].nivel, 'en_contra');
  assert.deepEqual(asim.referencias.map(r => r.id), ['haugen_2018_asimetria']);
});

test('validar descarta citas inventadas, niveles inválidos y orígenes desconocidos', () => {
  const r = pf.validar([
    { origen: 'evidencia', nivel: 'A', texto: 'Cita inventada', citas: ['autor_falso_2030'] },
    { origen: 'evidencia', nivel: 'Z', texto: 'Nivel raro', citas: ['miyashiro_2019'] },
    { origen: 'opinion', texto: 'Sin origen válido' },
    { origen: 'evidencia', nivel: 'B', texto: 'Válida', citas: ['miyashiro_2019', 'falsa'] }
  ]);
  assert.equal(r.descartados, 3);
  assert.deepEqual(r.parrafos.map(p => p.texto), ['Válida']);
  assert.deepEqual(r.parrafos[0].citas, ['miyashiro_2019']);
  assert.throws(() => pf.responder('inventada', contextoSeguro(ANALISIS).ctx, ANALISIS), e => e.statusCode === 400);
});

test('la edad del atleta orienta la respuesta para escolares', () => {
  const ctx = contextoSeguro(ANALISIS).ctx;
  const r = pf.responder('escolar', ctx, ANALISIS);
  assert.match(r.parrafos[0].texto, /15 años/);
  assert.ok(r.referencias.some(x => x.id === 'chatzilazaridis_2024'));
});
