// IPT de la jornada (ADR-050): resumen que muestra la ficha.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumenJornada } from '../src/services/jornada.js';

test('cuenta comparables sobre las evaluables, sin las que en menores son solo dato', () => {
  const r = resumenJornada({
    dia: '2026-12-03', disponible: true, ipt_score: 86.4, pasadas_incluidas: [1, 2, 3], pasos_totales: 14,
    variables_comparables: ['rodilla_contacto', 'muslo_contacto'],
    comparacion_referencia: {
      rodilla_contacto: { estado: 'dentro_de_referencia' },
      muslo_contacto: { estado: 'alteracion', consistencia_entre_pasadas: { en_pasadas: 2, misma_direccion: 3, de: 3 } },
      muslo_despegue: { estado: 'no_comparable', motivo: 'IC más ancho que la referencia.' },
      frecuencia_paso_hz: { estado: 'no_comparable', motivo: 'En menores se muestra como dato…' }
    },
    pasadas_excluidas: [{ session_id: 9, motivo: 'No se reconoció como sprint.' }],
    prescripcion: { objetivo: 'Apoyo más cerca de la cadera', ejercicios: [{ nombre: 'Skipping A' }] }
  });
  assert.equal(r.comparables, 2);
  assert.equal(r.evaluables, 3);
  assert.equal(r.pasadas, 3);
  assert.deepEqual(r.fallas, [{ variable: 'muslo_contacto', etiqueta: 'Muslo al contacto', enPasadas: 2, mismaDireccion: 3, de: 3 }]);
  assert.deepEqual(r.ejercicios, ['Skipping A']);
  assert.equal(r.excluidas.length, 1);
});

test('jornada no disponible conserva el motivo', () => {
  const r = resumenJornada({ dia: '2026-12-03', disponible: false, motivo: 'Se necesitan al menos 2 pasadas válidas del mismo día; hay 1.' });
  assert.equal(r.disponible, false);
  assert.equal(r.ipt, null);
  assert.match(r.motivo, /al menos 2/);
});
