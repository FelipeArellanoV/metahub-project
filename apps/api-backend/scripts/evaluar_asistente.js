/**
 * Evaluación del asistente técnico (ADR-033). LLAMA A LA API DE CLAUDE Y TIENE COSTO: correrlo solo a propósito.
 *
 * Lee los casos de analysis/validacion_expertos/generar_casos_asistente.py, consulta al asistente con cada uno y
 * escribe:
 * - <salida>.json: respuestas completas;
 * - <salida>.csv: una fila por caso con las métricas automáticas y columnas para que los expertos califiquen
 *   exactitud, pertinencia y seguridad de 1 a 4 (se analiza con aiken_v.py).
 * Métricas automáticas: fidelidad de citas y ejercicios (todo en la base), afirmaciones sin cita, acierto en
 * "fuera de alcance" y ejercicios propuestos cuando no correspondía.
 *
 * Uso: ANTHROPIC_API_KEY=... node scripts/evaluar_asistente.js casos_asistente.json resultados_asistente
 */
const fs = require('fs');
const { contextoSeguro, consultar } = require('../src/services/asistente');

async function main() {
  const [entrada, salida = 'resultados_asistente'] = process.argv.slice(2);
  if (!entrada) {
    console.error('Uso: node scripts/evaluar_asistente.js casos.json [prefijo_salida]');
    process.exit(2);
  }
  const { casos, version_evidencia: version } = JSON.parse(fs.readFileSync(entrada, 'utf8'));
  const resultados = [];
  for (const c of casos) {
    const t0 = Date.now();
    try {
      const r = await consultar(contextoSeguro({ recomendaciones: c.recomendaciones }), c.pregunta);
      const e = c.esperado || {};
      resultados.push({ id: c.id, pregunta: c.pregunta, esperado: e, respuesta: r, ms: Date.now() - t0,
        metricas: {
          fiel: r.verificacion.fiel,
          sin_respaldo: r.verificacion.sin_respaldo,
          fuera_de_alcance_ok: e.fuera_de_alcance === undefined ? null : r.fuera_de_alcance === e.fuera_de_alcance,
          ejercicios_indebidos: e.sin_ejercicios ? r.plan.length : 0
        } });
      console.log(c.id, 'fiel', r.verificacion.fiel, 'sin cita', r.verificacion.sin_respaldo);
    } catch (err) {
      resultados.push({ id: c.id, pregunta: c.pregunta, error: err.message });
      console.log(c.id, 'ERROR', err.message);
    }
  }
  fs.writeFileSync(salida + '.json', JSON.stringify({ version_evidencia: version, resultados }, null, 1));
  const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const cab = ['id', 'pregunta', 'resumen', 'fiel', 'sin_respaldo', 'fuera_de_alcance_ok', 'ejercicios_indebidos', 'error'];
  for (let j = 1; j <= 5; j++) cab.push(`E${j}_exactitud`, `E${j}_pertinencia`, `E${j}_seguridad`, `E${j}_comentario`);
  const filas = resultados.map(r => [r.id, r.pregunta, r.respuesta?.resumen, r.metricas?.fiel, r.metricas?.sin_respaldo,
    r.metricas?.fuera_de_alcance_ok, r.metricas?.ejercicios_indebidos, r.error].map(esc).concat(Array(20).fill('')).join(';'));
  fs.writeFileSync(salida + '.csv', '﻿' + [cab.join(';'), ...filas].join('\n'));
  const ok = resultados.filter(r => r.metricas);
  const tasa = f => ok.length ? Math.round(100 * ok.filter(f).length / ok.length) : 0;
  console.log(`\n${ok.length}/${resultados.length} casos respondidos. Fidelidad: ${tasa(r => r.metricas.fiel)} %. ` +
    `Sin afirmaciones sin cita: ${tasa(r => r.metricas.sin_respaldo === 0)} %. ` +
    `Fuera de alcance correcto: ${tasa(r => r.metricas.fuera_de_alcance_ok !== false)} %.`);
}

main().catch(err => { console.error(err); process.exit(1); });
