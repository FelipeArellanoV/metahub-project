export const METRICAS_EVOLUCION = [
  { clave: 'rodilla_contacto', nombre: 'Rodilla al contacto' },
  { clave: 'rodilla_despegue', nombre: 'Rodilla al despegue' },
  { clave: 'rodilla_min_balanceo', nombre: 'Rodilla en el recobro' }
];

export function historialMetricas(sesiones) {
  return (sesiones || []).flatMap(s => {
    const version = s.analysis ? s.analysis.version : s.iptVersion;
    const tiempo = s.sessionDate ? Date.parse(s.sessionDate) : NaN;
    if (!/^3(?:\.|$)/.test(String(version)) || !Number.isFinite(tiempo)) return [];

    const valores = Object.fromEntries(METRICAS_EVOLUCION.map(({ clave }) => {
      const valor = s.analysis
        ? s.analysis.cinematica_eventos?.variables?.[clave]?.media
        : s.metricasEvolucion?.[clave];
      return [clave, Number.isFinite(valor) ? valor : null];
    }));
    return Object.values(valores).some(valor => valor !== null)
      ? [{ id: s.id, fecha: s.sessionDate, tiempo, valores }]
      : [];
  }).sort((a, b) => a.tiempo - b.tiempo);
}

export function serieMetrica(sesiones, clave) {
  if (!METRICAS_EVOLUCION.some(m => m.clave === clave)) return [];
  return puntosMetrica(historialMetricas(sesiones), clave);
}

export function puntosMetrica(historial, clave) {
  return historial.flatMap(({ id, fecha, valores }) =>
    valores[clave] == null ? [] : [{ id, fecha, valor: valores[clave] }]
  );
}

export function compararMetricas(sesionA, sesionB) {
  if (!sesionA || !sesionB || String(sesionA.id) === String(sesionB.id)) return [];
  return METRICAS_EVOLUCION.map(({ clave, nombre }) => {
    const a = sesionA.valores[clave];
    const b = sesionB.valores[clave];
    return { clave, nombre, a, b, diferencia: a === null || b === null ? null : b - a };
  });
}

export function exportarMetricasCsv(historial) {
  const encabezado = ['Sesión', 'Fecha (UTC)', ...METRICAS_EVOLUCION.map(m => m.nombre + ' (°)')];
  const filas = historial.map(({ id, tiempo, valores }) => [
    /^\d+$/.test(String(id)) ? id : '',
    new Date(tiempo).toISOString(),
    ...METRICAS_EVOLUCION.map(({ clave }) => valores[clave] ?? '')
  ]);
  return [encabezado, ...filas].map(fila => fila.join(',')).join('\r\n') + '\r\n';
}
