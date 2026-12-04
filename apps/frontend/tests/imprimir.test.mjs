// Descargar PDF: en el navegador usa su diálogo de impresión. En la app Android usa el plugin nativo (no se puede
// probar fuera del celular: se revisa en el dispositivo).
import { test } from 'node:test';
import assert from 'node:assert/strict';

let impresiones = 0;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { location: { hash: '#/' }, print: () => { impresiones += 1; } };
globalThis.document = { title: 'Informe' };

const { imprimirPagina } = await import('../src/services/imprimir.js');

test('en el navegador abre el diálogo de impresión', async () => {
  await imprimirPagina();
  assert.equal(impresiones, 1);
});
