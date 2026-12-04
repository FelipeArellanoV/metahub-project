# ADR-049: modelo de pose "full" en lugar del "lite"

- **Estado:** aceptado, provisional hasta repetir el error del método frente a Kinovea (2026-12-03).
- **Reemplaza en parte:** ADR-032, que dejó el "lite" porque el error del método se había medido con él.
- **Relacionado:** ADR-044 (precisión medida en cada video), ADR-048 (sprint escolar y tramo completo).

## Contexto
La app usaba `pose_landmarker_lite`, el modelo más liviano de MediaPipe. En los videos del piloto comprimidos por WhatsApp (720p), ese modelo perdía contactos del pie: 1-2 pasos medidos de los 4 seguidos que se exigen. También tenía un ruido alto en los ángulos, de hasta ±11,7° en WA0038.

Se compararon los tres modelos ("lite", "full" y "heavy") con 13 videos reales, con el código del ADR-048 y las mismas exigencias de calidad:

| | lite | **full** | heavy |
|---|---|---|---|
| Videos con IPT | 6 | **8** | 4 |
| Trotes de control rechazados | 2/2 | 2/2 | 2/2 |
| Precisión medida (ADR-044), rango | ±2,1–11,7° | **±2,0–3,8°** | ±1,4–5,9° |
| Variables comparables por IPT | 2–5 | **2–7** | 2–3 |
| Tiempo por video | 13–30 s | 14–40 s | 23–50 s |

- **El ruido medido del "full" fue menor que el del "lite" en los 13 videos, sin excepción.** Por ejemplo, WA0038 bajó de ±11,7° a ±2,3° y WA0036 de ±5,8° a ±2,7°.
- El "heavy" perdió contactos en la mitad de los videos.

## Decisión
- El modelo por defecto pasa a ser **`pose_landmarker_full.task`** (float16, repositorio oficial de MediaPipe; SHA-256 `4eaa5eb7…cec4ad`).
- La variable `POSE_MODEL` permite volver al "lite" sin reconstruir la imagen.
- Cada análisis guarda **`video_info.modelo_pose`**.
- **El criterio de elección es el ruido medido, no la cantidad de IPT.**

## Consecuencias
- **Los IPT con "full" no son comparables con los del "lite".** En el mismo video, el "full" da 10-15 puntos más:

  | Video | lite | full |
  |---|---|---|
  | IMG_1741 | 59,5 | 74,2 |
  | ttts | 59,3 | 69,8 |
  | WA0031 | 77,6 | 86,7 |

  Para el seguimiento en el tiempo, todas las sesiones de un atleta deben analizarse con el mismo modelo. Las sesiones anteriores se reanalizan con «Reanalizar», y `modelo_pose` permite detectar las que faltan.
- **Videos que pierden el IPT con el "full":**
  - teso: sus apoyos quedan irregulares;
  - WA0040: le queda 1 variable comparable.
- **El error del método frente a Kinovea (`ERROR_METODO_PILOTO_GRADOS`, ADR-032) se midió con el "lite".** Hay que repetirlo con el "full" siguiendo el PROTOCOLO_VALIDACION antes de usar los IPT en la evaluación de la tesis. Menor ruido no prueba menor sesgo.
- **El clip de muestra de las pruebas de integración tiene los pies fuera del cuadro.**
  - El "full" descarta esos tobillos (visibilidad de 0,25 a 0,50).
  - El "lite" los ubicaba en el borde con una visibilidad de 0,74.
  - Por eso esas pruebas fijan el "lite": verifican la tubería, no el modelo.
