# Validación de consistencia con videos reales (02-12-2026)

**Alcance:** consistencia interna de VeloPist con los videos reales disponibles: duplicados, detección de cámara lenta, repetibilidad y efecto de la compresión de WhatsApp.

**No es una validación de exactitud.** No compara con una medición de referencia (Kinovea). Esa validación sigue pendiente (`docs/PROTOCOLO_VALIDACION.md`).

**Condiciones:**
- Versión del análisis: commit `ab50019` más los textos de la revisión de lanzamiento.
- Los videos son de escolares. Se procesaron con el mismo servicio que usa la app (`/api/cv/process-video`, parámetros de la cola), **sin guardarlos en la base de datos**.
- Este documento solo reporta medidas agregadas, sin imágenes.
- **El algoritmo no se ajustó con estos videos.** Ajustar el detector con los mismos videos con que se valida invalidaría la validación; las limitaciones encontradas quedan registradas abajo.

## 1. Archivos

9 archivos, 7 videos distintos (huella SHA-256):

| Archivo | Video | Formato | Observación |
|---|---|---|---|
| `VID-20261201-WA0034_1.mp4` = `ttts.mp4` | A | 1280×720, 30 c/s, 12,2 s | Mismo archivo |
| `tsn.mp4` | B | 900×540, 30 c/s, 11,0 s | Otra alumna, mismo lugar que A |
| `teso.mp4` | C | 1280×720, 24 c/s, 12,0 s | |
| `ttsta.mp4` | D | 1280×414, 30 c/s, 12,0 s | Recortado (bajo el mínimo de 480 px) |
| `ttt.mp4` | E | 1280×720, 30 c/s, 5,4 s | |
| `1000108585 (2).mp4` = `test 4/1000108585` | F | 1280×720, 30 c/s, 3,2 s | Mismo archivo |
| `yesy.mp4` | G' | 848×478, 30 c/s, 4,6 s | **Compresión WhatsApp de `test 3/1000108405`** (diferencia de imagen 6,6; escenas distintas > 25) |
| `WhatsApp Video 2026-11-30 at 15.48.39.mp4` | H' | 848×478, 30 c/s, 4,5 s | **Compresión WhatsApp de `test 3/1000108409`** (diferencia de imagen 6,1) |

Ningún archivo conserva el metadato de cámara lenta (`com.android.capture.fps`).

## 2. Detección automática de cámara lenta (ADR-047)

Análisis sin indicar el factor (×1), como haría un entrenador que no lo sabe:

| Video | ¿Cámara lenta? | Detectado | Paso medido (archivo) | Factor sugerido |
|---|---|---|---|---|
| A | Sí (confirmado por el usuario, 1/4) | **Sí** | 0,89 s | ×4 |
| B | Sí | **Sí** | 0,99 s | ×4 |
| C | Sí | **Sí** | 0,88 s | ×4 |
| D | Sí | **Sí** | 0,88 s | ×4 |
| E | Indicado 1/4, se comporta como ×2 (ver §5) | No (paso 0,46 s, bajo el umbral de 0,65 s) | — | — |
| F, G', H' y los originales de G' y H' | No | **No** | — | — |

**Resultado:** 9 de 9 decisiones correctas en los casos con el factor conocido. Ningún falso positivo. Con sospecha, la app no compara nada con la referencia y ofrece reanalizar con el factor sugerido.

## 3. Repetibilidad

El video A con ×4, analizado dos veces, dio **resultados idénticos**:
- 5 contactos;
- 4,57 pasos/s;
- IPT 59,3 (IC 56,7–60,6);
- la misma falla (rodilla mínima en el recobro).

Es lo esperable, porque el detector procesa cada cuadro de forma independiente y sin aleatoriedad.

## 4. Efecto de la compresión de WhatsApp (mismo video, dos versiones)

| Medida | 405 original → WhatsApp | 409 original → WhatsApp |
|---|---|---|
| Resolución | 1280×720 → 848×478 | 1280×720 → 848×478 |
| Precisión medida de la rodilla (DE por cuadro) | ±8,8° → ±13,0° | ±9,2° → ±11,1° |
| Detección del corredor | 95,6 % → 95,6 % | 95,1 % → 96,8 % |
| Contactos detectados | 5 → 4 | 8 → 6 |
| Frecuencia de paso | 4,09 → 3,92 pasos/s | 4,38 → 4,00 pasos/s |
| Inclinación del tronco (media) | 23,2° → 22,7° | 19,3° → 18,9° |
| Rodilla más estirada (p95) | 169,9° → 169,5° | 160,6° → 163,7° |
| Rodilla más doblada (p5) | 55,6° → 58,3° | 59,7° → 67,0° |
| Flexión máxima de cadera | 100,9° → 103,1° | 84,5° → 93,6° |
| Contactos presentes en ambas versiones | mismo instante (0 cuadros) | mismo instante o 1 cuadro (≤ 0,03 s) |

**Lectura:**
- La compresión **empeora la precisión medida** (+2 a +4° por cuadro) y **hace perder contactos** (1 o 2 de 5–8). Por eso la guía de la app pide enviar el archivo original o como documento.
- **Las medidas promedio del tramo se mantienen** dentro de la precisión medida: tronco ±0,5°, extensión máxima de rodilla ≤ 3°.
- **Las medidas de extremos de la articulación** varían hasta 7–9°, dentro del ±9–11° por cuadro informado.
- Los contactos que se detectan en ambas versiones coinciden en el tiempo. La compresión no desplaza los eventos; hace que algunos no se detecten.

## 5. Resultado del análisis completo por video (factor correcto)

| Video | Factor | Contactos | Pasos/s | Regular | Nivel | IPT | Falla confirmada |
|---|---|---|---|---|---|---|---|
| A | ×4 | 5 | 4,57 | Sí | **Técnico** | **59,3** (56,7–60,6) | Rodilla en el recobro (79°; referencia 31,6 ± 5,6°) |
| C | ×4 | 5 | 4,04 | Sí | **Técnico** | **65,9** (62,8–68,4) | Muslo libre al contacto (−32°; referencia 4,1 ± 8,6°) |
| B | ×4 | 4 | 3,69 | No | Descriptivo | — | — |
| D | ×4 | 5 | 4,01 | No | Descriptivo | — | Además, resolución insuficiente |
| E | ×2 | 4 | 3,88 | No | Descriptivo | — | — |
| E | ×4 | 3 | 3,88 | No | Descriptivo | — | Con ×4 un paso duraría 0,115 s (8,7 pasos/s): imposible |
| F, G', H' (y originales) | ×1 | 4–8 | 3,9–4,4 | Variable | Descriptivo | — | Variación entre pasos mayor que 2 DE de la referencia |

**Sobre E (`ttt.mp4`):** el usuario indica que se grabó a 1/4, pero en el archivo un paso dura 14 cuadros (0,46 s); con ×4 serían 8,7 pasos/s, sobre el máximo humano (~5,5). El archivo pudo exportarse o recortarse a otra velocidad. Pendiente confirmar con la prueba de la pelota (soltarla desde 1,25 m: 0,5 s reales = 2 s en el video si es ×4).

## 6. Limitaciones encontradas (no corregidas, a propósito)

1. **Contacto perdido por el refinamiento (video B).** Un contacto real cerca de 0,97 s queda fijado cuando el pie ya está detrás de la cadera y se descarta. El esqueleto ve ambas piernas solo en 160 de 329 cuadros. Al faltar ese contacto no hay 4 seguidos y el nivel baja a descriptivo. Se revisará con videos nuevos, no con estos.
2. **Pocos videos llegan al IPT:** 2 de 7, ambos en cámara lenta, con la atleta 2 s o más en cuadro. Los de 30 c/s y 3–5 s quedan en descriptivo por variación entre pasos.
3. **La referencia es de velocistas adultos varones.** Las fallas detectadas en escolares (recobro, muslo libre) pueden deberse a la edad y la velocidad. La app lo advierte cuando se registra la edad.
4. **La exactitud absoluta sigue sin medirse:** falta la comparación con Kinovea.

## 7. Prueba dentro de la app (flujo completo)
Se subieron a la app local **14 videos distintos** (21 archivos; 7 eran copias), como lo haría un entrenador:
- en una ficha temporal, con la edad aproximada de 13 años;
- sin indicar el factor de cámara lenta;
- con la cola de análisis;
- y, cuando la app sospechó cámara lenta, con el reanálisis «Reanalizar con ×4» de la API.

| Video | Cámara lenta detectada | Factor final | Contactos | Pasos/s | Nivel | IPT |
|---|---|---|---|---|---|---|
| `teso` | Sí (×4) | ×4 | 5 | 4,04 | **Técnico** | **65,9** (falla: muslo libre al contacto; ejercicios: marcha A, skipping A con vallas) |
| `ttsta_qDDTzoM9` (nuevo) | Sí (×4) | ×4 | 5 | 4,14 | Técnico | — (solo 1 variable comparable; el IPT exige 2) |
| `tsn` | Sí (×4) | ×4 | 4 | 3,69 | Descriptivo | — (contacto perdido, §6.1) |
| `ttsta` | Sí (×4) | ×4 | 5 | 4,01 | Descriptivo | — (resolución 414 px) |
| `1000108494` | Sí (×4) | ×1 (no se reanalizó) | 8 | 2,88 | Descriptivo | — (resolución 210 px) |
| `testv` (nuevo) | No | ×1 | 7 | 2,34 | Descriptivo | — (ritmo de trote; podría ser ×2 no detectado: el umbral de sospecha es un paso de 0,65 s) |
| `1000108406` | No | ×1 | 5 | 5,00 | Descriptivo | — (variación entre pasos) |
| `1000108586` | No | ×1 | 7 | 4,00 | Descriptivo | — |
| `1000108407`, `1000108585`, `1000108495`, `test2v`, `yesy`, `WhatsApp 15.48.39` | No | ×1 | 3–6 | 2,3–4,3 | Descriptivo | — |

**Observaciones:**
- Los 14 videos pasaron por la cola y quedaron guardados con su análisis. El reanálisis con factor funcionó en los 4 casos en que se pidió.
- **Rendimiento:** `1000108494` (franja de 1280×210, búsqueda en mosaico) tardó **38 min** en la cola, contra 76 s en una llamada directa días antes. En ese momento el computador tenía 1,8 GB libres de 15,6 GB. **El servidor de producción debe tener memoria holgada:** se recomiendan 8 GB o más, con 4 GB para el servicio de visión.

## 8. Conclusión

- La app es **consistente**: repite exactamente sus resultados y distingue cámara lenta de tiempo real sin errores en estos videos.
- Es **robusta a la compresión en las medidas promedio**, aunque la compresión le hace perder contactos y precisión.
- Con un video en cámara lenta, con la atleta 2 s o más en cuadro, entrega el **análisis técnico completo** en 2 de los 3 videos que cumplen esas condiciones (A y C). El tercero (B) quedó en descriptivo por un contacto perdido (§6.1).
- Lo que falta para hablar de exactitud es la comparación con Kinovea.
