// Imprimir o guardar como PDF. En el navegador abre su diálogo de impresión. En la app Android, window.print() no
// hace nada dentro del WebView, así que se usa el servicio de impresión de Android (plugin nativo «Imprimir»,
// ImprimirPlugin.java), que también ofrece «Guardar como PDF». Ambos usan los mismos estilos @media print.
import {registerPlugin} from '@capacitor/core';
import {esAppNativa} from './conexion.js';

const Imprimir = registerPlugin('Imprimir');

export async function imprimirPagina(titulo = document.title) {
  if (esAppNativa()) {
    await Imprimir.imprimir({titulo});
    return;
  }
  window.print();
}
