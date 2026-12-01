# ADR-035: plan de entrenamiento con calendario

- **Estado:** aceptado (2026-11-30)
- **Relacionado:** ADR-018 (catálogo y dosis por edad), ADR-027 (corrección según el sentido del error), ADR-030 (carga y plan del equipo), ADR-033 (base de evidencia).

## Contexto
Los ejercicios se asignaban como tareas sueltas (`collaboration_tasks`) con una sola fecha. Una frecuencia como «2 veces por semana» quedaba escrita como texto, sin días concretos. El cumplimiento no se podía medir y el menú «Calendario» abría Seguimiento. Para cerrar el ciclo **detectar → entrenar → comprobar**, el alumno necesita saber qué le toca cada día. El profesor, por su parte, necesita saber qué se hizo antes del video de control.

## Decisión
1. **Modelo** (migración `011_plan_entrenamiento.sql`):
   - `training_plans`: alumno, título, objetivo, inicio, fin, semanas (1 a 12), sesión de origen y estado cancelado.
   - `training_plan_items`: **una fila por día programado** (ejercicio o video de control), con `done`, `done_at` y `version`.
   - Guardar cada día, en vez de una regla de recurrencia, permite marcar día a día y calcular el cumplimiento con una consulta simple. Además, editar el plan no cambia lo ya registrado.
2. **Generación** (`generarOcurrencias`, función pura con pruebas):
   - Cada ejercicio define sus días de la semana (ISO, 1 = lunes) y se repite durante N semanas desde la fecha de inicio.
   - El video de control puede ir al final, a la mitad y al final, o no ir. Cae en el **último día con ejercicios** de esa semana, para que el alumno lo grabe un día que igual entrena.
   - Límites: 8 ejercicios y 250 actividades por plan.
3. **Permisos** (siempre desde el JWT):
   - Solo el entrenador responsable crea o cancela un plan.
   - Un entrenador del mismo club puede verlo.
   - Solo el alumno marca sus días: puede marcar hoy o días anteriores, pero no días futuros ni días de un plan cancelado.
   - Hay control de versión (409 si otro dispositivo cambió el registro).
   - `requestId` hace que reintentar la creación devuelva el mismo plan.
   - No se permiten dos planes vigentes con fechas que se crucen.
4. **Cumplimiento** = actividades hechas / actividades con fecha ≤ hoy (en la zona `America/Santiago`). Las futuras no cuentan en contra, y un plan que no ha empezado no tiene porcentaje.
5. **Plan sugerido:**
   - Toma los ejercicios que corrigen los hallazgos del último análisis (`ejerciciosParaHallazgos`, máximo 3) y les pone la dosis del catálogo según la banda de edad.
   - Los días por defecto (lunes y jueves) son solo un punto de partida editable. La frecuencia y la dosis las decide el profesor, y la pantalla lo dice: el catálogo no es una prescripción validada (ADR-033).
   - Sin hallazgos con corrección no se sugiere nada.
6. **Interfaz:**
   - `/calendar` (Calendario) para ambos roles, con vista de semana y de mes y el detalle de cada día.
   - El profesor ve el plan, el cumplimiento y el editor. El alumno marca lo que hizo, y el día del video de control trae un enlace a «Subir video».
   - En el inicio del alumno, «Tu semana» muestra los 7 días y lo de hoy. Sin plan vigente, la sección no aparece.
   - Calendario reemplaza a Evolución en la barra inferior del alumno; Evolución sigue en «Más».

## API
- `GET /api/plan[?athleteId=]`: planes (los 6 más recientes) con sus días, `estado`, `cumplimiento`, `hoy` y `permisos`.
- `POST /api/plan`: `{ athleteId, requestId, startsOn, weeks, videoControl, title?, goal?, sourceSessionId?, exercises: [{ drillId?, title, dose?, details?, days }] }`.
- `PUT /api/plan/actividades/:id`: `{ done, version }` (solo el alumno).
- `POST /api/plan/:id/cancelar`: solo el entrenador responsable. Lo ya marcado se conserva.

## Consecuencias
- Las bases existentes deben aplicar la migración:
  `docker compose exec -T db psql -U postgres -d metahub_db < apps/api-backend/src/db/migrations/011_plan_entrenamiento.sql`. `schema.sql` ya la incluye para instalaciones nuevas.
- Las tareas sueltas de Seguimiento siguen funcionando; el plan es una capa aparte.
- Para la tesis, el cumplimiento del plan entre dos videos permite leer el cambio técnico junto con la exposición real al entrenamiento. Es un dato descriptivo, no una prueba de que el ejercicio causó la mejora.
- Pendiente: editar un plan ya creado (hoy se cancela y se crea otro) y avisos al profesor cuando cae el cumplimiento.
