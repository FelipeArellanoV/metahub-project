// Respaldo bibliográfico (ADR-033): solo se muestra lo que trae el análisis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { respaldoDe, bibliografiaDe, NIVEL_EVIDENCIA, citaCorta, nivelDeEjercicio } from '../src/services/evidencia.js';
import { CATALOGO_EJERCICIOS, dosisPara } from '../src/services/catalogoEjercicios.js';

const c = id => ({ id, cita: `Autor ${id}. Título.`, doi: null });
const analisis = {
  prescripcion_completa: { evidencia: {
    relevancia: { nivel: 'en_contra', texto: 'No se asoció.', citas: [c('haugen_2018_frontside')] },
    correccion: { nivel: 'D', texto: 'Sin estudios.', citas: [c('haugen_2019_revision')] },
    prioridad_baja: true } },
  recomendaciones: {
    plan_correccion: [{ evidencia: { relevancia: { nivel: 'B', texto: 't', citas: [c('hunter_2005')] } },
      ejercicios: [{ catalogo_id: 'D-04', evidencia: { nivel: 'A', texto: 't', citas: [c('seitz_2014')] } }] }],
    hallazgos: [{ evidencia: { relevancia: { nivel: 'en_contra', texto: 't', citas: [c('haugen_2018_asimetria')] } } }]
  }
};

test('el respaldo de la prescripción trae nivel, texto y citas', () => {
  const r = respaldoDe(analisis);
  assert.equal(r.relevancia.etiqueta, NIVEL_EVIDENCIA.en_contra.etiqueta);
  assert.equal(r.correccion.etiqueta, 'Práctica de entrenadores');
  assert.equal(r.prioridadBaja, true);
  assert.equal(r.escolares, null);
  assert.equal(respaldoDe({}), null);
  assert.equal(respaldoDe({ prescripcion_completa: { evidencia: { relevancia: { texto: 'sin nivel' } } } }), null);
});

test('la bibliografía reúne las citas del plan, los ejercicios y los hallazgos', () => {
  assert.deepEqual([...bibliografiaDe(analisis).keys()].sort(),
    ['haugen_2018_asimetria', 'hunter_2005', 'seitz_2014']);
  assert.equal(bibliografiaDe(null).size, 0);
});

test('el nórdico está en el catálogo como prevención y con dosis por banda', () => {
  const n = CATALOGO_EJERCICIOS.find(d => d.id === 'D-12');
  assert.ok(n && n.objetivos.includes('overstriding'));
  assert.match(dosisPara(n, 'Sub-16'), /van der Horst/);
});

test('la cita corta muestra apellido, et al. y año', () => {
  assert.equal(citaCorta('Hunter JP, Marshall RN, McNair PJ. Relationships between ground reaction force. J Appl Biomech. 2005;21(1):31-43.'), 'Hunter et al., 2005');
  assert.equal(citaCorta('Sáez de Villarreal E, Requena B, Cronin JB. The effects of plyometric training. J Strength Cond Res. 2012;26(2).'), 'Sáez de Villarreal et al., 2012');
  assert.equal(citaCorta('van der Horst N, Smits DW, Petersen J, Goedhart EA, Backx FJ. The preventive effect. Am J Sports Med. 2015.'), 'van der Horst et al., 2015');
  assert.equal(citaCorta('Lloyd RS, Faigenbaum AD, Stone MH, et al. Position statement. Br J Sports Med. 2014;48(7).'), 'Lloyd et al., 2014');
  assert.equal(citaCorta('Penfield RD, Giacobbi PR. Applying a score. Meas Phys Educ Exerc Sci. 2004;8(4).'), 'Penfield y Giacobbi, 2004');
  assert.equal(citaCorta(undefined), '');
});

test('cada ejercicio prescribible del catálogo tiene su nivel de evidencia de la base', () => {
  const prescribibles = ['D-01', 'D-04', 'D-05', 'D-06', 'D-07', 'D-08', 'D-10', 'D-11', 'D-12'];
  for (const id of prescribibles) {
    const n = nivelDeEjercicio(id);
    assert.ok(n.nivel in NIVEL_EVIDENCIA, id);
    assert.ok(CATALOGO_EJERCICIOS.some(d => d.id === id), id);
  }
  assert.equal(nivelDeEjercicio('D-12').nivel, 'A');
  assert.equal(nivelDeEjercicio('D-02').etiqueta, 'Sin ficha de evidencia');
});
