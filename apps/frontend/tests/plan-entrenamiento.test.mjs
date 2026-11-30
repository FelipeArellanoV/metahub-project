// Plan de entrenamiento con calendario (ADR-035): funciones puras del calendario y del plan sugerido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contarActividades, diaSemana, estadoDia, lunesDe, mesDe, mesSiguiente, planSugerido, planVigente, porFecha, semanaDe, sumarDias } from '../src/services/planEntrenamiento.js';

test('semana y mes de lunes a domingo, sin correr días por zona horaria', () => {
  assert.equal(diaSemana('2026-11-30'), 1);
  assert.equal(diaSemana('2026-12-06'), 7);
  assert.equal(lunesDe('2026-12-03'), '2026-11-30');
  assert.deepEqual(semanaDe('2026-12-06'), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  assert.equal(sumarDias('2026-12-31', 1), '2027-01-01');
  const dic = mesDe('2026-12-15');
  assert.equal(dic[0][0].fecha, '2026-11-30');
  assert.equal(dic[0][0].fuera, true);
  assert.ok(dic.every(s => s.length === 7));
  assert.ok(dic.flat().filter(c => !c.fuera).length === 31);
  assert.equal(mesSiguiente('2026-12-31', 2), '2027-02-01');
});

test('estado del día', () => {
  const a = (done) => ({ done });
  assert.equal(estadoDia([], '2026-12-01', '2026-12-01'), 'libre');
  assert.equal(estadoDia([a(true), a(true)], '2026-11-01', '2026-12-01'), 'hecho');
  assert.equal(estadoDia([a(true), a(false)], '2026-11-01', '2026-12-01'), 'parcial');
  assert.equal(estadoDia([a(false)], '2026-11-01', '2026-12-01'), 'no_cumplido');
  assert.equal(estadoDia([a(false)], '2026-12-01', '2026-12-01'), 'pendiente');
  assert.equal(estadoDia([a(false)], '2026-12-05', '2026-12-01'), 'futuro');
});

test('agrupa por fecha sin planes cancelados y elige el vigente', () => {
  const planes = [
    { id: 'b', estado: 'cancelado', cancelled: true, items: [{ id: 3, fecha: '2026-12-01' }] },
    { id: 'a', estado: 'activo', cancelled: false, title: 'P', items: [{ id: 1, fecha: '2026-12-01' }, { id: 2, fecha: '2026-12-03' }] }
  ];
  const m = porFecha(planes);
  assert.deepEqual(m.get('2026-12-01').map(i => i.id), [1]);
  assert.equal(planVigente(planes).id, 'a');
  assert.equal(planVigente([{ estado: 'terminado' }]), null);
});

test('plan sugerido solo desde hallazgos con corrección y dosis por edad', () => {
  assert.deepEqual(planSugerido([], 'Sub-16'), []);
  const hallazgos = [{ id: 'distancia_relativa_contacto', titulo: 'Pie adelantado', z: 3, severidad: 'alta', correccion: { objetivo: 'overstriding' } }];
  const s = planSugerido(hallazgos, 'Sub-16');
  assert.ok(s.length >= 1 && s.length <= 3);
  assert.ok(s.every(e => /^D-\d{2}$/.test(e.drillId) && e.days.join() === '1,4' && e.respondeA.includes('Pie adelantado')));
  assert.ok(s.every(e => !e.dose.startsWith('Dosis a definir')));
  assert.ok(planSugerido(hallazgos, null).every(e => e.dose.startsWith('Dosis a definir')));
});

test('cuenta las actividades igual que el servidor', () => {
  const ej = [{ days: [1, 4] }, { days: [2] }];
  assert.equal(contarActividades(ej, 4, 'final'), 13);
  assert.equal(contarActividades(ej, 4, 'mitad_y_final'), 14);
  assert.equal(contarActividades(ej, 1, 'mitad_y_final'), 4);
  assert.equal(contarActividades(ej, 4, 'ninguno'), 12);
});
