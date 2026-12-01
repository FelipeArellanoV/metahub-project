# ADR-036: tramo del corredor y zoom de búsqueda

- **Estado:** aceptado (2026-12-01)
- **Relacionado:** ADR-019 (calidad del video), ADR-023 (medición por paso), ADR-032 (detección robusta en video real).

## Contexto
El 30-11 se probaron 7 videos reales de escolares (`Desktop\test 3`: 720p, 30 cuadros/s, cámara fija y lejos). Ninguno se pudo analizar:
- El atleta ocupaba entre el 12 y el 22 % del alto del cuadro, y MediaPipe lo detectó en el 0 a 48 % de los cuadros.
- Los segundos con la pista vacía, antes y después de la pasada, contaban como «persona no detectada».
- En 3 videos había otros niños. Como el detector entrega una sola pose por cuadro, a veces medía a otra persona: en un video midió a un niño que caminaba adelante.

En una prueba manual, recortar el video al tramo del corredor y ampliar la zona del atleta subió la detección a 93–100 %.

## Decisión
Nuevo módulo `cv-service/zoom_corredor.py` (funciones puras, con pruebas) y dos pasadas en `main.py`:

1. **Pasada de planificación:** se detecta la pose a 30 cuadros/s o menos, con la detección de ADR-032.
   - Las detecciones se encadenan en pistas por continuidad horizontal y se predice la posición con la velocidad reciente. Puede haber varias pistas abiertas a la vez.
   - **El corredor es la pista que más se desplaza en horizontal**, con 5 detecciones como mínimo. Si no hay ninguna, se analiza todo el video como antes.
2. **Tramo:** solo se analiza desde la primera hasta la última detección del corredor, con 0,1 s de margen. Los porcentajes de detección y de cuadros válidos se calculan sobre ese tramo.
3. **Zoom de búsqueda:** si el cuerpo ocupa menos del 30 % del alto del cuadro, cada cuadro del tramo se estima primero en un recorte.
   - El recorte tiene tamaño y altura fijos, y sigue al corredor solo en horizontal. Así el cuerpo ocupa cerca del 38 % del recorte.
   - Los puntos se devuelven en coordenadas del cuadro completo.
   - Si el recorte falla, se usa la detección normal.
4. **Identidad:** una detección cuya cadera queda a más de 1,5 alturas de cuerpo de la posición esperada se descarta, porque corresponde a otra persona.
5. **Trazabilidad:** `video_info.tramo_corredor` informa inicio, fin, zoom y cuadros, junto con `frames_pose_por_zoom`, `detecciones_descartadas_otra_persona` y `frames_fuera_de_tramo`.

**Qué no cambia:**
- **No se cambió ningún umbral.**
- Cada cuadro se sigue estimando por separado: no se suavizan puntos entre cuadros ni se interpolan cuadros.
- **El tamaño del atleta se sigue midiendo sobre el cuadro original.** El zoom solo ayuda al detector a encontrar al atleta; no agrega detalle, y la precisión de los ángulos depende de los píxeles reales del cuerpo.
- Se descartó fabricar cámara lenta por interpolación. En una prueba del 30-11, el IPT del video 409 cambió de 66 a 83 solo por la interpolación.

## Resultado con los videos del 30-11 (sin modificarlos)

| Video | Detección antes | Detección ahora | Zoom | Resultado |
|---|---|---|---|---|
| 405 | 48 % | 96 % | ×1,7 | calidad limitada (tamaño), 3 apoyos: sin IPT |
| 406 | 33 % | 93 % | ×3,1 | tamaño insuficiente (12 %), 3 apoyos |
| 407 | 34 % | 96 % | ×3,2 | tamaño insuficiente, 4 apoyos irregulares |
| 408 | 0 % | 0 % | — | nunca se detecta al corredor: no hay pista |
| 409 | 40 % | 95 % | ×2,7 | tamaño insuficiente; IPT 66,1 con 3 variables |
| 410 | 22 % | 65 % | ×1,9 | el corredor está en el cuadro 0,5 s |
| 411 | 85 % (otra persona) | 95 % | ×2,5 | se descartan 3 detecciones del otro niño |

En el clip `20261127_145214` (cámara fija, toma lateral), la detección sube de 44 a 90 %, con los mismos pasos y la misma frecuencia que antes.

## Consecuencias
- Un video grabado algo lejos, o con pista vacía al inicio y al final, ya no se rechaza por detección. Sigue siendo rechazado si el atleta se ve demasiado chico para medir con precisión.
- El análisis tarda más: la pasada de planificación suma alrededor de un tercio del tiempo en videos de 30 cuadros/s.
- **Limitación conocida:** el IPT se calcula aunque la calidad sea «insuficiente», como antes de este ADR. En ese caso las recomendaciones se bloquean, pero el índice se muestra. Pendiente decidir si se oculta (ver BACKLOG).
- Hay que validar contra Kinovea que el zoom no cambia los ángulos de un video bien grabado. Se agrega al protocolo de la jornada: analizar cada video con y sin zoom.
