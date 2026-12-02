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
3. **Portal del atleta** (ajustado el mismo día, porque seguía desordenado):
   - **Tu resultado** arriba: el IPT, su intervalo y el botón para subir un video;
   - **Hoy** en tarjetas iguales: semana, «Ejercicios de tu profe» y «¿Cómo te fue?». Este último va plegado si ya se registró y muestra su estado;
   - **Tu técnica en el último video**, con un solo título;
   - plegados: *Más sobre tu técnica* y *Tu progreso y tus sesiones*.
   - Se probó un panel compacto (cifras arriba y cuatro tarjetas en cuadrícula). El usuario prefirió esta versión y se volvió a ella.
   - Versión anterior del mismo día:
   - **Tu resultado** arriba: el IPT, su intervalo y el botón para subir un video;
   - **Hoy** en tarjetas iguales: semana, «Ejercicios de tu profe» y «¿Cómo te fue?». Este último va plegado si ya se registró y muestra su estado («Registrado · esfuerzo X de 10» o «Pendiente de registrar»);
   - **Tu técnica en el último video** con un solo título (antes, «Tu técnica» y «Tu técnica en el último video»);
   - plegados, igual que antes: *Más sobre tu técnica* y *Tu progreso y tus sesiones*.
   - Versión anterior del mismo día:
   - **Hoy**: semana, entrenamiento y carga de la sesión;
   - **Tu técnica**: mapa del cuerpo e IPT;
   - plegados: *Más sobre tu técnica* (ritmo, qué explica tu IPT y plan sugerido) y *Tu progreso y tus sesiones* (evolución, historia, sesiones, medallas y cómo se calcula).
4. **Textos corregidos:**
   - una sesión analizada sin IPT ya no dice «Sin análisis» ni «Pendiente de análisis», sino «Sin IPT», su nivel o «Analizada, sin IPT»;
   - el indicador del Portal usa coma decimal.

## Resultado
- **Alto de las pantallas:** Revisiones bajó a 2016 px (−64 %), el Inicio a 3163 px (−36 %) y el Portal a 2365 px (−55 %).
- **Revisión:** 95 pruebas de la interfaz, el build y las pantallas de entrenador y atleta sin errores. Accesibilidad: las cabeceras plegables son botones con `aria-expanded`, las pestañas usan `role="tab"` y se respeta el movimiento reducido.
- **APK 1.0.5** recompilado con esta interfaz y la misma firma (la 1.0.4 tenía el panel compacto descartado).
