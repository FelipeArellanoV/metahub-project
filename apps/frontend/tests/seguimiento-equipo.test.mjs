// Carga percibida, línea base personal y plan del equipo (ADR-030).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lecturaCarga, textoRpe, ESCALA_RPE, RPE_ALTO } from '../src/services/cargaSesion.js';
import { comparacionConLineaBase, sesionesComparables } from '../src/services/lineaBase.js';
import { planDelEquipo } from '../src/services/planEquipo.js';
import { analisisAnteriorComparable } from '../src/services/analisisSesion.js';

test('la escala CR-10 va de 0 a 10 y la carga se lee como aviso o contexto', () => {
  assert.deepEqual(ESCALA_RPE.map(e => e.valor), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(textoRpe(RPE_ALTO), 'Muy duro');
  assert.deepEqual(lecturaCarga(null), []);
  assert.deepEqual(lecturaCarga({ rpe: 4, molestia: 'ninguna' }), []);
  const l = lecturaCarga({ rpe: 8, molestia: 'isquiotibiales' });
  assert.equal(l[0].tono, 'bad');                                      // la seguridad primero
  assert.match(l[0].texto, /posterior del muslo/);
  assert.equal(l[1].tono, 'warn');
  assert.match(l[1].texto, /fatiga/);
});

const comp = (valor, z, extra = {}) => ({ etiqueta: 'Rodilla mínima en el recobro', unidad: '°', referencia: { media: 31.6, de: 5.6 }, valor, z, estado: 'alteracion', ...extra });
const analisis = (rod, ic, ipt, icIpt) => ({
  version: '3.0-perfil', ipt_score: ipt, ic95: icIpt,
  comparacion_referencia: { rodilla_min_balanceo: comp(rod, (rod - 31.6) / 5.6) },
  cinematica_eventos: { variables: { rodilla_min_balanceo: { n: 8, media: rod, de: 1.5, ic95: ic } } }
});
const ses = (id, fecha, a) => ({ id, sessionDate: fecha, analysis: a });

test('la línea base compara la sesión más reciente con la primera evaluación v3, con criterio de IC', () => {
  const s = [ses(3, '2026-11-20', analisis(40, [39, 41], 84, [82, 86])),
             ses(1, '2026-10-01', analisis(58, [57, 59], 72, [70, 74])),
             ses(2, '2026-10-20', { version: '2.0', ipt_score: 60 }),
             ses(4, '2026-11-10', analisis(50, [38, 56], 78, [75, 81]))];
  assert.deepEqual(sesionesComparables(s).map(x => x.id), [1, 4, 3]);    // solo v3, de la más antigua a la reciente
  const c = comparacionConLineaBase(s);
  assert.equal(c.base.id, 1); assert.equal(c.actual.id, 3);
  const rod = c.variables.find(v => v.variable === 'rodilla_min_balanceo');
  assert.equal(rod.antes, 58); assert.equal(rod.despues, 40);
  assert.equal(rod.real, true); assert.equal(rod.seAcerca, true);
  assert.deepEqual(rod.lectura, { tono: 'ok', texto: 'Se acercó a la referencia (cambio real)' });
  assert.equal(c.ipt.criterio, 'mejora_real');
  assert.deepEqual(c.resumen, { mejoran: 1, empeoran: 0, sinCambioReal: 0 });
  // Otra base elegida: la sesión 4, con IC que se superpone con la actual.
  const c4 = comparacionConLineaBase(s, 4);
  assert.equal(c4.base.id, 4);
  assert.equal(c4.variables[0].real, false);
  assert.deepEqual(c4.opciones.map(o => o.id), [1, 4]);
  // Con una sola sesión v3 no hay seguimiento.
  assert.equal(comparacionConLineaBase([s[0], s[2]]), null);
});

test('una sesión no evaluable (todo «no comparable», p. ej. un trote) no sirve de línea base', () => {
  const trote = { version: '3.0-perfil', ipt_score: null,
    comparacion_referencia: { rodilla_min_balanceo: { estado: 'no_comparable', motivo: 'Ritmo de trote.' } } };
  const s = [ses(7, '2026-11-28', trote), ses(13, '2026-11-29', analisis(40, [39, 41], 78, [77, 79]))];
  assert.deepEqual(sesionesComparables(s).map(x => x.id), [13]);
  assert.equal(comparacionConLineaBase(s), null);                  // queda una sola sesión evaluable
});

test('el plan del equipo agrupa por objetivo de corrección y separa a quienes no tienen fallas corregibles', () => {
  const h = (id, z, objetivo, extra = {}) => ({ id, titulo: id, z, severidad: Math.abs(z) >= 3 ? 'alta' : 'media',
    correccion: objetivo ? { objetivo, nombre: 'Obj ' + objetivo, que_corregir: 'x' } : null, ...extra });
  const atletas = [
    { id: 1, name: 'Ana', age: 13, sesion: { id: 10 }, disponible: true, hallazgos: [h('distancia_relativa_contacto', 4.5, 'overstriding'), h('rodilla_contacto', 3.1, 'overstriding')] },
    { id: 2, name: 'Beto', age: 15, sesion: { id: 11 }, disponible: true, hallazgos: [h('distancia_relativa_contacto', 3.0, 'overstriding'), h('rodilla_min_balanceo', 5.0, 'knee_flexion')], carga: { rpe: 6, molestia: 'isquiotibiales' } },
    { id: 3, name: 'Caro', age: 16, sesion: { id: 12 }, disponible: true, hallazgos: [h('frecuencia_paso_hz', 2.8, null)] },
    { id: 4, name: 'Dani', age: 14, sesion: { id: 13 }, disponible: false, hallazgos: [] },
    { id: 5, name: 'Eli', age: 12, sesion: null, hallazgos: [] }
  ];
  const p = planDelEquipo(atletas);
  assert.deepEqual(p.objetivos.map(o => [o.objetivo, o.atletas.length]), [['overstriding', 2], ['knee_flexion', 1]]);
  const over = p.objetivos[0];
  assert.deepEqual(over.atletas.map(a => [a.name, a.z]), [['Ana', 4.5], ['Beto', 3.0]]);   // una vez por atleta, su |z| mayor
  assert.deepEqual(over.ejercicios.map(e => e.id), ['D-11', 'D-05', 'D-12']);                      // de iniciación a avanzado
  assert.deepEqual(over.ejercicios[0].dosisPorBanda.map(d => d.banda), ['Sub-14', 'Sub-16']);
  assert.equal(over.atletas[1].molestia, 'isquiotibiales');
  assert.deepEqual(p.sinFallas.map(a => a.name), ['Caro']);
  assert.deepEqual(p.noEvaluables.map(a => a.name), ['Dani']);
  assert.deepEqual(p.sinAnalisis.map(a => a.name), ['Eli']);
  assert.deepEqual(p.conMolestia, [{ id: 2, name: 'Beto', molestia: 'isquiotibiales' }]);
});

test('el Inicio avisa de una molestia y de fatiga alta con diferencia entre piernas', async () => {
  const { avisosEquipo } = await import('../src/services/resumenEquipo.js');
  const ficha = carga => ({ athlete: { id: 7, name: 'Ana' }, sessions: [{ id: 1, sessionDate: '2026-11-20', carga,
    analysis: { version: '3.0-perfil', ipt_score: 80, recomendaciones: { disponible: true, hallazgos: [{ id: 'simetria_x', tipo: 'simetria', titulo: 'Dif' }] } } }] });
  const tipos = c => avisosEquipo([], ficha(c)).map(a => a.tipo);
  assert.ok(tipos({ rpe: 3, molestia: 'rodilla' }).includes('molestia'));
  assert.ok(tipos({ rpe: 8, molestia: 'ninguna' }).includes('fatiga'));
  assert.ok(!tipos({ rpe: 6, molestia: 'ninguna' }).includes('fatiga'));
  assert.ok(!tipos(null).includes('molestia'));
});

test('el seguimiento de fallas salta los análisis anteriores no evaluables', () => {
  const trote = { version: '3.0-perfil', comparacion_referencia: { rodilla_min_balanceo: { estado: 'no_comparable' } } };
  const viejo = analisis(58, [57, 59], 72, [70, 74]);
  const actual = ses(13, '2026-11-29', analisis(40, [39, 41], 78, [77, 79]));
  const lista = [actual, ses(12, '2026-11-28', trote), ses(5, '2026-11-01', viejo)];   // más reciente primero
  assert.equal(analisisAnteriorComparable(lista, actual), viejo);
});
