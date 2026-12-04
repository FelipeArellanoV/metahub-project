# ADR-048: sprint escolar por velocidad, variables de talla como dato en menores y tramo completo del corredor

- **Estado:** aceptado con un valor provisional (2026-12-03). El corte de velocidad (punto 1) se debe calibrar con trotes de control.
- **Relacionado:** ADR-023 (comparación con la referencia), ADR-036 (tramo del corredor), ADR-037 (varias personas), ADR-045 (mosaico), ADR-047 (cámara lenta no indicada).

## Contexto
Con los videos del piloto (escolares de ~13 años), solo 2 de 38 daban IPT. Al revisarlos uno por uno, los que se perdían sin una causa de calidad tenían cuatro problemas de la app, no del video:

1. **Corte de sprint adulto.** Se exigía un ritmo de 3,5 pasos/s, porque el mínimo publicado en velocistas adultos es 4,17 (Miyashiro et al., 2019). Las escolares en sprint lanzado dan 3,0–3,4 pasos/s con pasos largos para su talla, así que la app las trataba como trote. Le pasaba, por ejemplo, a WA0040: 3,10 pasos/s y cadera a 8,8 largos de pierna/s.
2. **Frecuencia y tiempo de apoyo comparados con adultos.** En menores daban z ≈ −7 y aparecían como «alteración», cuando dependen de la talla, la edad y la velocidad, no de la técnica.
3. **Pista del corredor partida por una pose mal formada.** En `IMG_1741.mov` (sesión 32), una detección de 38 px de alto, en un cuerpo de 225 px, se coló en la pista. La velocidad se estimaba con la diferencia de extremo a extremo de las últimas 4 detecciones, así que la predicción se desvió y la pista se partió en tres. Se analizaba de 13,2 a 18,2 s, cuando la atleta estaba en cuadro de 12,4 a 19,2 s.
4. **Tramo corto con atleta pequeña.** En WA0031, la búsqueda en el cuadro completo la encontraba solo a ratos: el tramo era de 0,7 s y no tenía ningún contacto. El mosaico (ADR-045) solo se usaba cuando no había ningún plan.

Además, la cámara lenta no indicada (ADR-047) sugería ×8 en un video de iPhone a 120 c/s. Con ×8 salían apoyos de 0,07 s, que es imposible. La causa era que suponía un paso escolar de 0,23 s (4,3 pasos/s).

## Decisión
1. **Sprint por frecuencia o por velocidad** (`cinematica_eventos.evaluar_sprint`).
   - Se mantiene el corte de 3,5 pasos/s.
   - Se agrega una segunda vía: la cadera avanza al menos **6 largos de pierna por segundo** (`VEL_MIN_SPRINT_PIERNAS_S`, regresión lineal de la cadera sobre los cuadros del tramo).
   - Es una medida relativa a la pierna del propio atleta, así que no depende de su talla.
   - Con una cámara que sigue al atleta, la cadera casi no avanza en la imagen y esta vía no se activa. Por eso un error de cámara nunca convierte un trote en sprint.
   - `es_sprint` informa `velocidad_piernas_s` y el `criterio` usado.
2. **En menores, `frecuencia_paso_hz` y `tiempo_apoyo_s` se muestran como datos** (`no_comparable`, con el motivo explicado).
   - No entran en el IPT ni generan correcciones.
   - En adultos no cambia nada.
3. **Velocidad de la pista como mediana de los avances por cuadro** de las últimas 5 detecciones (`zoom_corredor.pistas`). Una sola pose basura ya no desvía la predicción.
4. **Mosaico como respaldo de un tramo corto.**
   - Si el tramo del cuadro completo dura menos de 1,2 s del archivo (`TRAMO_CORTO_S`), se planifica también en mosaico.
   - Se usa el mosaico solo si encuentra un tramo al menos 1,3 veces más largo (`MOSAICO_MEJORA_MIN`).
   - El mosaico solo cambia dónde se busca al atleta, no cómo se mide.
5. **Factor de cámara lenta sugerido** con un paso escolar típico de 0,30 s (3,3 pasos/s).

**No se baja ninguna exigencia de calidad.** Siguen iguales:
- 4 contactos seguidos y regulares, con un CV del paso de 15 % o menos;
- resolución mínima de 480 px en el lado corto;
- precisión medida por video (ADR-044);
- al menos 2 variables comparables.

## Resultado (38 videos reales, 2026-12-03)
| Video | Antes | Ahora | Variables en el IPT | Qué lo cambió |
|---|---|---|---|---|
| teso (×4) | 65,9 | 65,9 | 3 | Sin cambios (sprint por frecuencia) |
| ttts (×4) | 59,3 | 59,3 | 5 | Sin cambios |
| WA0040 | — | 73,6 técnico | 2 | Punto 1 (8,8 largos de pierna/s) |
| WA0046 | — | 78,1 básico | 2 | Punto 1 (8,5) |
| WA0031 | — | 77,6 técnico | 3 | Puntos 1 y 4 (tramo de 0,7 → 2,2 s) |
| IMG_1741 (×4) | — | 59,5 técnico | 2 | Puntos 1 y 3 (tramo de 5,0 → 7,7 s del archivo) |

**Controles negativos:**
- `c145214`, trote con cámara fija: 2,87 pasos/s y 5,2 largos de pierna/s. Sigue rechazado como trote.
- `c108108` sigue sin IPT.

**Bien rechazados:**
- 24 copias del zip de WhatsApp (624×352): resolución bajo 480 px, o apoyos perdidos por la compresión. Aunque ahora 5 tienen pasos regulares, la resolución impide medir los ángulos con la precisión exigida.
- Varias copias de WhatsApp en 720p, con 1-2 pasos medidos.

Para estos videos el camino son los **originales**, no relajar la exigencia.

## Limitaciones y pendientes
- **El corte de 6 largos de pierna/s es provisional.** Sale de 9 pasadas de sprint (6,7–10,8) y 1 trote (5,2), todas escolares.
  - Antes de usarlo en la evaluación de la tesis se deben grabar 5-10 trotes de control con cámara fija, de atletas distintas.
  - El corte debe quedar bajo el menor sprint y sobre el mayor trote. También falta una cita sobre la velocidad relativa al largo de la pierna.
- **IPT con el mínimo de 2 variables.** WA0040, WA0046 e IMG_1741 se sostienen en 2 variables comparables. Son válidos según la regla vigente, pero son los más frágiles. El informe debe decir cuántas variables usa cada IPT.
- **Interpretación en menores.** La referencia es de velocistas adultos, así que en un menor el IPT se lee como *distancia al patrón técnico adulto*, no como una nota de rendimiento.

## Pruebas
- `test_cinematica_eventos.py`:
  - `test_escolar_con_pasos_largos_es_sprint_por_velocidad`;
  - `test_escolar_trotando_con_camara_fija_sigue_sin_compararse`.
- `test_recomendaciones.py`: `test_en_menores_la_frecuencia_es_un_dato_y_no_una_falla`. Además, el test de frecuencia alta pasa a usar un adulto.
- `test_zoom_corredor.py`:
  - `test_una_pose_mal_formada_no_parte_la_pista_del_corredor` falla con el código anterior;
  - `test_duracion_del_tramo`.
