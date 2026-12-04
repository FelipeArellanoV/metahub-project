# ADR-050: IPT de la jornada (pasadas del mismo día con un modelo de dos niveles)

- **Estado:** aceptado (2026-12-03). Debe quedar fijado en el PROTOCOLO_VALIDACION v2 antes de la jornada de validación.
- **Relacionado:** ADR-023 (comparación con la referencia), ADR-044 (precisión por video), ADR-048 (sprint escolar), ADR-049 (modelo "full").

## Contexto
Un video aporta 3-6 pasos. Con tan pocos, el IC 95 % de muchas variables es más ancho que ±2 DE de la referencia (regla del ADR-044) y la variable queda «no comparable». Por eso varios IPT se sostenían en 2-3 variables.

Antes de llegar aquí se probaron y **descartaron** cuatro alternativas, con los mismos 13 videos:

| Alternativa | Resultado |
|---|---|
| DE agrupada entre videos | Menos variables comparables en 6 de 9 videos |
| Margen calculado por pierna | Gana en 2 videos, pierde en 4 |
| Filtro Butterworth en todos los puntos | Se pierden contactos del pie |
| Filtro solo en cadera y rodilla | Pierde 2 IPT y baja las variables |

La variación entre pasos es real (del paso y de la proyección 2D), no ruido del detector que se pueda limpiar. Relajar la regla del IC no es aceptable. Lo que sí es legítimo es **tener más pasos por estimación**. La práctica habitual en biomecánica es registrar varias pasadas por sujeto y condición y reportar su promedio.

## Decisión
1. **Unidad de seguimiento: la jornada.** Es el conjunto de sesiones analizadas de un atleta en el mismo día local (America/Santiago). Cada sesión conserva su propio análisis e IPT.
2. **Modelo de dos niveles** (pasos dentro de pasadas, ANOVA anidado de un factor), en `jornada.combinar_variable`:
   - media = media de todos los pasos;
   - si el cuadrado medio entre pasadas supera al de dentro, el error sale del cuadrado medio **entre pasadas**, con k−1 gl;
   - si no, sale del de **dentro**, con N−k gl.

   Pasadas que no concuerdan **agrandan** el margen: el método no inventa precisión.
3. **Misma comparación, mismo IPT y mismo motor de fallas y ejercicios** que una pasada (`comparar_con_referencia`, `calculate_ipt_referenciado`, `generar_recomendaciones`). La tolerancia de precisión es la de la pasada menos precisa.
4. **Reglas fijas de inclusión** (no se eligen pasadas según su resultado):
   - entran **todas** las pasadas válidas: sprint, apoyos regulares, sin fallas de calidad y sin sospecha de cámara lenta no indicada;
   - solo pasadas analizadas con el mismo modelo de pose que la más reciente del día;
   - un mismo archivo (SHA-256) cuenta una vez;
   - se necesitan al menos 2 pasadas válidas.

   Las excluidas se muestran con su motivo.
5. **Consistencia de fallas:** cada falla de la jornada informa en cuántas pasadas su media está a más de 2 DE de la referencia hacia el mismo lado, y en cuántas quedó confirmada por sí sola. Ejemplo real: en A12 las 4 pasadas tienen el pie al despegue en 42-56 (referencia 72,4 ± 3,9), pero cada una quedaba «no comparable» por su IC ancho; la jornada lo confirma (4 de 4 en la misma dirección, 0 confirmadas por sí solas). El plan de ejercicios del informe al entrenador se apoya en la jornada; el entrenador revisa antes de asignar.
6. **Validación sin cambios:**
   - la exactitud frente a Kinovea se mide por paso;
   - la repetibilidad (test-retest), con el IPT de cada pasada.

   La jornada no mide nada nuevo: hereda la validación de los pasos.

Se calcula al consultar (`GET /api/videos/jornadas?athleteId=`, servicio `POST /api/cv/jornada`). No se guarda: siempre refleja los análisis vigentes.

Además, se corrige que el resumen guardado no conservaba `video_info.modelo_pose` (ADR-049).

## Resultado con datos reales (2026-12-03)
| Atleta | Pasadas | Por pasada | Jornada |
|---|---|---|---|
| 9 (IMG_1744-1750, ×4) | 4 | IPT 80,8-83,2 con 3-5 variables | **IPT 86,8 con 8 de 9 variables, 18 pasos** |
| 7 | 33 y 44 son el mismo archivo; 38 | 1-2 variables | IPT 93,9 con 2 variables. Sin la regla del duplicado daba 7 variables, una precisión falsa. |
| 8 | 5 | sin IPT | Sin jornada: 4 pasadas excluidas (apoyos irregulares; IMG_1741 subido sin ×4) |
| 10 | 2 | 1 con IPT | Sin jornada: 1 válida |

Con los videos de WhatsApp agrupados por ropa (hipótesis, sin confirmar):
- las pasadas que concuerdan suben de 2-5 a 5-7 variables;
- las que no concuerdan no ganan, lo cual es correcto;
- las dos fallas que aparecían en una sola pasada no se confirmaron en la jornada.

## Limitaciones
- **"Mismo día" se asume como mismo montaje de cámara.** El protocolo debe pedir la cámara fija durante la jornada. Si se mueve, el modelo de dos niveles lo refleja como mayor margen, pero no lo detecta como tal.
- **Las pasadas no se ponderan por su calidad.** Una pasada con más pasos pesa más, por su n.
- **El IPT de jornada y el de pasada no son intercambiables** en el seguimiento: hay que comparar jornadas con jornadas.

## Pruebas
- `apps/cv-service/test_jornada.py`: intervalo que se estrecha o se agranda; t conservador; motivos de exclusión; trote excluido; mínimo de 2 pasadas; consistencia de fallas; video duplicado.
- `apps/api-backend/tests/jornada.test.js`: día local de Chile; no mezclar modelos; sesiones sin pasos.
- `apps/frontend/tests/jornada.test.mjs`: conteo de variables evaluables (sin las que en menores son dato).
