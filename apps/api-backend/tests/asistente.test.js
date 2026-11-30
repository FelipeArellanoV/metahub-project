// Asistente técnico (ADR-033): contexto mínimo, base cerrada y verificación de citas. Sin red ni base de datos.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { contextoSeguro, verificar, consultar, validarPregunta } = require('../src/services/asistente');

const cita = id => ({ id, cita: `Cita ${id}` });
const analisis = {
  athlete_name: 'Nombre Que No Debe Salir',
  recomendaciones: {
    disponible: true, banda_edad: { etiqueta: 'Sub-16', edad: 15 },
    confianza: { nivel: 'alta', motivos: ['ok'] },
    hallazgos: [{ id: 'rodilla_despegue', titulo: 'Rodilla al despegue fuera', valor: 140.2, unidad: '°', z: -3.1,
      severidad: 'alta', sentido: 'menor', correccion: { objetivo: 'propulsion', nombre: 'Empuje', que_corregir: 'x' } }],
    plan_correccion: [{ prioridad: 1, objetivo: 'propulsion', nombre: 'Empuje', z_max: 3.1, hallazgos: ['rodilla_despegue'],
      evidencia: { relevancia: { nivel: 'B', texto: 't', citas: [cita('hunter_2005')] },
        correccion: { nivel: 'A', texto: 't', citas: [cita('seitz_2014')] } },
      ejercicios: [{ catalogo_id: 'D-04', nombre: 'Zancadas', fase: 'F2',
        evidencia: { nivel: 'A', texto: 't', citas: [cita('saez_de_villarreal_2012')] } }] }],
    version_evidencia: '2026-11-29'
  }
};

test('el contexto solo lleva hallazgos, plan y evidencia, sin datos del atleta', () => {
  const s = contextoSeguro(analisis);
  const json = JSON.stringify(s.ctx);
  assert.ok(!json.includes('Nombre Que No Debe Salir'));
  assert.ok(!json.includes('"edad"'));
  assert.equal(s.ctx.banda_edad, 'Sub-16');
  assert.deepEqual([...s.citasPermitidas].sort(), ['hunter_2005', 'saez_de_villarreal_2012', 'seitz_2014']);
  assert.deepEqual([...s.ejerciciosPermitidos], ['D-04']);
  assert.equal(contextoSeguro({}), null);
});

test('la verificación descarta citas y ejercicios fuera de la base', () => {
  const s = contextoSeguro(analisis);
  const v = verificar({ resumen: 'r', explicacion: [{ texto: 'a', citas: ['hunter_2005', 'inventada_2023'] },
    { texto: 'b', citas: [] }], plan: [{ catalogo_id: 'D-04', motivo: 'm', citas: ['seitz_2014'] },
    { catalogo_id: 'D-99', motivo: 'm', citas: [] }], advertencias: [], fuera_de_alcance: false },
  s.citasPermitidas, s.ejerciciosPermitidos);
  assert.deepEqual(v.explicacion[0].citas, ['hunter_2005']);
  assert.deepEqual(v.verificacion.citas_descartadas, ['inventada_2023']);
  assert.deepEqual(v.verificacion.ejercicios_descartados, ['D-99']);
  assert.equal(v.plan.length, 1);
  assert.equal(v.verificacion.fiel, false);
  assert.equal(v.verificacion.sin_respaldo, 1);
});

test('consultar usa el modelo con salida estructurada y verifica la respuesta', async () => {
  let pedido;
  const sdk = { beta: { messages: { create: async p => {
    pedido = p;
    return { model: p.model, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({
      resumen: 'Prioridad: empuje.', explicacion: [{ texto: 'El empuje explica la velocidad.', citas: ['hunter_2005'] }],
      plan: [{ catalogo_id: 'D-04', motivo: 'Pliometría', citas: ['saez_de_villarreal_2012'] }],
      advertencias: [], fuera_de_alcance: false }) }] };
  } } } };
  const r = await consultar(contextoSeguro(analisis), '¿Por qué?', sdk);
  assert.equal(pedido.model, 'claude-opus-5-5');
  assert.equal(pedido.output_config.format.type, 'json_schema');
  assert.equal(pedido.fallbacks, 'default');
  assert.ok(pedido.messages[0].content.includes('¿Por qué?'));
  assert.equal(r.verificacion.fiel, true);
  assert.equal(r.plan[0].catalogo_id, 'D-04');
});

test('consultar informa rechazo, respuesta cortada y falta de configuración', async () => {
  const con = stop => ({ beta: { messages: { create: async () => ({ stop_reason: stop, content: [] }) } } });
  await assert.rejects(consultar(contextoSeguro(analisis), null, con('refusal')), e => e.statusCode === 422);
  await assert.rejects(consultar(contextoSeguro(analisis), null, con('max_tokens')), e => e.statusCode === 502);
  await assert.rejects(consultar(contextoSeguro(analisis), '¿y si…?', null), e => e.statusCode === 503);
});

test('sin clave, «explicar» responde con reglas: fiel a la base y con cada falla citada', async () => {
  const r = await consultar(contextoSeguro(analisis), null, null);
  assert.equal(r.modelo, 'reglas');
  assert.equal(r.verificacion.fiel, true);
  assert.match(r.resumen, /Prioridad: Empuje/);
  assert.deepEqual(r.plan.map(p => p.catalogo_id), ['D-04']);
  assert.deepEqual(r.plan[0].citas, ['saez_de_villarreal_2012']);
  const conCita = r.explicacion.filter(p => p.citas.length).map(p => p.citas[0]);
  assert.deepEqual(conCita, ['hunter_2005', 'seitz_2014']);
  const noDisp = await consultar(contextoSeguro({ recomendaciones: { disponible: false, motivo_no_disponible: 'Video borroso.',
    hallazgos: [], plan_correccion: [] } }), null, null);
  assert.equal(noDisp.resumen, 'Video borroso.');
  assert.equal(noDisp.plan.length, 0);
});

test('la pregunta es opcional y acotada', () => {
  assert.equal(validarPregunta({}), null);
  assert.equal(validarPregunta({ pregunta: '  hola  ' }), 'hola');
  assert.throws(() => validarPregunta({ pregunta: 'x'.repeat(501) }), /500/);
});
