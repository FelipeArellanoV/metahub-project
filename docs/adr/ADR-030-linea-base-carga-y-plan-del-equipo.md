# ADR-030: línea base personal, carga percibida de la sesión y plan del equipo

- Estado: aceptado
- Fecha: 2026-11-25
- Relacionado: ADR-024 (IPT v3), ADR-027 (corrección según el error), ADR-029 (falla confirmada por los pasos)

## Contexto
El tema del proyecto es el seguimiento longitudinal de la técnica en escolares. Faltaban tres piezas:
1. **La comparación del atleta consigo mismo.** La única escala era la referencia de velocistas adultos, que es la limitación principal del método.
2. **El contexto de carga.** Una técnica peor puede deberse a fatiga, y una molestia física debe llegar al entrenador.
3. **El trabajo en grupo.** Un profesor de educación física planifica para el curso, no atleta por atleta.

## Decisión

### 1. Línea base personal
- Por defecto, la base es la primera evaluación con IPT v3 del atleta. El entrenador puede elegir otra.
- Se compara con la sesión más reciente, variable por variable. Un cambio es real si los IC 95 % de los pasos no se superponen (el mismo criterio del seguimiento de fallas). Primero aparecen los cambios reales y el resto queda plegado.
- **Dónde se ve:**
  - en la ficha del entrenador (Inicio, Sesiones y Ficha de progreso);
  - en el Portal del atleta, en lenguaje simple y solo con los cambios reales.

  `GET /api/portal/me` agrega `baselineSession`.
- **Por qué:** el atleta es su propia escala. Seguir a un escolar en el tiempo no requiere una referencia escolar que no existe. Cuando la validación mida el MDC95 (ADR-028), ese será el umbral.

### 2. Carga percibida de la sesión
- RPE de la sesión completa en la escala CR-10 (0 a 10), respondido unos 30 minutos después (Foster et al., 2001), y la molestia física por zona.
- Tabla `session_load` (migración 010), separada de `sessions`. Los dos que pueden registrarla son el entrenador responsable o el propio atleta: `PUT /api/sessions/:id/carga`.
- **Lectura:**
  - Una molestia es un **aviso de seguridad**: aparece en el análisis, en el "Requiere atención" del Inicio y en el plan del equipo, donde ese atleta queda fuera de la asignación por defecto.
  - Un RPE de 7 o más ("muy duro" en la escala) se presenta como **contexto**: parte de la técnica puede reflejar fatiga.
  - Un RPE alto junto con una diferencia entre piernas genera un aviso para revisar la carga. Este umbral es criterio de diseño, anclado a la etiqueta de la escala.
- No entra al IPT ni cambia las fallas.

### 3. Plan del equipo
- `GET /api/roster/equipo/fallas` entrega las fallas del último análisis de cada atleta propio, con su objetivo de corrección y su carga.
- El frontend las agrupa por objetivo. Cada atleta cuenta una vez por objetivo, con su |z| mayor, y los objetivos se ordenan por número de atletas y luego por |z|.
- Muestra los ejercicios de iniciación a avanzado, con la dosis de cada banda de edad presente.
- El entrenador elige a quién asignar. Se crea una tarea por atleta y ejercicio, con la dosis de su banda, y se informa cuántas se guardaron.
- Los atletas sin análisis, con el último video no evaluable o sin fallas corregibles aparecen aparte.

## Consecuencias
- El seguimiento longitudinal ya no depende solo de la referencia adulta.
- La app recoge un dato de seguridad (la molestia) y lo hace visible para quien debe actuar.
- La migración 010 debe aplicarse a las bases existentes:
  `docker compose exec -T db psql -U postgres -d metahub_db < apps/api-backend/src/db/migrations/010_carga_sesion.sql`
- **Pruebas:**
  - backend: validación de la carga y lectura de las fallas del equipo;
  - frontend: escala y lectura de la carga, línea base con criterio de IC, plan del equipo y avisos del Inicio.

  Además, se revisó en 390×844 con datos sintéticos solo en el navegador.

## Referencia
- Foster C, Florhaug JA, Franklin J, et al. A new approach to monitoring exercise training. J Strength Cond Res. 2001;15(1):109-115.
