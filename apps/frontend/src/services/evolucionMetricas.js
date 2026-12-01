export const METRICAS_EVOLUCION = [
  { clave: 'rodilla_contacto', nombre: 'Rodilla al contacto' },
  { clave: 'rodilla_despegue', nombre: 'Rodilla al despegue' },
  { clave: 'rodilla_min_balanceo', nombre: 'Rodilla en el recobro' }
];

// Las métricas por evento se muestran solo para el método v3, sin mezclar escalas históricas.
export function serieMetrica(sesiones, clave) {
  if (!METRICAS_EVOLUCION.some(m => m.clave === clave)) return [];
  return (sesiones || []).flatMap(s => {
    const version = s.analysis ? Number.parseInt(s.analysis.version, 10) : s.iptVersion;
    const valor = s.analysis ? s.analysis.cinematica_eventos?.variables?.[clave]?.media : s.metricasEvolucion?.[clave];
    const fecha = new Date(s.sessionDate);
    return version === 3 && Number.isFinite(valor) && Number.isFinite(fecha.getTime())
      ? [{ id: s.id, fecha: s.sessionDate, valor }] : [];
  }).sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
}
