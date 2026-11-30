// Plan de entrenamiento con calendario (ADR-035). Sin PostgreSQL: node --test tests/plan-entrenamiento.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_HOST;
const repository = require('../src/db/repository');
const plan = require('../src/services/planEntrenamiento');
const { randomUUID } = require('node:crypto');
const status = expected => error => error.statusCode === expected;

const HOY = '2026-11-30'; // lunes
const base = extra => ({ startsOn: HOY, weeks: 4, videoControl: 'final',
  exercises: [{ drillId: 'D-12', title: 'Nórdico', dose: '2 x 5', days: [1, 4] }], ...extra });

test('genera los días de la semana elegidos durante N semanas y el video de control', () => {
  const g = plan.generarOcurrencias(base(), HOY);
  const ejercicios = g.ocurrencias.filter(o => o.tipo === 'ejercicio');
  assert.equal(ejercicios.length, 8); // 2 días × 4 semanas
  assert.ok(ejercicios.every(o => [1, 4].includes(plan.diaSemana(o.fecha))));
  assert.equal(g.fin, '2026-12-27');
  const control = g.ocurrencias.filter(o => o.tipo === 'video_control');
  assert.deepEqual(control.map(c => c.fecha), ['2026-12-24']); // último jueves con ejercicios
  const mitad = plan.generarOcurrencias(base({ videoControl: 'mitad_y_final' }), HOY);
  assert.deepEqual(mitad.ocurrencias.filter(o => o.tipo === 'video_control').map(c => c.fecha), ['2026-12-10', '2026-12-24']);
  assert.equal(plan.generarOcurrencias(base({ videoControl: 'ninguno' }), HOY).ocurrencias.length, 8);
});

test('rechaza plantillas inválidas', () => {
  const malo = extra => assert.throws(() => plan.generarOcurrencias(base(extra), HOY), status(400));
  malo({ startsOn: '2026-02-30' });
  malo({ startsOn: '2026-11-01' });
  malo({ weeks: 13 });
  malo({ weeks: 0 });
  malo({ exercises: [] });
  malo({ exercises: [{ title: 'X', days: [] }] });
  malo({ exercises: [{ title: 'X', days: [8] }] });
  malo({ exercises: [{ title: 'X', days: [1], drillId: 'drop table' }] });
  malo({ videoControl: 'siempre' });
});

test('el cumplimiento cuenta solo lo que ya tocaba', () => {
  const items = [
    { fecha: '2026-11-28', done: true }, { fecha: '2026-11-29', done: false },
    { fecha: HOY, done: true }, { fecha: '2026-12-02', done: false }
  ];
  assert.deepEqual(plan.cumplimiento(items, HOY), { programadas: 4, hastaHoy: 3, hechas: 2, porcentaje: 67, adelantadas: 0 });
  assert.equal(plan.cumplimiento([{ fecha: '2026-12-02', done: false }], HOY).porcentaje, null);
});

test('permisos, reintento, choque de fechas, marcar y cancelar (memoria)', async () => {
  repository.reset();
  plan._reiniciarMemoria();
  const coach = await repository.createUser({ name: 'Coach A', email: 'pa@example.test', password: 'test-password' });
  const otro = await repository.createUser({ name: 'Coach B', email: 'pb@example.test', password: 'test-password' });
  const athlete = await repository.createAthlete({ name: 'Alumno', age: 15, trainerId: coach.id, consent: true,
    account: { email: 'pal@example.test', password: 'test-password' } });
  const student = await repository.findUserById(athlete.userId);
  const hoy = plan.hoy();
  const body = { athleteId: athlete.id, requestId: randomUUID(), startsOn: hoy, weeks: 2, videoControl: 'final',
    exercises: [{ drillId: 'D-04', title: 'Marcha A', dose: '3 x 20 m', days: [1, 2, 3, 4, 5, 6, 7] }] };

  await assert.rejects(plan.crear(student, body), status(403));
  await assert.rejects(plan.crear(otro, body), e => [403, 404].includes(e.statusCode));
  const creado = await plan.crear(coach, body);
  assert.equal(creado.actividades, 15);
  assert.equal((await plan.crear(coach, body)).plan, creado.plan); // mismo requestId
  await assert.rejects(plan.crear(coach, { ...body, requestId: randomUUID() }), status(409)); // fechas chocan

  const vista = await plan.listar(student);
  assert.equal(vista.planes.length, 1);
  assert.equal(vista.permisos.marcar, true);
  assert.equal(vista.planes[0].estado, 'activo');
  await assert.rejects(plan.listar(student, athlete.id + 1), status(403));
  assert.equal((await plan.listar(coach, athlete.id)).permisos.crear, true);

  const [deHoy] = vista.planes[0].items.filter(i => i.fecha === hoy && i.tipo === 'ejercicio');
  const futuro = vista.planes[0].items.find(i => i.fecha > hoy);
  await assert.rejects(plan.marcar(coach, deHoy.id, { done: true, version: 1 }), status(403));
  await assert.rejects(plan.marcar(student, futuro.id, { done: true, version: 1 }), status(400));
  const marcado = await plan.marcar(student, deHoy.id, { done: true, version: 1 });
  assert.equal(marcado.record.done, true);
  assert.equal(marcado.record.version, 2);
  await assert.rejects(plan.marcar(student, deHoy.id, { done: false, version: 1 }), status(409));
  const cumple = (await plan.listar(student)).planes[0].cumplimiento;
  assert.equal(cumple.hechas, 1);
  assert.equal(cumple.porcentaje, 100);

  await assert.rejects(plan.cancelar(otro, creado.plan), e => [403, 404].includes(e.statusCode));
  await plan.cancelar(coach, creado.plan);
  assert.equal((await plan.listar(student)).planes[0].estado, 'cancelado');
  await assert.rejects(plan.marcar(student, deHoy.id, { done: false, version: 2 }), status(409));
  // Cancelado, ya se puede crear otro en las mismas fechas.
  assert.ok((await plan.crear(coach, { ...body, requestId: randomUUID() })).plan);
});
