# ADR-043: interfaz ordenada por secciones

- **Estado:** aceptado (2026-12-01)
- **Relacionado:** ADR-022 (estilo deportivo), ADR-026 (detalle del análisis), ADR-037 (nivel del análisis).

## Contexto
Las tres pantallas principales mostraban todo desplegado, un bloque tras otro. Medido en 390×844 (alto total de la página):

| Pantalla | Alto | Problema |
|---|---|---|
| Revisiones | 5600 px | Cada sesión mostraba explicación, respaldo, asistente (11 botones), fotogramas, detalle, formulario y ejercicios, repetido en 9 sesiones |
| Inicio del entrenador | 4918 px | Doce bloques seguidos; lo del equipo quedaba al final |
| Portal del atleta | 5274 px | Lo del día mezclado con historia, plan sugerido y medallas |

## Decisión
Agrupar por secciones con título, mostrar abierto lo de uso diario y dejar lo demás a un toque. No se quitó ninguna función.

1. **Revisiones:**
   - cada sesión es una fila (fecha, IPT o nivel, estado y ejercicios) que se abre con un toque;
   - por defecto se abre la primera pendiente;
   - dentro hay cuatro pestañas: **Revisión** (qué corregir y formulario), **Análisis** (qué se pudo medir, visualizaciones, fotogramas e informe), **Evidencia** (respaldo y asistente) y **Ejercicios**;
   - el atleta y el filtro van en una sola barra, sin totales repetidos.
2. **Inicio del entrenador:**
   - **Tu equipo hoy**: por revisar, ejercicios vencidos, videos en cola y avisos;
   - **Atleta**: selector, último análisis y perfil del IPT;
   - **Más del atleta**, plegado: evolución, línea base, historia técnica y ritmo.
3. **Portal del atleta:**
   - **Hoy**: semana, entrenamiento y carga de la sesión;
   - **Tu técnica**: mapa del cuerpo e IPT;
   - plegados: *Más sobre tu técnica* (ritmo, qué explica tu IPT y plan sugerido) y *Tu progreso y tus sesiones* (evolución, historia, sesiones, medallas y cómo se calcula).
4. **Textos corregidos:**
   - una sesión analizada sin IPT ya no dice «Sin análisis» ni «Pendiente de análisis», sino «Sin IPT», su nivel o «Analizada, sin IPT»;
   - el indicador del Portal usa coma decimal.

## Resultado
- **Alto de las pantallas:** Revisiones bajó a 2016 px (−64 %), el Inicio a 3163 px (−36 %) y el Portal a 2365 px (−55 %).
- **Revisión:** 95 pruebas de la interfaz, el build y las pantallas de entrenador y atleta sin errores. Accesibilidad: las cabeceras plegables son botones con `aria-expanded`, las pestañas usan `role="tab"` y se respeta el movimiento reducido.
- **APK 1.0.2** recompilado con esta interfaz y la misma firma.
