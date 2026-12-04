// IPT de la jornada (ADR-050): agrupación por día local y por modelo de pose.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { agruparJornadas } = require('../src/controllers/athleteVideoController');

const ses = (id, fecha, modelo, conPasos = true) => ({ id, sessionDate: fecha,
  analysis: { video_info: { modelo_pose: modelo }, ...(conPasos ? { cinematica_eventos: { variables: {} } } : {}) } });

test('agrupa por día de Chile y exige al menos dos pasadas', () => {
  // 02:00 UTC del 4 es todavía el día 3 en Chile.
  const j = agruparJornadas([ses(1, '2026-12-03T20:00:00Z', 'full'), ses(2, '2026-12-04T02:00:00Z', 'full'),
    ses(3, '2026-12-05T15:00:00Z', 'full')]);
  assert.equal(j.length, 1);
  assert.equal(j[0].dia, '2026-12-03');
  assert.deepEqual(j[0].sesiones.map(s => s.id), [1, 2]);
});

test('no mezcla modelos de pose: deja fuera las del modelo distinto al más reciente', () => {
  const j = agruparJornadas([ses(1, '2026-12-03T14:00:00Z', null), ses(2, '2026-12-03T15:00:00Z', 'full'),
    ses(3, '2026-12-03T16:00:00Z', 'full')]);
  assert.deepEqual(j[0].sesiones.map(s => s.id), [2, 3]);
  assert.equal(j[0].otras[0].session_id, 1);
  assert.match(j[0].otras[0].motivo, /Reanalizar/);
});

test('ignora sesiones sin análisis por pasos', () => {
  assert.equal(agruparJornadas([ses(1, '2026-12-03T14:00:00Z', 'full'), ses(2, '2026-12-03T15:00:00Z', 'full', false)]).length, 0);
});
