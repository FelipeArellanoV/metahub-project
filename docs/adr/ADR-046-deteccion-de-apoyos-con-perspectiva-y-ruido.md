# ADR-046: detección de apoyos con perspectiva, suelo inclinado y ruido medido

- **Estado:** aceptado (2026-12-02)
- **Relacionado:** ADR-023 (cinemática por evento), ADR-029 (IC de los pasos), ADR-032 (huecos breves), ADR-044 (precisión medida e IC).

## Contexto
El video `VID-20261201-WA0034_1.mp4` es el sprint de una escolar en cámara lenta, reenviado por WhatsApp: el archivo perdió el dato de cámara lenta. Es la mejor toma recibida: cámara fija y lateral, la atleta completa durante 7 s, 99 % de detección y ±3,7° por cuadro.

Aun indicando el factor ×4, la app detectaba **un contacto cada 0,44 s** en vez de uno cada ~0,22 s. Calculaba entonces 2,2 pasos/s y lo trataba como un trote. El diagnóstico cuadro a cuadro mostró tres causas:

1. **El pie lejano apoya más arriba en la imagen.**
   - Con la cámara sobre la altura de la cadera, el pie lejano toca el suelo en un punto más alejado, que en la imagen queda 6–8 % del largo de pierna más arriba.
   - El suelo por apoyo alternaba entre 406, 398, 402, 400 y 406 px.
   - Con un único nivel de suelo y una tolerancia de 3 % (≈3 px), **se perdían todos los apoyos de una pierna**.
   - Reproducido en el corredor sintético: con ese desfase y la regla anterior se detectan 8 de 17 contactos.
2. **Ruido y rodado del pie dentro del apoyo.** El punto más bajo del pie varía ±4 px durante un mismo apoyo, porque rueda del talón a la punta y por el error del detector. Exigir un tramo continuo bajo una tolerancia de 3 px partía el apoyo, y el «contacto» quedaba con el pie ya detrás de la cadera.
3. **`MIN_APOYO_S` estaba definido pero no se aplicaba.** Al ampliar la tolerancia aparecían falsos apoyos de 1–3 cuadros: el pie rozando el suelo en el vuelo. Con ellos, el clip 145214, un trote ya medido a ~2,9 pasos/s, pasaba a 4,4 pasos/s.

Además, la frecuencia de paso no tenía control de incertidumbre. En un video de 30 c/s, con 3 intervalos (±1 cuadro por contacto, ±15 % por paso), se declaraba «alteración».

## Decisión
1. **Pendiente del suelo** (`_quitar_pendiente_del_suelo`). Antes de estimar el suelo se resta la tendencia lineal de la envolvente inferior de los pies. Es una recta robusta ajustada a la mitad más baja de los puntos, en 3 iteraciones. Con suelo horizontal no cambia nada.
2. **Apoyos en dos etapas.**
   - Primero se buscan los tramos de apoyo con una tolerancia amplia (`TOL_SUELO_AMPLIA` = 16 % del largo de pierna). Los tramos se separan, como antes, por el salto hacia adelante del pie más bajo.
   - El 16 % sale de lo medido: 6–8 % en el video de WhatsApp y 12–17 % en `test3v.mp4`, con la cancha vista desde más arriba.
   - Se comparó 12 / 16 / 20 / 25 % en los 23 videos: 16 % recupera contactos reales (`teso` ×4 pasa a pasos regulares; 405, 408 y 409 suben de 4–7 a 5–8 contactos) sin agregar falsos ni cambiar el video de WhatsApp ni el 145214.
   - Luego, en cada tramo, contacto y despegue son el **primer y el último cuadro** en que el pie queda cerca del suelo **de ese apoyo** (su propio máximo de y).
   - Así cada pierna se mide contra su propio suelo, sin suponer que ambos apoyan a la misma altura en la imagen.
3. **Tolerancia del refinamiento según el ruido medido:** máx(3 % del largo de pierna, 2,5 · σ). σ es el ruido de los puntos medido en el video (ADR-044).
4. **Apoyo mínimo de 0,06 s**, contando la resolución de un cuadro. El mínimo publicado en velocistas adultos es 0,087 s (Miyashiro et al., 2019), y los escolares apoyan más tiempo. A 30 c/s, un apoyo de 2 cuadros (0,067 s) sigue contando.
5. **Incertidumbre de la frecuencia de paso.** Se le aplica la regla de ADR-044: si el ancho del IC 95 % de la frecuencia por paso supera ±2 DE de la referencia (±0,44 pasos/s), no se califica.
   - Ese IC no está centrado en la media global (1 / tiempo de paso medio), así que no se usa para la regla de ADR-029.

### Alternativa probada y descartada: «pie quieto»
Con cámara fija, el pie apoyado no se desplaza en horizontal. Se probó definir el apoyo como el tramo más largo en que el pie más bajo queda quieto en x.

Se descartó por tres razones:
- rompió 6 pruebas del corredor sintético, que equivale a una cámara que sigue al atleta;
- con la cámara de `tst2` inventó pasos «regulares» de 4,7 pasos/s;
- cambió de forma impredecible el video de WhatsApp.

Un criterio que depende de que la cámara esté fija da resultados falsos cuando no lo está, y eso es peor que perder un contacto.

## Resultado
| Video | Antes | Ahora |
|---|---|---|
| WhatsApp, sprint escolar en cámara lenta (×4) | 4 contactos cada 0,44 s; «trote» de 2,2 pasos/s; descriptivo | 6 contactos cada ~0,22 s, regulares (CV 12 %), 4,6 pasos/s y apoyos de 0,10 s. **Nivel técnico**, IPT 59,3 (IC 56,4–61,0). Falla confirmada: recobro con la rodilla a 80° (IC 76–84°; referencia 31,6 ± 5,6°). Ejercicios: talón al glúteo dinámico y skipping A sobre vallas bajas |
| 20261127_145214 (trote, 59 c/s) | 3 contactos, 2,65 pasos/s | 4 contactos (recupera uno real), 3,07 pasos/s; sigue sin compararse |
| test 4/1000108586 (escolar, 30 c/s) | descriptivo | básico: recobro de 55°, 60° y 56° (coherente) → falla confirmada; la frecuencia (3 intervalos) pasa a aspecto a revisar |
| Resto de los 17 videos | — | sin fallas nuevas; siguen limitados por pocos pasos, trotes o cámara en movimiento |

## Límites
- Con la cámara lenta perdida (WhatsApp), el factor lo indica el entrenador. En este video se descartó ×8 por velocidad (unos 12 m/s, imposible), suponiendo una estatura de ~1,5 m; ×4 da unos 6 m/s.
- La referencia es de velocistas adultos varones. Si se registra la edad, la app agrega la nota de población a cada hallazgo.
- La diferencia entre piernas («simetría») de este video, −17° en la rodilla al contacto con 2–3 pasos por pierna, puede deberse a la perspectiva del pie lejano. ADR-033 ya indica que la asimetría no tiene respaldo como falla.

## Pruebas
`test_cinematica_eventos.py`:
- pie lejano 7 % más arriba (se verificó que la regla anterior detecta 8 de 17 contactos);
- suelo inclinado 40 px/s;
- apoyos más cortos que el mínimo.

`test_precision_medida.py`: frecuencia con pasos muy variables. En total, cv 140.
