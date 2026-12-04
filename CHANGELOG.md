# Registro de cambios — MetaHub

Reconstruido el 2026-10-30 a partir del historial de git (rama `main`). Los mensajes originales se conservan entre paréntesis.

## [Sin publicar] 2026-12-02: APK 1.2.0 para el piloto e invitaciones de club solo para entrenadores
### Cambiado
- **APK 1.2.0** (`velopist-1.2.0.apk`, código 261203014, misma firma que la 1.1.0). Incluye la guía de grabación nueva, el botón «Reanalizar» con el factor de cámara lenta, el inicio de sesión animado y el detalle del análisis actualizado. Trae configurado el servidor del piloto (`https://pipeeav.tailecc435.ts.net`, Tailscale Funnel); se puede cambiar en «Servidor».
- **APK 1.2.1** (código 261203020, misma firma): «Descargar PDF» e «Imprimir ficha» funcionan en la app. Dentro del WebView `window.print()` no hace nada; ahora la app usa el servicio de impresión de Android (plugin nativo `ImprimirPlugin.java`), que ofrece «Guardar como PDF». En el navegador no cambia nada. Prueba nueva: `tests/imprimir.test.mjs`.
### Agregado
- **Eliminar una sesión** desde la ficha del atleta (`DELETE /api/sessions/:id`). Solo el entrenador responsable; un compañero de club no ve el botón y la API le responde 404. Se pide confirmación en dos pasos dentro de la tarjeta. Borra el video y su pose del disco, el análisis, la revisión y la carga; las tareas del plan que venían de esa sesión quedan sin origen. Mientras el video se analiza responde 409. Avisa en tiempo real a las demás pantallas. Pruebas nuevas: `tests/eliminar-sesion.test.js` (memoria) y `tests/eliminar-sesion-pg.test.js` (PostgreSQL, en `test:pg`). **APK 1.2.2** (código 261203021) lo incluye.
- **Eliminar un atleta** desde su ficha (pestaña general), con doble confirmación: primero un aviso con todo lo que se borra (sesiones, videos, análisis, revisiones, plan, consentimientos y la cuenta de acceso) y después hay que escribir su nombre para habilitar «Eliminar definitivamente». La API ya existía; ahora también rechaza (409) mientras un video del atleta se analiza. Pruebas en `tests/eliminar-sesion-pg.test.js`. **APK 1.2.3** (código 261203022).
- **IPT de la jornada** (ADR-050): las pasadas válidas de un atleta en el mismo día se combinan con un modelo de dos niveles (pasos dentro de pasadas). Pasadas que no concuerdan agrandan el margen. Entran todas las válidas, con el mismo modelo de pose y sin videos repetidos; las excluidas se muestran con su motivo. Usa la misma comparación, IPT y motor de fallas y ejercicios que una pasada, y cada falla indica en cuántas pasadas aparece. Panel «IPT de la jornada» en la ficha (`GET /api/videos/jornadas`, servicio `POST /api/cv/jornada`). Con las 4 pasadas reales de la atleta 9: 8 de 9 variables comparables, frente a 3-5 por pasada. Cada sesión conserva su IPT. También se corrige que el análisis guardado no conservaba `video_info.modelo_pose`.
- **El `docker-compose.yml` de desarrollo pasa `REGISTRO_ENTRENADORES` y `CODIGO_REGISTRO` a la API** (por defecto, registro abierto como antes). Para el piloto público se definen en `.env` el modo `codigo` y el código: sin él, nadie puede crear una cuenta de entrenador.
- **ADR-048: más IPT válidos en escolares sin bajar las exigencias de calidad.**
  - El sprint se reconoce también por la velocidad de la cadera: 6 o más largos de pierna/s, valor provisional a calibrar con trotes de control.
  - En menores, la frecuencia y el tiempo de apoyo se muestran como datos y no como fallas.
  - La pista del corredor ya no se parte por una pose mal formada.
  - El mosaico se usa como respaldo cuando el tramo queda corto.
  - El factor de cámara lenta sugerido parte de un paso escolar de 0,30 s.
  - En 38 videos reales: de 2 a 6 IPT, y el trote de control sigue rechazado.
- **ADR-049: modelo de pose "full" en lugar del "lite".**
  - En 13 videos reales, su ruido medido fue menor en todos.
  - Da IPT en 8 videos (antes 6), y los trotes de control siguen rechazados.
  - Cada análisis guarda `video_info.modelo_pose`.
  - `POSE_MODEL` permite volver al anterior.
  - Los IPT no son comparables con los del "lite": se deben reanalizar las sesiones anteriores.
  - Falta repetir el error del método frente a Kinovea.
### Corregido
- **Ya no se puede invitar a un club el correo de una cuenta de atleta.** Los atletas no tienen la página de clubes, así que la invitación quedaba sin dónde canjearse. Ahora la API la rechaza y explica que al atleta se le da acceso desde su ficha. Prueba nueva: `tests/club-invitaciones.test.js`.

## [Sin publicar] 2026-12-02: inicio de sesión «pista en movimiento»
### Cambiado
- **Nuevo inicio de sesión animado:** carriles de pista que corren a distintas velocidades, estelas naranjas y el nombre VeloPist que entra inclinado. Se eligió entre tres propuestas.
- En el celular el título queda sobre la pista animada; en el escritorio la tarjeta queda centrada sobre ella.
- Solo anima opacidad y transformaciones; con movimiento reducido todo queda quieto. Revisado en oscuro, claro, movimiento reducido y escritorio.
- No cambia nada de lo que hace la pantalla: perfil, registro con código, recuperar contraseña y privacidad.

## [Sin publicar] 2026-12-02: detección de cámara lenta no indicada (ADR-047)
### Agregado
- **La app reconoce un video en cámara lenta que llegó sin el dato** (WhatsApp lo borra). Mide el ritmo de las rodillas y el avance de la cadera, no compara nada con tiempos equivocados y pide subirlo de nuevo con el factor probable (p. ej. ×4).
- En 23 videos reales marcó los 5 en cámara lenta y ningún video en tiempo real.
- **Confirmar el factor y reanalizar con un clic**, sin volver a subir el video. El factor sugerido viene marcado, y no se puede cambiar mientras el video se analiza.
### Cambiado
- El suelo de cada apoyo se estima con el percentil 90, para que un salto del detector en un solo cuadro no lo fije.
- Tolerancia de búsqueda de apoyos: 16 % del largo de pierna (antes 12 %). Con la cámara alta, el pie lejano apoya hasta 17 % más arriba en la imagen. `teso.mp4` con ×4 llega a nivel técnico.
- Pruebas: cv 144, API 104 y frontend 99.

## [Sin publicar] 2026-12-02: detección de apoyos con perspectiva y ruido (ADR-046)
### Corregido
- **Se perdían los apoyos de una pierna** cuando el pie lejano apoya más arriba en la imagen (cámara sobre la cadera) o el suelo se ve inclinado. Ahora los apoyos se buscan en dos etapas, cada uno con su propio nivel de suelo, y con una tolerancia que considera el ruido medido en el video.
  - Sprint escolar en cámara lenta (WhatsApp, ×4): pasa de «trote» y descriptivo a **nivel técnico**, con la falla de recobro confirmada y sus ejercicios.
- **Falsos apoyos de 1–3 cuadros:** se aplica el apoyo mínimo de 0,06 s, que estaba definido pero sin usar.
- **La frecuencia de paso con pasos muy variables** ya no se califica como alteración.
- Pruebas: cv 140.

## [Sin publicar] 2026-12-02: búsqueda en mosaico del corredor (ADR-045)
### Corregido
- **Corredores pequeños no detectados:** dos videos de prueba daban 0 % de detección con el corredor a la vista. Cuando la búsqueda normal no encuentra a nadie, ahora se busca en piezas ampliadas de la imagen. Resultado: 100 % y 97,8 % de detección.
- **Videos muy apaisados (franjas):** el zoom ya no es más ancho que 16:9 y se calcula según lo que ve el detector.
### Cambiado
- **ADR-044:** una variable cuya media tiene un IC 95 % de más de ±2 DE de la referencia ya no se compara ni entra al IPT. En un video escolar evitó un IPT de 61,2 con un IC de 28,9 a 75,7, calculado con 3 pasos.
- Pruebas: cv 136 y frontend 98.

## [Sin publicar] 2026-12-02: precisión medida en cada video (ADR-044)
### Cambiado
- **El tamaño del atleta ya no rechaza el video por un umbral fijo.** El error aleatorio de los puntos se mide en cada video con el largo del muslo y de la pierna entre cuadros. Se validó con el corredor sintético: recupera el ruido conocido con un error de ±10 %. En el video escolar de prueba el error fue ±5,7° por cuadro en la rodilla, frente a ±4,4° en un clip 4K cercano.
- **Nuevo chequeo de calidad «precisión»**, anclado al error del piloto frente a Kinovea (14,6°). Bajo el 20 % del alto, el tamaño pasa a ser aviso; solo falla bajo el 10 %.
- **La tolerancia para declarar una falla es el mayor entre el error del piloto y el error del video al 95 %.** Un video menos preciso exige diferencias mayores.
- Bajo 60 c/s, el extremo del recobro se refina con una parábola entre cuadros. A 24 c/s quita un sesgo de ~1,5°.
### Agregado
- **«Aspectos a revisar (no confirmados)»:** desvíos fuera del rango de referencia que no se pudieron confirmar. Muestran su ± y los instantes del video donde revisarlos. No generan ejercicios ni entran en el IPT, y solo aparecen con una detección de pasos regular.
- **Aviso cuando se compara fuera de la condición validada** (atleta pequeño o precisión en aviso).
- Pruebas: cv 129 y frontend 97.

## [Sin publicar] 2026-12-01: la app pasa a llamarse VeloPist
### Cambiado
- **Nombre y logo nuevos:** «VeloPist» en todos los textos visibles: interfaz, título, PWA, app Android, informe, correo de recuperación y asistente.
- El logo aparece en el menú, el inicio de sesión, los íconos (navegador, PWA y Android, incluido el adaptable) y la pantalla de inicio de Android, que antes mostraba la de Capacitor.
- El APK se descarga como `velopist-<versión>.apk`, desde la versión 1.1.0.
- **No cambian los nombres internos:** base de datos, claves de sesión (`metahub_*`), servicio `metahub-api-backend`, carpetas e identificador de Android `cl.metahub.app`. Así la app instalada se actualiza sin desinstalar y nadie pierde su sesión.

## [Sin publicar] 2026-12-01: interfaz ordenada por secciones (ADR-043)
### Cambiado
- **Revisiones:** cada sesión es una fila que se abre, con pestañas Revisión, Análisis, Evidencia y Ejercicios.
- **Inicio:** dividido en «Tu equipo hoy» y «Atleta», con el resto plegado.
- **Portal:** dividido en «Tu resultado» (el IPT arriba), «Hoy» (tarjetas iguales y la carga plegable con su estado), «Tu técnica» y «Tu progreso», con lo largo plegado.
- Las pantallas son entre 36 % y 64 % más cortas, sin quitar funciones. APK 1.0.5.

## [Sin publicar] 2026-12-01: preguntas frecuentes con respaldo verificado (ADR-042)
### Agregado
- **11 preguntas frecuentes en el asistente técnico, sin IA ni costo.** Cada párrafo dice si es un dato del análisis, evidencia (con nivel y referencias con DOI) o un criterio de MetaHub sin estudio.
- **Validación bibliográfica contra Crossref** (`analysis/validar_bibliografia.py`): las 20 referencias coinciden, y se agregaron los DOI de 6.
- `cv-service/exportar_evidencia.py` genera la base para la API, y una prueba detecta si deja de estar sincronizada.

## [Sin publicar] 2026-12-01: app Android sin Play Store (ADR-041)
### Agregado
- **APK de MetaHub** con Capacitor 9, compilado y firmado en Docker con `apps/frontend/scripts/compilar-apk.sh`.
  - Se descarga desde el propio servidor en «App para Android» (`/#/app-android`), con su versión y su huella SHA-256.
  - La pantalla **Servidor** guarda y cambia la dirección.
- La API acepta el origen de la app (`https://localhost`). nginx sirve `/descargas/`.
- Guía: `docs/app-android.md`.

## [Sin publicar] 2026-12-01: sesiones renovables y tiempo real (ADR-040)
### Corregido
- **La sesión ya no se cierra cada 15 minutos.** Un token de renovación (solo su hash en la base) rota en cada uso y dura 30 días. Su reutilización cierra todas las sesiones, y cerrar sesión lo revoca. Migración `013_sesiones_renovables.sql`.
### Agregado
- **Tiempo real entre atleta y entrenador:** PostgreSQL `LISTEN/NOTIFY` y Server-Sent Events (`/api/eventos`). Análisis, subidas, revisiones, plan, carga, mensajes y consentimiento aparecen al instante a quien tiene permiso. Los avisos no llevan datos personales.

## [Sin publicar] 2026-12-01: acceso a la cuenta y respaldos cifrados (ADR-039)
### Agregado
- **«¿Olvidaste tu contraseña?»** con un enlace de un solo uso: vence en 30 minutos y solo se guarda su hash.
  - Llega por correo si hay SMTP.
  - Si no, lo genera el administrador (`scripts/enlace-restablecer.js`) o el entrenador desde la ficha de su atleta.
- **Registro de entrenadores por código de invitación** (por defecto en producción), cerrado o abierto (`REGISTRO_ENTRENADORES`, `CODIGO_REGISTRO`).
- **Respaldos cifrados** con `BACKUP_PASSPHRASE` (AES-256 y PBKDF2), verificados al crearlos.
- Migración `012_recuperar_contrasena.sql`.
### Corregido
- La lista de atletas desde PostgreSQL no indicaba si el atleta tenía cuenta.
- El fondo de las páginas públicas en el tema oscuro.

## [Sin publicar] 2026-12-01: preparación para el lanzamiento (ADR-038)
### Corregido
- **Al eliminar la ficha de un atleta, ahora se borran también sus videos y trayectorias del disco.** Antes quedaban sin registro y sin purga.
- Barrido diario de archivos huérfanos.
- Los números usan coma decimal en el Inicio, Comparar, el Portal, el Laboratorio y Mi evolución.
### Seguridad
- Se actualizó react-router a 7.18.7 (GHSA-wrjc-x8rr-h8h6). `npm audit` queda sin vulnerabilidades.
- Las versiones de Python quedan fijas en `requirements.txt`, incluido `opencv-contrib-python`.
### Agregado
- **Página pública `/privacidad`**, con un enlace en el inicio de sesión y en Ajustes, y el endpoint `GET /api/privacidad`.
- `DATA_CONTROLLER_NAME` y `DATA_CONTACT_EMAIL` pasan a ser obligatorias en producción.
### Cambiado
- La guía de grabación indica 5–6 m (antes 10 m), partida lanzada, una sola persona en la imagen y enviar el archivo original.
- El ejemplo de correo del inicio de sesión es neutro.

## [Sin publicar] 2026-12-01: nivel del análisis y condiciones reales de grabación (ADR-037)
### Agregado
- **«Qué se pudo medir con este video»** al inicio del detalle técnico.
  - Muestra el nivel (completo, técnico, básico, descriptivo o no analizable), lo comparado, lo no medido con su motivo y qué cambiar en la próxima toma.
  - En el nivel descriptivo muestra los rangos del tramo, sin puntaje ni fallas.
- **Factor de cámara lenta verificado:**
  - se lee del archivo (`com.android.capture.fps`);
  - se corrige si es imposible (más de 1000 c/s reales);
  - se avisa si la frecuencia de paso no calza.
- **Varias personas por cuadro:** el detector entrega hasta 3 poses y se elige al corredor.
### Cambiado
- **Si la calidad del video es «insuficiente», no se compara con la referencia:** no hay IPT, ni fallas, ni línea base con ese video. Antes el IPT se mostraba igual.
- Pruebas:
  - servicio de visión: 110, con `test_nivel_analisis.py` y `test_camara_lenta.py`;
  - frontend: 88, con `nivel-analisis.test.mjs`;
  - backend: la prueba 10c.

## [Sin publicar] 2026-12-01: tramo del corredor y zoom de búsqueda (ADR-036)
### Cambiado
- **Servicio de visión:** una pasada previa identifica al corredor (la persona que más se desplaza en horizontal) y solo se analiza su tramo.
  - Si se ve chico (menos del 30 % del alto del cuadro), se busca en un recorte ampliado.
  - Las detecciones de otras personas se descartan.
- En 6 de los 7 videos reales del 30-11, la detección subió de 22–85 % a 65–96 %.
- No se cambió ningún umbral, y el tamaño del atleta se sigue evaluando sobre el cuadro original.
- `video_info` trae `tramo_corredor`, `frames_pose_por_zoom`, `detecciones_descartadas_otra_persona` y `frames_fuera_de_tramo`.
- Pruebas: `test_zoom_corredor.py` (7). El servicio de visión pasa de 89 a 98 pruebas.

## [Sin publicar] 2026-11-30: plan de entrenamiento con calendario (ADR-035)
### Agregado
- **Calendario** (`/calendar`) para el entrenador y el alumno, con vista de semana y de mes y el detalle de cada día.
  - **Entrenador:**
    - Arma el plan eligiendo ejercicios, sus días de la semana, la cantidad de semanas (1 a 12) y el video de control (al final, a la mitad y al final, o ninguno).
    - **«Usar plan sugerido»** parte desde las fallas del último análisis, con la dosis según la edad.
    - Ve el cumplimiento y puede cancelar el plan.
  - **Alumno:** ve qué le toca cada día y lo marca. El día del video de control trae un enlace para subirlo.
- **«Tu semana»** al inicio del portal: los 7 días, la meta, el cumplimiento y lo de hoy para marcar.
- API `GET/POST /api/plan`, `PUT /api/plan/actividades/:id` y `POST /api/plan/:id/cancelar`, con migración `011_plan_entrenamiento.sql`.
- Calendario en el menú de ambos roles y en la barra inferior del alumno. «Plan de entrenamiento» en la ficha del atleta.
### Corregido
- Prueba 15 de integración: el dato de prueba ahora trae una variable comparada, como exige la regla `evaluable` (ADR-034).
### Pruebas
- Backend: 4 nuevas (`plan-entrenamiento.test.js`). Total: 19 de integración, 74 de `node:test` y 7 de Jest.
- Frontend: 5 nuevas. Total: 85 y el build.
- Prueba real en PostgreSQL y revisión a 390×844 en tema claro y oscuro, sin errores de consola.

## [Sin publicar] 2026-11-30: visualizaciones técnicas por sesión (ADR-034)
### Agregado
- **Revisiones, en cada sesión:** tres vistas para el entrenador y el alumno.
  - **Mapa del cuerpo**: zonas coloreadas por estado; al tocarlas se ven las variables y la corrección.
  - **Secuencia del paso**: los cuadros del paso típico superpuestos, con el contacto y el despegue marcados.
  - **Estela**: el recorrido del pie y la cadera sobre el video.
- Revisiones recibe `tieneVideo` (booleano) para ofrecer solo lo que la sesión permite.
- **Portal del alumno, rediseñado:**
  - **Portada con el mapa del cuerpo** de su último video, en lenguaje simple: zonas «A trabajar», «A observar», «Bien» o «Sin medir»; frases como «Apoyas el pie muy por delante de la cadera: eso frena cada paso» y «Qué hacer». Los números quedan en «Ver los números».
  - **«Tu entrenamiento»**: los ejercicios asignados por el profe, para marcar como hechos, con avance y fecha. Sin asignados, los sugeridos por su video.
  - El foco en DE se reemplazó por el mapa, y «Qué explica tu IPT» quedó plegado.
### Pruebas
- Frontend: 79 y el build.
- Revisión en el teléfono con la sesión #13 (demostración) y la #7 (video real).

## [Sin publicar] 2026-11-29: base de evidencia de las correcciones y asistente técnico (ADR-033)
### Agregado
- **Base de evidencia** (`cv-service/evidencia.py`): 20 referencias verificadas y una ficha por objetivo de corrección.
  - Cada ficha responde por separado si la falla importa y si los ejercicios la corrigen, cada respuesta con su nivel (A, B, C, D o en contra) y sus citas.
  - Cada ejercicio tiene su respaldo, y hay una nota para escolares.
- **Respaldo bibliográfico** en Revisiones y en el informe.
- **Asistente técnico con Claude**, solo para el entrenador (`POST /api/sessions/:id/asistente`).
  - Explica las fallas y el plan y responde preguntas sobre el análisis.
  - Solo puede citar la base, y el backend descarta toda cita o ejercicio que no esté en ella.
  - No recibe datos identificables del atleta.
  - Requiere `ANTHROPIC_API_KEY`; sin ella responde 503.
- **Nórdico de isquiosurales (D-12)**, como complemento preventivo (van der Horst et al., 2015).
- **Validación** (`analysis/validacion_expertos/`):
  - instrumento de juicio de expertos (46 ítems) y V de Aiken con IC score;
  - 27 casos sintéticos para evaluar al asistente y el script `scripts/evaluar_asistente.js`, que tiene costo.
- **Sin clave de API**, «Explicar fallas y plan» responde con una explicación armada por reglas desde las fichas (rotulada «sin IA»). Las preguntas libres requieren la clave.
- **Anexo de trazabilidad** (`docs/ANEXO_TRAZABILIDAD.md`), generado y auditado desde el código: sostiene la validez de contenido aunque no haya panel de expertos.
### Corregido (prueba real de punta a punta, 2026-11-29)
- Un análisis en que no se pudo comparar ninguna variable (por ejemplo, un trote) decía «Ninguna variable comparable se alejó de la referencia… Mantener el trabajo técnico», que se lee como «técnica correcta». Ahora dice que el video no permite juzgar la técnica y por qué (`recomendaciones.sin_comparacion`). En el plan del equipo ese atleta aparece como «no evaluable», no como «sin fallas».
- **Comparar por momento del paso:** en Comparar, los botones Contacto, Despegue y Recobro llevan cada video a su propio paso típico de esa fase y muestran bajo cada uno la medida, la referencia y el estado. Con «Ver video real» se ve el video original además del esqueleto.
- Comparar quedaba con «Reproducir ambos» deshabilitado al elegir la segunda sesión: se reiniciaba la disponibilidad de los dos videos y el que no cambió nunca volvía a avisar. Ahora cada video maneja la suya.
- Comparar se desbordaba a lo ancho en el teléfono cuando una sesión no tenía IPT: ahora muestra «—» y «Sin IPT en esta sesión».
- La guía de grabación pide desactivar el video HEVC: el celular de prueba graba en H.265, que el servidor analiza bien pero no todos los navegadores reproducen.
- **Revisión sección por sección (2026-11-29):**
  - La línea base (Inicio y Portal) y el seguimiento de fallas usaban sesiones en que nada se pudo comparar (un trote), y presentaban como «cambio real» la diferencia entre dos carreras distintas. Ahora solo usan análisis evaluables (`evaluable()`).
  - En la Historia técnica, una falla vista por primera vez en la última sesión decía «Persiste». Ahora dice «Detectada en la última sesión».
  - En el Portal, una subida cuyo análisis falló decía «En análisis o sin video». Ahora lo dice claramente («El análisis del video falló: vuelve a grabar»), con el estado real de la subida (`estadoVideo`).
  - El catálogo de Ejercicios muestra el nivel de evidencia de cada ejercicio, generado desde `evidencia.py`, con su respaldo. Los ejercicios de «asimetría» ya no dicen que la corrigen.
### Cambiado
- El plan de corrección deja al final los objetivos cuya relevancia contradice la evidencia (mecánica de adelante y de atrás; Haugen et al., 2018).
- Las diferencias entre piernas se informan sin ejercicios, porque no se asociaron con rendimiento ni lesiones (Haugen et al., 2018).
### Pruebas
- cv-service: 89.
- Backend: `asistente.test.js` (5) y la suite completa.
- Frontend: 70 y el build.

## [Sin publicar] 2026-11-25: fotogramas clave e historia técnica (ADR-031)
### Agregado
- **Fotogramas clave**, en Sesiones y Revisiones: el cuadro real del video en el contacto, el despegue y el recobro de un paso típico.
  - La pierna medida aparece resaltada, junto con la cifra del análisis, la media del atleta, la referencia y el estado de la variable (o el motivo si no es comparable).
  - Se cargan a pedido.
  - `GET /api/videos/:id/pose` agrega `factor_camara_lenta`.
- **Historia técnica**, en la ficha del entrenador y en el Portal: por cada falla, su estado en cada sesión, la fecha de detección, la corrección y los ejercicios asignados y completados.
  - Situaciones: persiste, mejorando (ya no confirmada), corregida, sin evaluar o sin corrección asociada.
  - El Portal recibe por sesión un resumen mínimo (`historia`).
### Pruebas
- Frontend: 67 (`fotogramas-historia.test.mjs`).
- Se revisó con el video real de una sesión y con datos sintéticos, solo en el navegador. Sin errores de consola.

## [Sin publicar] 2026-11-25: línea base personal, carga de la sesión y plan del equipo (ADR-030)
### Agregado
- **Línea base personal**: la última sesión comparada con la primera evaluación v3 del mismo atleta, o con la que elija el entrenador.
  - Un cambio es real cuando los IC de los pasos no se superponen.
  - Aparece en la ficha del entrenador y en el Portal (`baselineSession`).
- **Carga de la sesión**: RPE CR-10 (Foster et al., 2001) y molestia por zona, en la tabla `session_load` (migración 010) y `PUT /api/sessions/:id/carga`.
  - La registran el entrenador responsable o el propio atleta.
  - Genera avisos de molestia y de fatiga en el análisis y en el Inicio.
- **Plan del equipo** en Ejercicios (`GET /api/roster/equipo/fallas`):
  - fallas compartidas agrupadas por objetivo de corrección, con ejercicios y dosis por banda;
  - asignación a los atletas elegidos, dejando fuera por defecto a quienes declararon una molestia.
### Pruebas
- Frontend: 62 (`seguimiento-equipo.test.mjs`).
- Backend: 19 de integración, 62 de `node:test` (`carga-sesion.test.js`) y 7 de Jest.
- Migración 010 aplicada a la base de desarrollo.

## [Sin publicar] 2026-11-25: falla confirmada por los pasos (ADR-029) y documentación al día
### Cambiado
- **Criterio de falla**: además de \|z\| > 2 y de superar el error del método, el IC 95 % de la media de los pasos debe quedar entero más allá del límite de 2 DE.
  - Si no queda, la variable aparece como "no confirmada por los pasos": entra al IPT, pero no se declara falla ni se prescribe.
  - Una falla anterior que pasa a "no confirmada" no se da por corregida.
- Los hallazgos en porcentaje o en segundos declaran que su error del método aún no está medido.
- `FUNDAMENTACION_CIENTIFICA_IPT.md` reescrita para el método vigente (IPT v3, criterio de falla, corrección y preguntas de la comisión). Antes justificaba los pesos del IPT v1, que ya no se usan.
- README: flujo de análisis, estado real (sin simulación), pruebas y limitaciones al día.
- BACKLOG: estado de cada tarea al 25-11.
- El CI corre las pruebas de `analysis/`.
### Pruebas
- cv-service: 78.

## [Sin publicar] 2026-11-25: el Laboratorio guarda el video y el análisis completo
### Corregido
- **Laboratorio, "Guardar"**: antes guardaba solo el IPT y las métricas resumidas, sin la medición por paso, las fallas, el plan de corrección ni el video. Así, la sesión quedaba sin ejercicios en Ejercicios y en el Portal. Ahora sube el mismo archivo a la cola de análisis (ADR-020) con su factor de cámara lenta: queda el video y la sesión recibe el análisis completo. Un reintento no duplica la sesión, y los mensajes aparecen en pantalla en vez de alertas.
- Al cambiar de archivo o de factor de cámara lenta, se descarta el análisis anterior, para no guardarlo con otro video.
- Textos de "Subir video": ya no dicen que el video no se guarda; el selector de velocidad no se corta a 390 px y explica cuándo elegir cada factor.
- En modo claro, el Laboratorio (siempre oscuro, ADR-022) ya no deja una franja clara bajo él en el celular.

## [Sin publicar] 2026-11-25: herramientas de validación por paso y fiabilidad (ADR-028)
### Agregado
- `docs/PROTOCOLO_VALIDACION.md`: jornada de grabación, análisis y criterios de aceptación definidos antes de ver los datos, y qué cambia en la app según los resultados.
- `analysis/estadistica_fiabilidad.py`: ICC(A,1) con IC 95 % (McGraw y Wong), SEM y MDC95 (Weir) y Bland-Altman. Comprobado con el ejemplo de Shrout y Fleiss (1979).
- `analysis/exportar_eventos.py`: planilla ciega para Kinovea, con una ventana de tiempo por paso en tiempo del archivo de video.
- `analysis/validar_eventos.py`: validez por variable, acuerdo entre observadores y error de los eventos en ms.
- `analysis/fiabilidad_ipt.py` y `analysis/exportar_pasadas.sql`: fiabilidad test-retest del IPT v3 y de cada variable, sin nombres de atletas.
- `concordancia.py` acepta los objetivos de corrección de ADR-027.
- El análisis guarda `video_info.factor_camara_lenta`.
### Pruebas
- `analysis`: 6 (`python -m pytest analysis -q`). cv-service: 77. Backend: 19 de integración, 59 de `node:test` y 7 de Jest.

## [Sin publicar] 2026-11-25: corrección según el sentido del error (ADR-027)
### Cambiado
- La corrección de cada falla depende de **hacia dónde** se aleja la variable de la referencia, no solo del tipo de hallazgo. La regla está en un solo lugar: `cv-service/correcciones.py`.
- Cada hallazgo trae `sentido` y `correccion` (qué corregir). Si no hay una corrección técnica asociada, trae `sin_correccion` con el motivo.
- `recomendaciones.plan_correccion`: objetivos ordenados por el mayor |z| y marcados como prioritarios si la severidad es alta.
- La prescripción del análisis (`prescripcion_completa`) sale del objetivo de prioridad 1 del plan, no del sector con menor puntaje. Con baja confianza o sin fallas corregibles, no hay prescripción.
- **Ejercicios, el Portal y el Informe**:
  - ejercicios en orden de urgencia, cada uno con el hallazgo al que responde;
  - "Qué corregir" en cada hallazgo;
  - en los análisis antiguos, aviso para volver a analizar.
- Catálogo: `objetivos` por ejercicio, con 4 ejercicios nuevos (D-08 a D-11). Se quitó la meta de frecuencia ">3,2 Hz", que no tenía respaldo.
- Laboratorio: se quitaron las etiquetas "IA" (la prescripción y los avisos salen de reglas) y el sello dice "En validación".
### Agregado
- **Seguimiento de las fallas** en Ejercicios (entrenador) y en el Portal (atleta):
  - el valor de cada falla antes y ahora, y si se acercó a la referencia con un cambio real (IC sin superposición);
  - las fallas ya corregidas desde la sesión anterior.
- `GET /api/portal/me` agrega `previousAnalysis`: el análisis anterior de la misma versión del IPT.
### Corregido
- Prescripciones contrarias a lo medido: el zarpazo contra la sobrezancada cuando el pie apoyaba más cerca de la cadera, o el skipping para subir la frecuencia cuando ya era mayor que la referencia.
- Ejercicios: claves de React repetidas cuando había dos hallazgos del mismo tipo.
- Ejercicios: el respaldo "por calibrar" aparecía también en los hallazgos con referencia publicada.
### Pruebas
- cv-service: 77 (+5 en `test_recomendaciones.py`).
- Frontend: 58 y el build.
- Backend: 19 de integración (el portal con `previousAnalysis`), `node:test` y 7 de Jest.
- Revisión en 390×844, en oscuro y claro, de Ejercicios y el Portal, con análisis v3 sintéticos inyectados solo en el navegador de prueba. Sin errores de consola.

## [Sin publicar] 2026-11-23: detalle del análisis en cada sección (ADR-026)
### Agregado
- **Inicio**: ritmo del sprint y calidad de la toma del último análisis.
  - Indicadores del equipo: analizados en 30 días, por revisar, ejercicios vencidos y videos en cola.
  - Avisos de ejercicios vencidos y de revisiones pendientes.
- **Ficha del atleta**: perfil deportivo editable (migración 009) y resumen técnico (último y mejor IPT, tendencia y variable recurrente).
- **Historial y Revisiones**: por qué, indicación y error a evitar, con pestañas de variables por fase, paso a paso, ritmo y calidad. Reemplaza el JSON crudo.
- **Comparar**: perfil antes y después y cambio por variable con criterio de IC.
- **Ejercicios**: a qué hallazgo responde cada sugerencia.
- **Subir video**: guía de grabación con esquema.
- **Portal**: foco del atleta en lenguaje simple, ritmo y perfil deportivo.
- **Informe**: ritmo, interpretación, variables por fase y calidad de la toma.
- API:
  - `GET /api/roster` agrega `pendingReviews`, `overdueTasks`, `queuedVideos` y `lastAnalysisAt`.
  - `PUT /api/roster/:id/perfil` (nuevo).
  - `sportProfile` en la ficha y en el portal.
### Cambiado
- Laboratorio, Comparar e Informe se cargan en diferido: bundle principal de unos 422 kB.
### Corregido
- Desborde horizontal en Subir video a 390 px, causado por el selector de atleta.
- La diferencia con el análisis anterior (Inicio, Portal, XP) restaba IPT de versiones distintas (por ejemplo, v3 − v2). Ahora solo compara análisis de la misma versión.
### Pruebas
- Frontend: 55 (`detalle-analisis.test.mjs` y pendientes del equipo).
- Backend: 58 + 7 (`perfil-deportivo.test.js`).

## [Sin publicar] 2026-11-23: gráficos del IPT e informe de sesión en PDF (ADR-025)
### Agregado
- **Perfil por variable**: barras con el z de cada variable frente a la referencia, en el Inicio del entrenador, el Portal del atleta y el informe.
- **Evolución del IPT** con el IC 95 % de cada sesión y las bandas de 1 y 2 DE.
  - Aparece en el Inicio, en Ficha de progreso, en Sesiones, en Evolución y en el Portal.
  - Solo grafica sesiones con IPT v3 e indica si un cambio es real (IC sin superposición).
- **Informe de sesión** en `/informe`, que se descarga como PDF desde el navegador.
  - Incluye datos del atleta, IPT, fases, perfil, evolución, hallazgos, observación del entrenador, ejercicios y referencias.
- API del portal: `iptVersion`, `ic95` y `provisional` por sesión.
- Pruebas del frontend: de 38 a 47 (`tests/informe-ipt.test.mjs`).

## [Sin publicar] 2026-11-19: IPT v3, índice de perfil técnico (ADR-024)
### Cambiado
- **IPT v3 = 100 − 10 · RMS(z)** sobre las variables cinemáticas comparables con la referencia de Miyashiro et al. (2019).
  - Usa la escala del Gait Deviation Index (100 = referencia, 10 puntos = 1 DE) y la agregación sin pesos del Gait Profile Score.
  - Se eliminan los pesos 35/25/25/15, la escala lineal de 1 a 4 DE y los cortes 75/90 de diseño.
- Cada IPT trae su **IC 95 %** (bootstrap de los pasos) y su **perfil** (z y aporte de cada variable).
  - El IC se muestra en el Inicio, el Portal y el Laboratorio.
- La simetría entre pasos (A/B) usa la misma escala y no entra al IPT.
- Categorías derivadas de la escala: ≥ 90 (menos de 1 DE), 80–90 (1 a 2 DE) y < 80 (más de 2 DE). Las medallas pasan a 80 y 90.
- Los hallazgos ya no dependen del IPT: una variable fuera de la referencia se informa aunque no haya variables suficientes para el índice.

## [Sin publicar] 2026-11-19: medición por paso sin rótulos de pierna e IPT v2 referenciado (ADR-023)
### Agregado
- `cv-service/cinematica_eventos.py` mide paso a paso **sin depender de los rótulos izquierda/derecha de MediaPipe**, que en vista lateral intercambia las piernas.
  - El contacto se detecta con el pie más bajo; la pierna de apoyo y la de recobro se identifican por su posición.
  - Mide la rodilla, el muslo y la distancia cadera-pie en el contacto y en el despegue; la rodilla mínima y la elevación del muslo en el recobro; y la frecuencia de paso y los tiempos de apoyo y vuelo.
  - Cada variable trae su estadística: n, media, DE, CV e IC 95 %.
- Reglas físicas y de calidad:
  - el pie toca el suelo por delante de la cadera;
  - la secuencia de contactos se limpia con el ritmo dominante (programación dinámica): los pasos perdidos cortan la secuencia sin inventar contactos;
  - se exige regularidad de los pasos;
  - se detectan apoyos inestables (pies en el borde de la imagen);
  - se reconoce cuando el video es un trote y no un sprint.
- Simetría por pasos alternos: se comparan los pasos de la pierna A con los de la B, sin afirmar cuál es la izquierda.
- `referencias.REFERENCIA_MAXIMA_VELOCIDAD`: valores publicados de Miyashiro et al. (2019), velocistas varones con video 2D en máxima velocidad.
- Comparación con la referencia: una variable es "alteración" solo si se aleja más de 2 DE y además la diferencia supera el error del método (14,6°). Si no es comparable, se informa el motivo.
- Cámara lenta: selector ×2/×4/×8 al subir el video y en el Laboratorio. Se guarda en la nueva columna `athlete_video_uploads.slow_motion_factor` (migración 008).
- Laboratorio: tabla "Estadística por paso" con cada variable, su referencia, su estado y los motivos.
- `test_cinematica_eventos.py`: 18 pruebas. Se agregaron al CI.

### Cambiado
- **IPT v2:** cada variable se puntúa por su distancia a la referencia (z). Los sectores son Propulsión, Recobro, Contacto y Simetría. El IPT v1 queda solo como `ipt_v1_diseno`.
- Los hallazgos y las recomendaciones salen de la comparación con la referencia, no de las ventanas de diseño. Se agregó el tipo "contacto" (sobrezancada), que se asocia al ejercicio de zarpazo.
- El video se analiza cuadro a cuadro, hasta 240 cuadros/s. Antes se submuestreaba a 15.
- El filtro de rodilla imposible bajó de 30° a 20°.
- En el Laboratorio, el desglose del IPT se arma con los datos, con cada variable y su referencia. Ya no muestra los objetivos 165°–175° y < 70° escritos en el código.

### Corregido
- La ventana de 165°–175° en el empuje contradecía la literatura (155,4 ± 4,8° al despegue) y podía marcar como déficit una técnica normal.
- `main.py` emitía mensajes sin respaldo: "Excelente transferencia propulsiva", "esperado >160°" y "Prescribir Skipping unilateral".
- El Laboratorio guardaba un IPT de 0 cuando el análisis no producía puntaje.
- Si ningún dato del video se puede comparar con la referencia, ya no se calcula un IPT. Se informa el motivo concreto.
- Una sesión sin IPT ahora se guarda igual, con la estadística medida y el motivo. Antes la cola la descartaba.
- La simetría por rango de movimiento usaba los rótulos izquierda/derecha de MediaPipe, que no son fiables en vista lateral. Podía generar falsas alertas de "simetría baja" en el Inicio. Ahora se marca como no válida.
- El Laboratorio analizaba como máximo 90 cuadros, uno de cada tres. Ahora analiza el video completo, cuadro a cuadro.
- **Vistas del entrenador y del atleta sincronizadas.** Leen el análisis con la misma lógica (`services/analisisSesion.js`) y el mismo catálogo de ejercicios (`services/catalogoEjercicios.js`).
  - Mismo "último análisis": la sesión más reciente que ya tiene análisis. Antes, el Inicio tomaba la última con IPT, Ejercicios la última aunque estuviera en cola y el Portal la última con análisis.
  - Mismos ejercicios: los del catálogo que corresponden a los hallazgos. Antes, el atleta veía el plan fijo del sector con menor puntaje aunque no hubiera hallazgos, y el entrenador veía otros ejercicios. El Laboratorio sigue la misma regla.
  - La diferencia de IPT del Portal ahora se calcula contra el análisis anterior, igual que el Inicio. Antes era contra el primero, aunque decía "desde tu sesión anterior".
  - Un video sin IPT se muestra en ambas vistas con su motivo. En el Inicio genera el aviso "Último video sin IPT".
  - La simetría por rótulos ya no se muestra ni genera alertas o medallas, tampoco en análisis antiguos. Se usa la simetría entre pasos alternos, también en Comparar.
  - El Inicio y Ejercicios del entrenador se actualizan cada 15 s, como las vistas del atleta.
  - El texto "Fórmula IPT" del Portal describía la fórmula antigua.

## [Sin publicar] 2026-11-17 — nuevo diseño visual (etapa 3: resto de pantallas) y funciones que fingían funcionar
### Cambiado
- Comparar: selectores de atleta, "Antes" y "Después"; tarjeta con el IPT antes y después; grilla de cambios por medición, y videos con el esqueleto. Se quitaron las frases de "Impacto", que afirmaban beneficios aunque la medición empeorara, y el veredicto entre comillas.
- Ejercicios: un solo diseño con el plan sugerido (mediciones, confianza plegable, hallazgos y ejercicios) y un catálogo con tarjetas y "Cómo hacerlo" plegable. Se reemplazó la paleta azul marino propia.
- Revisiones, Seguimiento, Clubes y Evolución: títulos cortos, el banner promocional pasa a una fila de cifras, las acciones de los formularios dejan de ser naranjas, y en Revisiones el formulario para vincular un ejercicio queda plegado.
- Laboratorio de captura: siempre en oscuro, con la paleta del sistema en vez del neón, sin emoji ni brillos, y pestañas "Cámara" y "Subir video".
- Ajustes: solo opciones reales (cuenta, tema, club, instalar la app y cerrar sesión).
- ADR-022: sistema visual y orden de las pantallas.

### Corregido
- Ajustes mostraba "Configuración guardada localmente" sin guardar nada, y tenía avisos de notificaciones sin efecto.
- Ejercicios: si la API fallaba, la asignación se guardaba en el navegador del entrenador y se informaba "asignado exitosamente". El plan completo también informaba éxito aunque fallara. Ahora se muestra el error real y se dice cuántos ejercicios se guardaron.
- Ejercicios: el modal de asignación ofrecía dos atletas inventados ("Martín San Martín" y "Javiera Soto", ids 1 y 2), y la dosis y las instrucciones editadas no se enviaban.
- Atletas: el formulario pedía una categoría que el backend descartaba. Ahora la categoría se calcula desde la edad (`services/categoria.js`) y los filtros funcionan.
- Laboratorio: "Validado UCT" decía lo contrario del análisis (`experimental_no_validado`). Ahora dice "Experimental · sin validación externa".

### Agregado
- `tests/categoria.test.mjs` (3 pruebas). El frontend pasa de 34 a 37 pruebas.
- `hooks/useInstallPrompt.js`: botón "Instalar" real en Ajustes cuando el navegador lo permite.

## [Sin publicar] 2026-11-17 — nuevo diseño visual (etapa 2: Inicio, Atletas, Grabar y Portal)
### Cambiado
- Inicio del entrenador: título "Tu equipo" con la fecha, selector de atleta y una tarjeta protagonista con el IPT del último análisis, la diferencia con la sesión anterior, la confianza del análisis, la flexión de rodilla, la simetría y el sector a trabajar. Debajo, "Requiere atención" (simetría bajo 60 %, análisis de confianza baja y consentimientos pendientes) y tres cifras del equipo. Se quitó el banner "Cada sesión cuenta una historia de progreso". La lógica está en `services/resumenEquipo.js` y reutiliza `extraerMetricasSesion`.
- Atletas: lista compacta con el IPT en grande, buscador de ancho completo y filtros en una fila desplazable en el celular; "Atletas de mis clubes" pasa al final. La ficha lateral muestra el nombre en grande y pestañas cortas (Resumen, Apoyo, Consentimiento).
- Grabar o subir: título "Grabar pasada" (entrenador) o "Subir video" (atleta), tres pasos de cómo grabar y el consentimiento como etiqueta junto al selector, en vez del banner de formatos.
- Portal del atleta: indicador semicircular del IPT con la acción "Subir video de carrera", estado (consentimiento, sesiones, nivel y XP), sesiones con el sector a trabajar, plan sugerido por el último análisis y medallas con su avance.

### Corregido
- Atletas: si faltaba la edad se mostraba "15 años", y si faltaba la categoría, "Sub-16". Ahora dice "Sin registrar" y no se cuenta en ningún filtro de categoría.
- Portal del atleta: las medallas salían sin nombre ni descripción (se leían `name`/`description` en vez de `title`/`detail`); el nivel usaba un campo inexistente, y si faltaba el club se mostraba "MetaHub Track Academy".

### Agregado
- `tests/resumen-equipo.test.mjs`: 6 pruebas del último análisis y de los avisos del Inicio. El frontend pasa de 28 a 34 pruebas.

## [Sin publicar] 2026-11-17 — nuevo diseño visual (etapa 1: base y navegación)
### Cambiado
- Estilo de app deportiva: tema oscuro por defecto (el claro sigue disponible en Ajustes), títulos grandes en Barlow Condensed, cifras protagonistas, tarjetas lisas sin sombra, botones tipo píldora y un único acento naranja para la acción principal. Todo vive en `src/sport-theme.css`, que redefine las variables antiguas para que las pantallas existentes adopten la paleta.
- Navegación: el menú lateral pasa de 12 enlaces sueltos a 4 grupos (Equipo, Análisis, Entrenamiento, Organización) con nombres en español. En el celular, barra inferior de 5 pestañas con "Grabar" (entrenador) o "Subir" (atleta) al centro y un menú "Más" agrupado.
- El selector Claro/Oscuro sale del encabezado de cada pantalla y del inicio de sesión, y pasa a Ajustes › Apariencia.
- Se quitaron los emoji del selector de rol del inicio de sesión y los degradados de los banners, del portal del atleta y de la pantalla de grabación.

### Corregido
- Portal del atleta: la nota "Fórmula IPT" tenía fondo blanco fijo y quedaba ilegible en tema oscuro.
- Grabar o subir: las opciones "Grabar con la cámara" y "Elegir video" tenían fondo blanco fijo en tema oscuro.

## [Sin publicar] 2026-11-17 — movimiento: carga diferida, pruebas y ADR-021
### Cambiado
- Framer Motion se carga con `LazyMotion` (`domMax` en un chunk aparte). El bundle principal baja de 534,9 kB a 440,9 kB (de 159,6 a 129,9 kB con gzip) y desaparece el aviso de Vite por chunks de más de 500 kB. Los componentes usan `m`, exportado como `motion` desde `components/Motion.jsx`.
- La lógica de los indicadores de avance se separa de `Motion.jsx` en `components/progressState.js`. Un texto de pasos fuera de rango ("0/4", "7/4") ahora se acota en vez de dejar el indicador vacío o con todos los tramos llenos.

### Agregado
- `tests/progress-state.test.mjs`: 9 pruebas de los indicadores de avance (tramos por estado de la cola, `aria-valuenow`, lectura de "2/4: …" y relleno con movimiento reducido). El frontend pasa de 19 a 28 pruebas.
- ADR-021: decisión de usar Framer Motion, reglas de movimiento, el problema de `layoutId` en overlays y la carga diferida.

### Corregido
- Mis atletas: el botón para cerrar la ficha era solo un ícono, sin nombre para lectores de pantalla. Ahora se anuncia como "Cerrar ficha".

## [Sin publicar] 2026-11-14 — sin datos inventados en la interfaz
### Cambiado
- Comparar: el "monito" animado con `Math.sin`/`Math.cos` y la "fase ilustrada" se reemplazan por `PoseComparison`. Este componente muestra el esqueleto que MediaPipe detectó en el video de cada sesión, sincronizado, con avance cuadro a cuadro y velocidad. Bajo los videos quedan las mediciones guardadas de cada sesión, y "Sin medición" ya no lleva la unidad pegada. El selector de atletas ya no muestra "Edad 15" cuando la ficha no tiene edad.
- Laboratorio de captura, cámara: antes la cámara nunca se encendía (`startCamera()` no se llamaba), sobre el visor se dibujaba un esqueleto inventado con ángulos, simetría y "fase" falsos, y había un "asistente IA" con avisos y voz basados en esos números. Al detener aparecía un "informe biomecánico" fijo (158.4°, "Skipping A…"). Todo eso se elimina. Ahora:
  - El botón "Activar cámara" abre la cámara real, con la trasera por defecto y cambio frontal/trasera.
  - Se graba con `MediaRecorder` (MP4 en iOS, WebM en el resto), con un máximo de 120 s.
  - Al detener, la grabación se sube a la misma cola de análisis que "Grabar o subir carrera", con progreso, reintento sin duplicar (mismo `requestId`) y enlace al avance.
  - Se exige consentimiento registrado del atleta.
  - El indicador de nivel usa el giroscopio real. Si no hay lectura, dice "Sin lectura de inclinación"; en iOS se pide el permiso al activar la cámara.
- Laboratorio de captura, subida: el "ONLINE ✓" fijo pasa a ser el estado real de `/api/cv/health`. Los pasos con temporizador ("2/4… 3/4…") no reflejaban el avance real y se reemplazan por un único estado. Las coordenadas sin dato muestran "—" en vez de valores de relleno (0.5598, 178.1°…). El error del servicio de visión muestra su mensaje.

### Corregido
- API: un origen con punto final (`http://localhost.`) respondía "Origen no permitido". Ahora se compara sin el punto, y un dominio parecido (`localhost.atacante.example`) sigue rechazado. Hay una prueba nueva en `security.test.js`.
- Comparar en modo oscuro: el botón "Ocultar Esqueleto" quedaba con texto blanco sobre fondo casi blanco, porque en oscuro `--navy` es claro. Los controles del comparador también tenían fondo claro fijo.
- Comparar en el celular: el botón "Pausar" se cortaba.
- Mis atletas y Ejercicios: los filtros pasan a una segunda línea en vez de cortarse, y el buscador se adapta al ancho.
- Laboratorio de captura en tema claro: "Volver a Sesiones" era blanco sobre blanco.

## [Sin publicar] 2026-11-13
### Agregado
- Entrada única: la raíz `/` sirve la SPA React (`index.html`). Las páginas estáticas antiguas pasaron a `apps/frontend/legacy/` y `/app.html`, `/preview.html` y `/mobile.html` redirigen a `/`.
- PWA instalable: manifest con nombre e íconos (incluido *maskable*), pantalla completa en móvil, service worker con caché de la interfaz (nunca de `/api`) y funcionamiento sin conexión de la interfaz. Probada sin desborde horizontal en 360×640 y 390×844 en las 16 rutas.
- Subida de video para móvil: validación de formato, tamaño y duración antes de enviar, barra de progreso real y opción de cancelar.
- Cola de análisis en segundo plano (PostgreSQL, `FOR UPDATE SKIP LOCKED`) con estados *en cola*, *analizando*, *listo* y *falló*; reintento automático de fallos transitorios con espera creciente y reintento manual. La subida ya no espera al análisis. Migración `007_video_queue_consent.sql`.
- Despliegue de producción: `docker-compose.prod.yml` con Caddy (HTTPS/HSTS), migraciones idempotentes en cada despliegue, respaldo diario verificado con retención, healthcheck por servicio, variables obligatorias sin valores por defecto y guía en `docs/despliegue.md`.
- Pruebas: `security.test.js` (26), `video-pipeline.test.js` reescrita para la cola (14), `video-queue-pg.test.js` contra PostgreSQL (5) y `video-validation.test.mjs` (8). El CI las ejecuta, además de compilar el frontend.

- Panel de consentimiento en la ficha del atleta: registrar, renovar y revocar, con historial y teléfono del apoderado. Antes no había forma en la interfaz de registrar un consentimiento después de crear la ficha.
- Operación: aviso opcional a un monitoreo externo cuando los respaldos se detienen (`BACKUP_PING_URL`) y `deploy/verificar-despliegue.sh` para comprobar un despliegue. ADR-020.
- Scripts `npm test` y `npm run test:pg` (backend) y `npm test` (frontend). La suite de Jest `auth.test.js` vuelve a ejecutarse en el CI.
- Interfaz con movimiento (Framer Motion 11.18.2), sin cambios de funcionalidad. Se aplicó pantalla por pantalla a todas las pantallas de la SPA. Incluye la transición de entrada de pantalla en `Layout`, la entrada escalonada de tarjetas, esqueletos de carga y un indicador animado del avance del análisis (en cola → analizando → listo / falló). Solo se animan `opacity` y `transform`. Con `prefers-reduced-motion` quedan únicamente los fundidos y se detienen las animaciones en bucle. Revisado en 390×844, en tema claro y oscuro. Las piezas comunes están en `components/Motion.jsx` y `motion-ui.css`.
  - Inicio de sesión: indicador deslizante en el selector de rol, error con sacudida breve y botón con estado "Ingresando…" que evita envíos dobles.
  - Captura y análisis: mientras carga, la lista ya no dice "No hay videos cargados". La barra de subida usa `scaleX` en lugar de animar el ancho de `<progress>` y mantiene `role="progressbar"`.
  - Inicio (`ScopedRoster`, compartido con Sesiones, Prioridad, Ficha de progreso y Clubes): los mensajes "Cargando…" se reemplazan por esqueletos con la forma del panel. Los indicadores y la ficha entran escalonados y el valor del último IPT cambia con un fundido.
  - Mis atletas: esqueletos de tarjeta, grilla que se reordena con animación al filtrar, drawer y modal con entrada y salida, y pestañas del drawer con subrayado animado. Los filtros ya no muestran "(0)" mientras carga. Las pestañas no usan `layoutId`, porque dentro de un `AnimatePresence` que sale deja el drawer montado e invisible sobre la pantalla, bloqueando los toques.
  - Ejercicios: el catálogo se reordena con animación al filtrar, los hallazgos y ejercicios prescritos entran escalonados, y el modal de asignación tiene entrada y salida.
  - Comparar, Seguimiento, Revisiones, Clubes, Mi evolución, Portal del atleta y Ajustes: tarjetas con entrada escalonada (la escalona `Layout`) y esqueletos en lugar de los textos "Cargando…". En Comparar ya no aparece el aviso "menos de 2 sesiones" mientras cargan.
  - Laboratorio de captura: indicador por pasos ("Paso 2 de 4") en lugar del ícono girando, barras de sectores del IPT con `scaleX` en vez de `width`, cuenta regresiva con salto del número, y modales del asistente y del diagnóstico con entrada y salida.
  - CSS: los 15 `transition: all` de `styles.css` y las transiciones de color, borde y sombra de `motion.css` quedan solo en `transform`/`opacity`. Los cambios de color al pasar el cursor ahora son instantáneos.

### Corregido
- Portal del atleta: la grilla en línea `1fr 340px` desbordaba hasta 537 px en un celular de 390 px. Ahora pasa a una columna bajo 1024 px.
- Laboratorio de captura: la pestaña "Subir Video (Extracción MediaPipe Real)" cortaba el texto por su alto fijo de 42 px.
- Modo oscuro: la cabecera, las pestañas y el pie de la ficha del atleta eran blancos con texto claro, y había colores fijos ilegibles en la página de atletas. En el celular, la ficha usa el alto visible (`100dvh`) para que el pie no quede bajo la barra del navegador.
- La vista previa de la cámara desbordaba horizontalmente en pantallas de 360 a 390 px.
- La pantalla de ejercicios pedía sesiones del atleta con id 1 aunque no perteneciera al entrenador.
- Las pruebas ya no sobrescriben `apps/api-backend/data/database.json`.
- El servicio de respaldo se detiene de inmediato con `docker stop`.
- `athleteVideoController.js` reescrito con formato legible, sin cambios de comportamiento.

### Seguridad
- Se eliminó una contraseña maestra: `password123` y `123456` abrían **cualquier** cuenta.
- Límites de tasa en inicio de sesión, registro, subida de videos y análisis directo (429 con `Retry-After`).
- Validación de entradas en registro, inicio de sesión, fichas de atleta y consentimientos. El cuerpo JSON se limita a 2 MiB y las contraseñas nuevas exigen 8 caracteres o más.
- CORS restringido a orígenes explícitos (antes `*`). Cabeceras de seguridad en la API y CSP en el frontend.
- Los errores 5xx ya no exponen mensajes internos. Lo mismo vale para el servicio de visión y para el error que se guarda de un análisis fallido.
- `/api/cv` exige sesión de entrenador y pasa por la API. Antes, cualquiera podía enviar videos al servicio de visión.
- JWT con algoritmo fijo (HS256). En producción, la API no arranca sin `JWT_SECRET` fuerte, `DATABASE_URL` y `CORS_ORIGINS`.
- Consentimiento de menores: exige el nombre del apoderado (no se aceptan valores de relleno) y guarda quién lo registró. `PUT` ya no permite marcar consentimiento sin ese registro. La revocación queda fechada. Un consentimiento vencido o revocado bloquea la subida y el análisis, también de videos ya en cola. Se corrigió un error 500 al consultar consentimientos de una ficha inexistente.

## [Etapa 3] 2026-10-05 a 2026-10-30
### Agregado
- Calidad del video y de los datos (ADR-019, 2026-11-11): chequeos de resolución, cuadros por segundo, duración, nitidez, luz, tamaño del atleta, encuadre, plano lateral, cobertura y rango de rodilla, oclusión y zancadas; una calidad insuficiente bloquea las recomendaciones e indica cómo regrabar.
- Evaluación con referencias (ADR-019, 2026-11-11): bloque `referencias` en las recomendaciones con comparabilidad por métrica, error del método del piloto y advertencia de no normativo; `concordancia.py` para calibrar umbrales con revisión ciega de profesionales (acuerdo, kappa, sensibilidad, especificidad).
- Funcionamiento real (ADR-018, 2026-11-11): el diagnóstico de la pantalla de ejercicios usa solo métricas medidas en el video (antes usaba valores por defecto); motor de recomendaciones con valor, referencia, fuente y estado de respaldo por hallazgo, banda de edad y nivel de confianza; no recomienda con análisis de baja confianza; trazabilidad del video (SHA-256); video de muestra, datos y acceso de demostración deshabilitados salvo configuración explícita; el listado de sesiones del entrenador devuelve el análisis; carpeta de videos fuera del control de versiones.
- Análisis multiarticular: ángulo de tobillo, inclinación de muslo, pierna y tronco, rango de movimiento y simetría por articulación (rodilla, cadera, tobillo) y simetría multiarticular en el sector 3 del IPT; 3 pruebas nuevas. Ver ADR-017 (2026-10-31).
- Respaldo y estado de cada parámetro del IPT (`referencias` en la respuesta), flexión de cadera informada pero no puntuada (corrige un término que nunca penalizaba), contexto de simetría con la visibilidad por pierna, y análisis de sensibilidad recalculado con la configuración real de la API (2026-10-31). Ver ADR-016.
- Detector de contactos de zancada por máximo local del tobillo, con cadencia, tiempo de zancada y simetría por ciclo; 6 pruebas y campo `stride_analysis` en la respuesta del servicio. Primera versión, sin apoyo medio ni despegue y sin validar (T-10 parcial).
- Política de retención: purga de videos vencidos con plazo explícito (`RETENTION_DAYS`, sin valor por defecto), programada a diario y como script con simulación previa; 4 pruebas contra PostgreSQL real. Ver ADR-015 (T-12).
- Pruebas de las consultas SQL del panel del entrenador contra PostgreSQL real (alcance propio y de club) y job de CI con TimescaleDB (`tests/panel-entrenador-pg.test.js`, T-13).
- Pruebas del panel del entrenador: lista, ficha, permisos y progreso (`tests/panel-entrenador.test.js`, 6 pruebas), ejecutadas por el CI (T-13).
- Lógica de comparación de sesiones separada de la vista (`metricasSesion.js`) y 6 pruebas automatizadas; el CI las ejecuta (T-06).
- IPT con entradas robustas (percentiles 95 y 5), estado experimental explícito, advertencia de umbral y análisis de sensibilidad (`analysis/sensibilidad_ipt.py`). Ver ADR-014.
- Simetría de sesión por pierna (rango de movimiento de rodilla), independiente de la fase de la zancada; se declara no evaluable con pocas muestras y se excluye del IPT en ese caso. Ver ADR-013 (T-10, primera versión).
- Pipeline real de MediaPipe PoseLandmarker con análisis de video completo, submuestreo configurable y esqueleto sobre el video (`91b96c7`, `8b6394b`). Ver ADR-005.
- Carga de video con validación de formato y tamaño, idempotencia, consentimiento obligatorio y permisos por rol (`8b6394b`).
- Fecha de nacimiento con edad dinámica y tabla de consentimientos (`2683a4e`).
- Seguimiento y sincronización alumno–entrenador (`bfd71c5`).
- Persistencia real, roles independientes y grabación de pasadas (`f96e679`).
- Cámara en vivo, tres fases e índice IPT (`636bc65`).
- Pruebas: permisos de video (5) y geometría de pose (5) (`8b6394b`).
- Filtro de calidad en el servicio de visión: solo puntos con visibilidad/presencia ≥ 0,4 y dentro del encuadre, descarte de rodillas < 30°, `valid_rate_pct` y `low_confidence` (2026-10-30). Ver ADR-011.
- Corrección de la proporción de imagen: ángulos calculados en píxeles, y `image_width`/`image_height` en `/api/cv/metrics` (2026-10-30). Ver ADR-012.
- Pruebas de integración del servicio de visión (9) y del flujo de video T-05 (6, `apps/api-backend/tests/video-pipeline.test.js`) (2026-10-30).
- `analysis/medir_rendimiento_cv.py` (rendimiento) y `analysis/prueba_carga_cv.py` (carga) (2026-10-30).
- CI ampliado a las 9 suites; README reescrito (2026-10-30).
- `JWT_SECRET` obligatorio en `docker-compose.yml` (se retira el valor por defecto) y `.env.example` (2026-10-30).
- `analysis/validar_kinovea.py` (MAE, RMSE, Bland-Altman, ICC) y planillas de anotación en `analysis/kinovea/` (2026-10-30).
### Cambiado
- Conexión del frontend con la API y CRUD de atletas (`5500fad`).
- Rediseño visual y temas claro/oscuro (`4965d6f`, `8b6394b`).
### Fuera de alcance (diferido, ver ADR-010)
- Asistente IA basado en reglas y vistas complementarias (`216e5c0`, `4965d6f`).
### Eliminado
- `RESUMEN_CAMBIOS_METAHUB_UCT.txt` (`7b1b39b`) y `CHANGELOG.md` (`baacae4`); este archivo lo reemplaza.

## [Etapa 2] 2026-09-25 a 2026-10-01
### Agregado
- Estructura inicial de `frontend`, `cv-service` y `api-backend` (`b1a19d4`).
- PWA React, API con autenticación JWT e inicio de sesión de entrenador (`7bf3b10`, `93b90fe`).
- Endpoints de atletas y sesiones, con pruebas (`57f4e42`).
- Esquema PostgreSQL con hypertable TimescaleDB, T-09 (`6b5e204`).
- Docker Compose, T-08 (`1306e7d`).
- bcrypt costo 12, JWT 15 min, motor biomecánico, CI y documentación (`539284a`).
- Navegación y vistas responsivas (`12f67c9`).
