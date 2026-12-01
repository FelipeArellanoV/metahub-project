const {test}=require('node:test');
const assert=require('node:assert/strict');
const {metricasEvolucion}=require('../src/services/metricasEvolucion');

test('el portal recibe solo medias válidas y autorizadas del método v3',()=>{
 const variables={rodilla_contacto:{media:135},rodilla_despegue:{media:NaN},rodilla_min_balanceo:{media:42},pose:{media:99}};
 assert.deepEqual(metricasEvolucion({version:'3.0-perfil',cinematica_eventos:{variables}}),{rodilla_contacto:135,rodilla_min_balanceo:42});
 assert.equal(metricasEvolucion({version:'2.0',cinematica_eventos:{variables}}),null);
 assert.equal(metricasEvolucion(null),null);
});
