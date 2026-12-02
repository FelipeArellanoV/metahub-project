# ADR-045: búsqueda en mosaico del corredor y zoom para videos apaisados

- **Estado:** aceptado (2026-12-02)
- **Relacionado:** ADR-032 (detección en 4K y recorte), ADR-036 (tramo del corredor y zoom), ADR-037 (varias personas), ADR-044 (precisión medida).

## Contexto
Se probaron los 17 videos que entregó el usuario. Dos dieron **0 % de detección** aunque el corredor se ve con claridad:

- **`test 3/1000108408`** (720p, cancha del colegio, 3 personas): el corredor ocupa ~10 % del alto.
- **`test 4/1000108494`** (1280×210, una franja horizontal): el corredor mide ~70 px.

**Causa.** El detector de MediaPipe trabaja con una imagen cuadrada pequeña.
- Un atleta de ~70 px en un cuadro de 1280 px de ancho queda en unos pocos píxeles: no se detecta en ningún cuadro.
- La planificación de ADR-036 busca en el cuadro completo, así que sin detecciones no hay pista, ni tramo, ni zoom. El zoom existía, pero nunca se activaba.
- En la franja había un segundo problema: el recorte del zoom conservaba la proporción del cuadro (otra franja de 6:1) y la regla «atleta chico» medía contra los 210 px de alto. Por ambos lados, el detector seguía viendo al atleta igual de chico.

## Decisión
1. **Búsqueda en mosaico, solo como respaldo** (`main.planificar_en_mosaico`, `zoom_corredor.mosaico`).
   - Se activa cuando la planificación en el cuadro completo no encuentra a ningún corredor.
   - Repite la búsqueda a 10 c/s sobre piezas cuadradas superpuestas al 50 %. El lado es la mitad del lado corto del cuadro, con mínimo 160 px.
   - Cada detección se lleva de vuelta al cuadro completo. Una persona vista en dos piezas se fusiona (cadera a menos de media altura de cuerpo).
   - Las detecciones pasan por las mismas pistas de ADR-036: se elige como corredor al que más se desplaza, no a las personas quietas.
   - El resultado queda en `tramo_corredor.busqueda = "mosaico"` y la app lo avisa.
2. **El recorte del zoom no es más apaisado que 16:9.**
3. **El zoom se mide como lo ve el detector.**
   - La ampliación es el lado mayor del cuadro dividido por el lado mayor del recorte.
   - La regla «atleta chico» (cuerpo bajo el 30 %) se evalúa, en cuadros más apaisados que 16:9, contra el alto de un 16:9 del mismo ancho.
   - En videos 16:9 o verticales el comportamiento no cambia.

El mosaico solo ayuda a **encontrar** al atleta. Los ángulos se siguen midiendo en cada cuadro, y el tamaño y la resolución se evalúan sobre el cuadro original.

## Resultado
| Video | Antes | Ahora |
|---|---|---|
| test 3/1000108408 | 0 % detección, no analizable | 100 % (106/106 cuadros del tramo), ±9,5° por cuadro; descriptivo: trote de 2,6 pasos/s con menos de 3 pasos completos |
| test 4/1000108494 | 0 % detección, no analizable | 97,8 % (265/271), zoom ×3,4, ±4,9° por cuadro; calidad insuficiente por **resolución** (210 px, mínimo 480) y trote de 2,6 pasos/s |
| teso.mp4, test 3/1000108409 | — | sin cambios (no usan el mosaico) |

**Costo:** el mosaico hace ~10–30 detecciones por cuadro planificado. La franja de 18,8 s tardó 76 s, frente a menos de 25 s de los demás videos. Es aceptable porque solo corre cuando la búsqueda normal falla, y queda lejos del límite de 10 min de la API (`CV_TIMEOUT_MS`).

## Límites
- Con el atleta bajo ~10 % del alto, encontrarlo no basta. En `test 3/1000108410` (10 % del alto, 0,7 s en cuadro) el detector lo pierde en más de la mitad de los cuadros, y el piso de tamaño de ADR-044 lo rechaza.
- El mosaico no agrega detalle: si la imagen es borrosa o de baja resolución, la precisión medida (ADR-044) lo refleja.

## Pruebas
`test_zoom_corredor.py`: cobertura del mosaico (720p y franja), fusión de duplicados, recorte ≤ 16:9 con zoom > 4 en una franja, zoom para un atleta de un tercio del alto de una franja y aviso en el resumen. En el frontend, el aviso de búsqueda en mosaico.
