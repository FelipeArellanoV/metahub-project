import {test} from 'node:test';
import assert from 'node:assert/strict';
import {serieMetrica} from '../src/services/evolucionMetricas.js';

test('ordena mediciones del mismo método y omite datos ausentes, inválidos o históricos', () => {
  const sesiones = [
    {id: 2, sessionDate:'2026-02-01', analysis:{version:'3.0-perfil', cinematica_eventos:{variables:{rodilla_contacto:{media:140}}}}},
    {id: 1, sessionDate:'2026-01-01', iptVersion:3, metricasEvolucion:{rodilla_contacto:130}},
    {id: 3, sessionDate:'2026-03-01', iptVersion:2, metricasEvolucion:{rodilla_contacto:150}},
    {id: 4, sessionDate:'2026-04-01', iptVersion:3, metricasEvolucion:{rodilla_contacto:null}},
    {id: 5, sessionDate:'sin fecha', iptVersion:3, metricasEvolucion:{rodilla_contacto:145}}
  ];
  assert.deepEqual(serieMetrica(sesiones,'rodilla_contacto').map(p=>[p.id,p.valor]), [[1,130],[2,140]]);
  assert.deepEqual(serieMetrica(sesiones,'otra'), []);
});
