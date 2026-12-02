# ADR-047: detección de cámara lenta no indicada

- **Estado:** aceptado (2026-12-02)
- **Relacionado:** ADR-023 (factor de cámara lenta), ADR-037 (lectura del metadato `com.android.capture.fps`), ADR-046 (detección de apoyos).

## Contexto
Los celulares guardan la cámara lenta (120 o 240 c/s) en un archivo de 30 c/s y anotan la velocidad de captura en el MP4. Al reenviar el video por WhatsApp, ese dato se borra.

Si el entrenador no indica el factor, la app analiza a una atleta en sprint como si se moviera 4 veces más lento:
- los pasos salen mal;
- el ritmo parece de trote o de caminata;
- en el peor caso aparecen «aspectos a revisar» construidos con tiempos equivocados. Con `ttsta.mp4` a ×1 se mostraba una frecuencia de 5,9 pasos/s.

La única defensa existente (`revisar_con_frecuencia`) dependía de la frecuencia de los pasos detectados, que con el factor equivocado sale mal.

**Medición en los 23 videos reales disponibles:**

| | Paso (autocorrelación de las rodillas, tiempo del archivo) | Avance de la cadera |
|---|---|---|
| Tiempo real, cámara fija | 0,26–0,51 s | 2,7–5,4 alturas de cuerpo/s |
| Tiempo real, cámara que sigue al corredor (`tst2`) | 0,29–0,39 s | 0,1–0,7 alturas/s (por el paneo) |
| **Cámara lenta sin factor** (`teso.mp4`, `video test.mp4`, `ttsta.mp4`, WhatsApp, `test 4/494`) | **0,85–0,98 s** | **0,6–1,3 alturas/s** |

Caminar es un paso cada ~0,5–0,6 s. En un video de carrera, un «paso» más lento que eso no puede ser tiempo real.

## Decisión
`camara_lenta.sospechar_camara_lenta`, solo con ×1 y sin metadato de captura.

1. **Ritmo del movimiento sin usar los pasos detectados.**
   - Periodo de paso: primer pico de la autocorrelación de la suma de ambas rodillas (sin rótulos: la suma se repite en cada paso).
   - Avance de la cadera: alturas de cuerpo por segundo, de la nariz al pie más bajo.
2. **Sospecha** si el paso es de 0,65 s o más, con autocorrelación ≥ 0,25, y la cadera avanza menos de 2 alturas/s.
   - El periodo es el criterio principal: separa también la cámara que sigue al corredor, que tiene avance bajo pero paso normal.
3. **Factor probable:** el más cercano entre ×2, ×4 y ×8 al cociente entre el paso medido y el de un sprint escolar típico (0,23 s).
4. **Con sospecha:**
   - todas las variables quedan `no_comparable` con el motivo (`retirar_comparaciones`); no hay IPT, hallazgos ni aspectos a revisar;
   - el nivel lo explica y lo primero en «para mejorar» es subir de nuevo el video indicando el factor;
   - `verificacion_factor` lleva la sospecha y la advertencia.
5. **El factor NO se aplica solo.** Acelerar o frenar un video no cambia cómo se ve, solo cuánto dura. Se confirmó con la ambigüedad ×2 / ×4 del video de WhatsApp: ambos dan movimientos coherentes, solo cambia la velocidad absoluta, y eso exige suponer una estatura. Lo confirma el entrenador.

6. **Confirmar y reanalizar con un clic.** Cuando hay sospecha, la ficha «Qué se pudo medir» ofrece elegir el factor (×2, ×4 u ×8; viene marcado el sugerido) y **reanalizar el mismo video** sin volver a subirlo.
   - `POST /api/videos/:sesión/analyze-pose` acepta `factor_camara_lenta`, validado contra los factores permitidos y con el mismo control de acceso que el reanálisis.
   - No se puede cambiar mientras el video está en cola o analizándose (409), para que el resultado guardado nunca corresponda a un factor distinto del registrado.
   - La sesión se actualiza sola al terminar (tiempo real, ADR-040).

Además, en ADR-046 el suelo de cada apoyo pasa a ser el percentil 90 de su altura y no el máximo. En `video test.mp4` un solo cuadro con un salto del detector reducía un apoyo a ese cuadro.

## Resultado (23 videos)
- **Marcados:** los 5 de cámara lenta sin factor, todos con ×4 sugerido. **Sin falsos positivos:** ningún video en tiempo real, tampoco los de `tst2`.
- **Con ×4 indicado:**
  - WhatsApp: nivel técnico (IPT 59,2; falla de recobro confirmada).
  - `teso.mp4`, `video test.mp4` y `ttsta.mp4`: siguen descriptivos por razones reales: menos de 3 pasos completos, atleta muy chico o resolución de 414 px.
- **Se descubrió que 5 de los videos de prueba de días anteriores estaban en cámara lenta.** Eso explica parte de los rechazos de esas pruebas.

## Límites
- Un trote muy lento real (paso de más de 0,65 s) se marcaría como sospechoso. En ese caso la app pide confirmar el factor y no inventa nada.
- La sugerencia supone un sprint escolar (paso de 0,23 s). Para un adulto rápido el factor podría ser mayor.
- Necesita 2 s de movimiento con ambas piernas visibles.

## Pruebas
`test_camara_lenta.py`:
- corredor sintético frenado ×4 (sospecha, sugiere ×4);
- tiempo real (sin sospecha);
- factor indicado o metadato presente (no se revisa);
- con sospecha, sin comparación ni aspectos y con el consejo de subir con el factor.

En total, cv 144. API: `tests/video-pipeline.test.js` (factor confirmado → reanálisis con ese factor; factor no permitido → 400; video en cola → 409). Frontend: lectura de la sospecha.
