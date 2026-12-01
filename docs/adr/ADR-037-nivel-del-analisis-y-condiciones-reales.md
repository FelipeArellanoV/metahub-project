# ADR-037: nivel del análisis y condiciones reales de grabación

- **Estado:** aceptado (2026-12-01)
- **Relacionado:** ADR-019 (calidad del video), ADR-023 (medición por paso y cámara lenta), ADR-024 (IPT v3), ADR-036 (tramo del corredor y zoom).

## Contexto
En un colegio la toma casi nunca es ideal: la cámara queda lejos, se graba sin cámara lenta, hay otros niños en la imagen y los videos se reenvían por WhatsApp. Con los 7 videos reales del 30-11, la app respondía con un rechazo general o, peor, con un IPT (66,1 en el video 409) que su propio control de calidad consideraba «insuficiente». El entrenador no sabía qué se había medido ni cómo mejorar la toma siguiente.

## Decisión
1. **Nivel del análisis** (`cv-service/nivel_analisis.py`, respuesta `nivel_analisis`). Se informa lo que el video permitió medir:

   | Nivel | Qué se comparó con la referencia | Video típico |
   |---|---|---|
   | completo | tiempo de apoyo y ángulos | cámara lenta de 240 c/s |
   | técnico | ángulos del contacto o del despegue | 60 c/s o más |
   | básico | recobro o frecuencia de paso | 30 c/s con pasos regulares |
   | descriptivo | nada: rangos del tramo y fotogramas, sin puntaje ni fallas | corredor medido sin condiciones para comparar |
   | no analizable | — | no se identificó al corredor |

   Cada nivel trae las variables comparadas, las no comparadas con su motivo y **qué cambiar en la próxima toma**. Esos consejos se deducen de lo que limitó el video: cuadros por segundo, tamaño, pasos, ritmo y personas en la imagen.
2. **Control de calidad antes del IPT.** Si la calidad del video es «insuficiente» (ADR-019), ninguna variable se compara con la referencia.
   - El estado de cada variable pasa a `no_comparable` y el original queda en `estado_antes_de_calidad`.
   - Por eso no hay IPT, ni fallas, ni línea base con ese video.
   - Esto **resuelve la limitación anotada en ADR-036**: antes el IPT se mostraba igual.
3. **Varias personas por cuadro.** El detector entrega hasta 3 poses (`MAX_PERSONAS`).
   - En la planificación entran todas, y las pistas de ADR-036 separan al corredor.
   - En el análisis se elige la pose más cercana a la pista del corredor; sin pista, la de mayor alto.
4. **Factor de cámara lenta verificado** (`cv-service/camara_lenta.py`, `video_info.verificacion_factor`):
   - Si el MP4 trae `com.android.capture.fps`, el factor sale del archivo. Se aplica solo si no se indicó ninguno, y prevalece si el indicado no calza.
   - Un factor que daría más de 1000 c/s reales se corrige a ×1.
   - Si la frecuencia de paso es imposible (más de 7 pasos/s) o sugiere una cámara lenta sin factor (menos de 1,6 con ×1), se avisa.
   - Los videos reenviados por WhatsApp pierden el metadato; para ellos solo funcionan la corrección por imposibilidad y el aviso por frecuencia.
5. **Interfaz:** la tarjeta «Qué se pudo medir con este video» va al inicio del detalle técnico (Revisiones y ficha del atleta). Muestra:
   - el nivel y su explicación;
   - los rangos descriptivos, con aviso de precisión baja cuando la pierna mide menos de 80 px;
   - los consejos para la próxima toma;
   - lo no medido;
   - los avisos del tramo, del zoom y del factor.

   El backend guarda `nivel_analisis`, `tramo_corredor`, `verificacion_factor` y `detecciones_descartadas_otra_persona`.

**Qué no cambia:** ningún umbral, la referencia ni la fórmula del IPT. El nivel descriptivo no compara con la referencia ni genera fallas o ejercicios. El umbral de 80 px para la precisión es de diseño y queda por calibrar en la jornada, igual que los de ADR-019.

## Resultado con los 7 videos del 30-11 (720p, 30 c/s, sin modificarlos)

| Video | Nivel | Qué entrega |
|---|---|---|
| 405 | descriptivo | rangos con precisión adecuada (pierna de 85 px) y 4 consejos |
| 406, 407, 411 | descriptivo | rangos con precisión baja y 3 o 4 consejos (cámara lenta, acercarse, partida lanzada) |
| 409 | descriptivo (limitado por calidad) | antes daba IPT 66,1; ahora no hay IPT, porque el atleta ocupa el 14 % del alto del cuadro |
| 408 | no analizable | no se detecta al corredor entre tres niños |
| 410 | no analizable | el corredor está 0,5 s en la imagen. Con varias personas, la detección bajó de 65 a 43 % y quedan menos de 10 cuadros válidos |

En el clip `20261127_145214` (Android, sin reenviar) se leyó `capture.fps = 60` del archivo. Sus resultados no cambian: 3 pasos, 2,65 pasos/s y nivel descriptivo.

## Consecuencias
- Ningún video con un corredor visible queda sin respuesta: como mínimo hay rangos, fotogramas y cómo mejorar la toma.
- **Cambio de comportamiento:** videos con calidad «insuficiente» que antes daban IPT ahora no lo dan. Es intencional.
- Pendiente:
  - juntar varias pasadas cortas del mismo atleta y sesión;
  - guiar la toma en vivo en el Laboratorio;
  - calibrar en píxeles los umbrales de tamaño y precisión con los datos de la jornada.
