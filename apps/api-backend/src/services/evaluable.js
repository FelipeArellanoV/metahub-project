/**
 * ¿El análisis permitió juzgar la técnica? Sí, si al menos una variable se comparó con la referencia (con o sin falla).
 * Un trote o un video con apoyos irregulares deja todas las variables "no comparables": esa sesión no sirve de línea
 * base ni de análisis anterior para seguir una falla, porque compararía carreras distintas (prueba real, 2026-11-29).
 */
const COMPARADOS = ['alteracion', 'dentro_de_referencia', 'dentro_del_error_del_metodo', 'dentro_de_la_variabilidad_entre_pasos'];

function evaluable(analysis) {
  const comp = (analysis && (analysis.comparacion_referencia || (analysis.cinematica_eventos || {}).comparacion)) || {};
  return Object.values(comp).some(v => v && COMPARADOS.includes(v.estado));
}

module.exports = { evaluable, COMPARADOS };
