import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  compararMetricas, exportarMetricasCsv, historialMetricas, serieMetrica
} from '../src/services/evolucionMetricas.js';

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

test('compara ambas representaciones de sesión, conserva cero y omite cambios sin medición', () => {
  const historial = historialMetricas([
    {id: 12, sessionDate: '2026-02-01', iptVersion: 3, metricasEvolucion: {rodilla_contacto: 128}},
    {id: 10, sessionDate: '2026-01-01', analysis: {
      version: '3.0-perfil',
      cinematica_eventos: {variables: {rodilla_contacto: {media: 130}, rodilla_despegue: {media: 0}}}
    }},
    {id: 11, sessionDate: null, iptVersion: 3, metricasEvolucion: {rodilla_contacto: 125}}
  ]);
  assert.deepEqual(historial.map(s => s.id), [10, 12]);
  const [a, b] = historial;
  assert.deepEqual(compararMetricas(a, b).map(m => [m.a, m.b, m.diferencia]), [
    [130, 128, -2], [0, null, null], [null, null, null]
  ]);
  assert.equal(compararMetricas(b, a)[0].diferencia, 2);
  assert.deepEqual(compararMetricas(a, a), []);
});

test('exporta las métricas ordenadas con fechas UTC y celdas ausentes vacías', () => {
  const historial = historialMetricas([
    {id: 9, sessionDate: '2026-02-01', iptVersion: 3, metricasEvolucion: {rodilla_contacto: 130.5}},
    {id: 8, sessionDate: '2026-01-01T23:00:00-03:00', iptVersion: 3, metricasEvolucion: {rodilla_despegue: 0}},
    {id: 7, sessionDate: '2026-01-01', iptVersion: 2, metricasEvolucion: {rodilla_contacto: 130}}
  ]);
  const [encabezado, ...filas] = exportarMetricasCsv(historial).trimEnd().split('\r\n');
  assert.match(encabezado, /Fecha \(UTC\).*Rodilla al contacto \(°\)/);
  assert.deepEqual(filas, ['8,2026-01-02T02:00:00.000Z,,0,', '9,2026-02-01T00:00:00.000Z,130.5,,']);
});
