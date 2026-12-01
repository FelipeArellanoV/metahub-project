# ADR-038: preparación para el lanzamiento

- **Estado:** aceptado (2026-12-01)
- **Relacionado:** ADR-020 (producción), ADR-033 (asistente), ADR-036 y ADR-037 (videos en condiciones reales).

## Contexto
Antes de un lanzamiento piloto con usuarios reales se revisaron el despliegue, la seguridad, los datos de menores, las dependencias y las pantallas. La infraestructura ya estaba resuelta: HTTPS con Caddy, variables obligatorias, migraciones, respaldos diarios, *healthchecks*, red interna, CSP, límites de intentos y purga de videos por plazo. Faltaba lo siguiente.

## Hallazgos y decisiones
1. **Al eliminar una ficha, sus videos quedaban en el disco para siempre (defecto grave).**
   - La base borraba en cascada las cargas, y la purga por plazo solo encuentra los archivos a través de esas filas.
   - Ahora `deleteAthlete` lee los nombres de archivo antes de borrar y elimina el video y su trayectoria (`borrarArchivosDeCargas`).
   - Además, un **barrido diario de huérfanos** (`purgarHuerfanos`) borra los archivos con formato de la API que no tienen registro y tienen más de 6 h: fichas eliminadas por otra vía o subidas interrumpidas. Funciona aunque no haya `RETENTION_DAYS`.
   - Se verificó en la base de desarrollo: se creó un atleta adulto de prueba, se subió un video por la cola, se eliminó la ficha y no quedaron archivos ni filas.
2. **Versiones de Python sin fijar.**
   - `requirements.txt` usaba `>=`, así que al reconstruir en el servidor se podía instalar otro MediaPipe u OpenCV y las mediciones cambiarían sin aviso. Al reconstruir apareció justo eso: `opencv-contrib-python` subió solo a la 5.1, junto a `opencv-python-headless` 5.0, y ambos aportan `cv2`.
   - Ahora todo queda fijo en las versiones con que pasan las pruebas.
3. **Vulnerabilidad moderada en react-router 6** (redirección abierta, GHSA-wrjc-x8rr-h8h6).
   - Se actualizó a 7.18.7. La API que usa la app no cambia y `npm audit` queda sin vulnerabilidades.
   - Se revisaron 19 pantallas, de entrenador y de atleta, en 390×844: sin errores de consola y sin desborde horizontal.
4. **Faltaba una página de privacidad.** Se agregó `/privacidad`, pública y enlazada desde el inicio de sesión y Ajustes.
   - Describe lo que la app hace de verdad, y cada afirmación se verificó en el código: qué datos guarda, quién los ve (los entrenadores del club solo consultan), plazo y eliminación, respaldos sin videos y **sin cifrar** (por eso no se afirma que lo estén), y qué se envía al asistente.
   - El responsable, el contacto y el plazo vienen de `GET /api/privacidad`, a partir de `DATA_CONTROLLER_NAME`, `DATA_CONTACT_EMAIL` y `RETENTION_DAYS`. Las dos primeras son obligatorias en producción: sin ellas, Compose no arranca.
5. **Guía de grabación:** la distancia pasa de 10 m a 5–6 m, para que calce con el chequeo de tamaño. Se agregaron la partida lanzada, una sola persona en la imagen y no enviar por WhatsApp (ADR-037).
6. **Detalles:**
   - los números usan coma decimal en todas las pantallas (antes «78.1» en el Inicio);
   - el ejemplo de correo del inicio de sesión es neutro («tu@correo.cl»), no de la UCT.

## Pendiente (lo decide la institución o el equipo, no el código)
- **Revisión legal** del texto de `/privacidad` y del consentimiento, y definir responsable, contacto y plazo de conservación.
- **Servidor y dominio:** desplegar, correr `deploy/verificar-despliegue.sh` y probar una restauración (`docs/despliegue.md`, sección 10).
- **Recuperar la contraseña:** no existe. Requiere un servicio de correo (SMTP). Mientras tanto, el entrenador puede recrear el acceso de un atleta, pero un entrenador que olvide su contraseña no tiene cómo recuperarla.
- **Registro de entrenadores abierto:** cualquiera puede crear una cuenta de entrenador. Para un piloto conviene registrar solo por invitación.
- **Pruebas en celulares reales:** iPhone y Android, instalación de la PWA, videos `.MOV`, cámara lenta e informe en PDF.
- **Sesión en `localStorage`** (ADR-020): la CSP estricta reduce el riesgo, y pasar a cookies `HttpOnly` sigue como mejora.
- **Respaldos cifrados y copia fuera del servidor**, si la institución lo exige.
- **El IPT sigue «en validación»** y la app lo dice. Lanzar como piloto hasta la jornada contra Kinovea.
