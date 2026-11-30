// Sesión evaluable: al menos una variable comparada con la referencia (línea base y seguimiento del Portal).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { evaluable } = require('../src/services/evaluable');

test('evaluable solo si alguna variable se comparó con la referencia', () => {
  assert.equal(evaluable({ comparacion_referencia: { a: { estado: 'no_comparable' }, b: { estado: 'insuficiente' } } }), false);
  assert.equal(evaluable({ comparacion_referencia: { a: { estado: 'no_comparable' }, b: { estado: 'dentro_de_referencia' } } }), true);
  assert.equal(evaluable({ cinematica_eventos: { comparacion: { a: { estado: 'alteracion' } } } }), true);
  assert.equal(evaluable(null), false);
  assert.equal(evaluable({}), false);
});
