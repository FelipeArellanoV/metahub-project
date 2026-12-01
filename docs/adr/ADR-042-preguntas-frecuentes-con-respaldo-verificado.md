# ADR-042: preguntas frecuentes del asistente con respaldo bibliográfico verificado

- **Estado:** aceptado (2026-12-01)
- **Relacionado:** ADR-033 (base de evidencia y asistente técnico).

## Contexto
El asistente técnico (ADR-033) ofrecía «Explicar fallas y plan» por reglas, y las preguntas libres con Claude, que requieren una clave de API con costo. Se pidió una alternativa **sin costo**, con **respaldo y validación bibliográfica real**.

## Decisión
1. **Validación contra Crossref** (`analysis/validar_bibliografia.py`). Cada referencia de `cv-service/evidencia.py` se contrastó con el registro oficial de DOI:
   - con DOI: título, año, revista y primer autor;
   - sin DOI: búsqueda bibliográfica, aceptando solo coincidencias de título (similitud ≥ 0,9), año y primer autor.
   - **Resultado (2026-12-01):** las 20 referencias son reales y coinciden. Se agregaron los DOI de las 6 que no lo tenían (Weyand 2000, Chumanov 2011, Sáez de Villarreal 2012, Rumpf 2012, Lloyd 2012 y Meyers 2017).
   - El informe queda en `analysis/validacion_bibliografia.json` y se repite con el mismo script.
2. **Una sola base** (`cv-service/exportar_evidencia.py`): la API usa `evidenciaBase.json`, exportado de `evidencia.py`, sin copias a mano. Una prueba del servicio de visión falla si el JSON no coincide con la base.
3. **Once preguntas frecuentes** (`api-backend/src/services/preguntasFrecuentes.js`), respondidas por reglas con el análisis de la sesión y la base:
   1. qué corregir primero;
   2. si las fallas importan;
   3. si los ejercicios funcionan;
   4. qué mejora más la velocidad;
   5. cómo dar las indicaciones;
   6. si la referencia sirve para escolares;
   7. la asimetría entre piernas;
   8. el riesgo de lesión;
   9. por qué no se midió todo;
   10. cuánto confiar en el resultado;
   11. cuándo grabar el próximo video.
4. **Cada párrafo declara su origen**:
   - *Dato de este análisis*;
   - *Evidencia* con su nivel (A, B, C, D o en contra) y al menos una referencia de la base;
   - *Criterio de MetaHub (sin estudio)* cuando no hay estudio que respalde la regla. Por ejemplo, la base no tiene un estudio que diga cada cuánto grabar, y la respuesta lo dice.

   `validar()` descarta cualquier párrafo de evidencia sin referencia válida o con una referencia que no esté en la base.
5. **Interfaz:** las preguntas aparecen como botones en el asistente de Revisiones. La respuesta muestra el origen de cada párrafo, la cita numerada y la lista de referencias con su enlace DOI.
   - «Explicar todas las fallas y el plan» sigue por reglas.
   - La pregunta libre con Claude solo aparece si el servidor tiene clave de API.
   - Las preguntas frecuentes no cuentan para el límite de consultas pagadas.

## Verificación
- **Pruebas:**
  - backend: 6 nuevas. Comprueban que la base es íntegra (toda referencia citada existe y tiene DOI bien formado), que las 11 respuestas no descartan nada y citan solo con DOI, que lo que no tiene estudio aparece como criterio, que se descartan citas inventadas y que la respuesta para escolares usa la edad.
  - servicio de visión: 2 nuevas (sincronía del JSON y DOI en toda la base).
- **Sesión #13 (demostración), de punta a punta:** las 11 preguntas responden, con 0 párrafos descartados y todas las referencias con DOI.
- Pantalla revisada en 390×844, sin errores.

## Límites
- Responde las preguntas previstas, no preguntas libres.
- La base de evidencia la debe validar un panel de expertos (V de Aiken, `analysis/validacion_expertos`) antes de usarse fuera del estudio.
- Que una referencia esté verificada en Crossref no significa que respalde la afirmación: confirma que la cita existe y está bien. El contenido de cada ficha se revisó en su fuente el 2026-11-29 (ADR-033).
