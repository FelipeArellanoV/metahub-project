// Solo valores agregados del análisis por eventos; no expone poses ni fotogramas.
const CLAVES = ['rodilla_contacto', 'rodilla_despegue', 'rodilla_min_balanceo'];
function metricasEvolucion(analysis) {
  if (!/^3(?:\.|$)/.test(String(analysis?.version || ''))) return null;
  const variables = analysis?.cinematica_eventos?.variables || {};
  const resultado = {};
  for (const clave of CLAVES) {
    const valor = variables[clave]?.media;
    if (typeof valor === 'number' && Number.isFinite(valor)) resultado[clave] = valor;
  }
  return Object.keys(resultado).length ? resultado : null;
}
module.exports = { metricasEvolucion };
