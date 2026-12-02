# 📋 Backlog & Lista de Tareas Técnicas — MetaHub
**Proyecto de Título:** Plataforma Web Progresiva para el Seguimiento Longitudinal de la Técnica de Carrera en Atletismo Escolar  
**Autores:** Felipe Arellano Vargas & Sofía Henríquez Soto  
**Profesor Guía:** Dr. Marcos Lévano — Universidad Católica de Temuco (UCT)  
**Fecha de Actualización:** 26 de Octubre, 2026 (Etapa 3)

---

## Estado al 25-11-2026
El resto de este documento es el backlog original del 26-10-2026. Lo que cambió después:

| Tarea | Estado | Dónde |
|---|---|---|
| 1. Asistente con IA | Hecho el 2026-11-29: asistente **híbrido**. Las reglas detectan; Claude explica y cita solo la base de evidencia verificada, sin datos identificables de menores. Falta la validación con expertos | ADR-009, ADR-033 |
| 2. Ejercicios según las fallas | Hecho: corrección según el sentido del error, plan priorizado por \|z\|, dosis por banda de edad y seguimiento entre sesiones | ADR-018, ADR-027 |
| 3. Comparador lado a lado | Hecho: esqueleto real de MediaPipe sobre los dos videos y cambio por variable con criterio de IC | ADR-026 |
| 4. Registro de fatiga (RPE) | Hecho: RPE CR-10 de la sesión y molestias, con avisos al entrenador | ADR-030 |
| 5. Informe PDF | Hecho: informe de sesión con perfil, evolución y ejercicios, sin logo institucional | ADR-025 |
| 6. Baremos por categoría | Categoría por edad hecha. **No hay baremos**: no existe una referencia escolar publicada comparable, y no se inventan | ADR-019 |
| Validación | Protocolo y herramientas listos; falta la jornada de grabación | ADR-028, `PROTOCOLO_VALIDACION.md` |

---

## App Android y tiempo real (ADR-040 y ADR-041, 01-12-2026)
- [ ] Instalar el APK en un celular Android real y probar: servidor, inicio de sesión, subir video, cámara y tiempo real.
- [ ] Respaldar `~/.metahub-android` (clave de firma) fuera del computador.
- [ ] Compilar el APK con la dirección de producción cuando haya dominio (`compilar-apk.sh https://<dominio>`).
- [ ] (Mejora) «Compartir con MetaHub» desde la galería y notificaciones (complementos nativos).
- [ ] (Mejora) Versión para iPhone: requiere Mac y cuenta de Apple Developer.

## Antes del lanzamiento (ADR-038, 01-12-2026)
- [ ] Revisión legal de `/privacidad` y del consentimiento; definir `DATA_CONTROLLER_NAME`, `DATA_CONTACT_EMAIL` y `RETENTION_DAYS`.
- [ ] Desplegar con dominio, correr `deploy/verificar-despliegue.sh` y probar una restauración del respaldo.
- [x] Recuperar la contraseña (ADR-039). Falta probarlo una vez con el SMTP real de la institución.
- [x] Registro de entrenadores por código de invitación (ADR-039). La institución define `CODIGO_REGISTRO`.
- [ ] Probar en iPhone y Android reales: PWA, `.MOV`, cámara lenta y PDF.
- [x] Respaldos cifrados (ADR-039). Falta la copia fuera del servidor (la hace la institución).
- [ ] (Mejora) Sesión en cookies `HttpOnly` (ADR-020).

## Pendientes de ADR-036 (01-12-2026)
- [x] Si la calidad del video es «insuficiente», no se compara con la referencia (resuelto en ADR-037).
- [ ] Juntar varias pasadas cortas del mismo atleta y sesión (ADR-037).
- [ ] Guiar la toma en vivo en el Laboratorio: silueta del tamaño correcto, aviso de otra persona, corte automático (ADR-037).
- [ ] Calibrar en la jornada el umbral de precisión de 80 px de pierna y el tamaño del atleta en píxeles (ADR-037). Desde ADR-044 la precisión se mide en cada video; falta medir en Kinovea el error sistemático en condiciones escolares (10-15 clips a 24-30 c/s, cámara lejana) para calibrar el piso de 10 % y el criterio 2·DE frente al MAE del piloto.
- [ ] En la jornada de validación, analizar cada video con y sin zoom de búsqueda y comparar los ángulos contra Kinovea.
- [ ] Corregir `GuiaGrabacion.jsx`: con 10 m, el atleta ocupa cerca del 18 % del alto del cuadro y falla el chequeo de tamaño. Cambiar la guía a 5–7 m, o recalibrar el umbral con datos.

## 📌 Estado de Avance General

- [x] **Persistencia y Modelado de Datos (Etapa 3 - Sprint 1)**
  - [x] Incorporación del campo `birth_date` en la tabla `athletes`.
  - [x] Cálculo dinámico de `age` en tiempo de ejecución (resuelve deuda técnica de Tabla 14).
  - [x] Creación de tabla y auditoría de `consents` para cumplimiento de Leyes 19.628 y 21.719 (Protección de datos de menores).
  - [x] Endpoints REST `GET /api/athletes/:id/consents` y `POST /api/athletes/:id/consents`.
  - [x] Suite de 18 pruebas automatizadas pasando al 100%.
  - [x] Commit y sincronización con repositorio GitHub (`origin/main`).

---

## 🚀 Tareas Pendientes Prioritarias (Backlog de Desarrollo)

### Tarea 1: Asistente Biomecánico IA Generativo en Vivo (Google Gemini)
* **Objetivo:** Conectar un Modelo de Lenguaje Grande (LLM) que reciba la telemetría angular y cinemática calculada por MediaPipe y redacte diagnósticos y consejos formativos personalizados.
* **Componentes Técnicos:**
  - [ ] **Backend:** Crear endpoint `POST /api/ai/coach-advice` en `apps/api-backend`.
  - [ ] **Prompt Engineering:** Diseñar el System Prompt con rol de entrenador de atletismo escolar UCT (World Athletics / IAAF).
  - [ ] **Manejo de Secretos:** Configurar variable de entorno `GEMINI_API_KEY` en `.env`.
  - [ ] **Mecanismo de Respaldo (Fallback Offline):** Si no hay API key o no hay conexión en pista, responder con el motor de reglas biomecánicas local sin interrumpir el flujo.
  - [ ] **Frontend:** Modal/tarjeta interactiva en `preview.html` y `index.html` con botón de *"Consultar al Asistente IA"*.

---

### Tarea 2: Prescripción Automática de Drills Técnicos de Atletismo
* **Objetivo:** Vincular las anomalías biomecánicas detectadas en la pasada (baja extensión, recobro bajo, asimetría) con ejercicios correctivos dosificados.
* **Componentes Técnicos:**
  - [ ] **Catálogo de Ejercicios:** Definir biblioteca de drills (*Skipping A/B, Zarpazos, Bounding, Empuje contra muro a 45°, Butt-Kicks activos*).
  - [ ] **Dosificación Escolar:** Asignación automática de series, repeticiones y descansos según la edad calculada del estudiante.
  - [ ] **Consignas Cognitivas (Cues):** Frases mnemotécnicas para que el profesor de educación física o el atleta apliquen en la sesión.

---

### Tarea 3: Comparador Biomecánico Visual «Split-Screen»
* **Objetivo:** Permitir la comparación visual lado a lado de dos pasadas (ej. inicio de semestre vs. final de semestre o atleta vs. patrón de referencia).
* **Componentes Técnicos:**
  - [ ] Controlador de reproducción de video sincronizado en el cuadro de contacto del pie.
  - [ ] Comparativa diferencial de métricas clave (Δ IPT, Δ simetría, Δ extensión de rodilla).

---

### Tarea 4: Registro Subjetivo de Fatiga y Carga (Escala de Borg / RPE)
* **Objetivo:** Prevenir lesiones musculares y sobrecargas en atletas en etapa de crecimiento (Sub-14 a Sub-18).
* **Componentes Técnicos:**
  - [ ] Modal de 2 preguntas post-sesión: RPE (1-10) y mapa corporal simple de molestias.
  - [ ] Alerta predictiva al entrenador: cruce de fatiga alta con caídas pronunciadas en la simetría de carrera.

---

### Tarea 5: Generador de Informe PDF Trimestral para Colegios y Apoderados
* **Objetivo:** Proveer evidencia formal del progreso atlético escolar para coordinaciones deportivas escolares.
* **Componentes Técnicos:**
  - [ ] Exportador de ficha resumen de 1 página con membrete UCT / Colegio.
  - [ ] Resumen gráfico de evolución del IPT, medallas obtenidas y recomendaciones del entrenador.

---

### Tarea 6: Baremos Normativos por Categoría Escolar Oficial (Sub-14, Sub-16, Sub-18 FEDACHI)
* **Objetivo:** Contextualizar el índice IPT y las métricas cinemáticas según el rango etario oficial de atletismo escolar chileno, evitando comparar a menores de 12 años con juveniles de 17.
* **Componentes Técnicos:**
  - [ ] **Mapeador de Categorías:** Asignación automática de categoría según `birth_date` y edad calculada (`Sub-14: 12-13`, `Sub-16: 14-15`, `Sub-18: 16-17`, `Adulto: 18+`).
  - [ ] **Tablas de Baremos FEDACHI:** Definir rangos IPT y percentiles específicos por categoría (Inicial, Estándar, Avanzado, Élite).
  - [ ] **Indicadores Visuales en UI:** Badges de categoría oficial en fichas de atletas y semáforos de percentil en los resultados de análisis de video.

## Revisión de lanzamiento (02-12-2026)
- [ ] **Python 3.11+ en el servicio de visión** para poder usar Pillow 13. `pip-audit` reporta vulnerabilidades en Pillow 12.3.0, que es lo máximo que admite Python 3.10.
  - Riesgo aceptado para el lanzamiento: Pillow llega por MediaPipe (matplotlib) y el servicio no decodifica imágenes con él; los videos se leen con OpenCV/FFmpeg.
  - Al actualizar, repetir el análisis de los 25 videos de prueba y comparar las mediciones antes de publicar.
- [ ] **Compilar el APK 1.2.0 con la dirección del dominio definitivo** (`compilar-apk.sh https://<dominio> 1.2.0`). El 1.1.0 no tiene el nuevo inicio de sesión, el botón «Reanalizar» ni la guía actualizada.

