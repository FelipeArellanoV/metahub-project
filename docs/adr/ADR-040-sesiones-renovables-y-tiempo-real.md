# ADR-040: sesiones renovables y tiempo real entre atleta y entrenador

- **Estado:** aceptado (2026-12-01)
- **Relacionado:** ADR-020 (producción), ADR-030 y ADR-035 (carga y plan), ADR-039 (acceso a la cuenta), ADR-041 (app Android).

## Contexto
- **La sesión vencía a los 15 minutos sin renovarse.** El acceso es un JWT de 15 min y no había renovación: la app sacaba al usuario cada 15 minutos. En una app de celular eso es inaceptable, y además impide una conexión en tiempo real duradera.
- **Las vistas de atleta y entrenador se sincronizaban consultando cada 15–20 s.** Lo que el atleta marcaba tardaba en verlo el entrenador, y viceversa.

## Decisión
### Sesiones renovables (`services/sesiones.js`, migración 013 `refresh_tokens`)
- El acceso sigue durando 15 min. Al iniciar sesión o registrarse se entrega además un **token de renovación** (32 bytes aleatorios):
  - en la base solo se guarda su hash SHA-256;
  - **rota en cada uso**;
  - vence a los `SESION_DIAS` días (30 por defecto, de 1 a 365).
- `POST /api/auth/refresh` entrega un acceso nuevo y otro token de renovación. `POST /api/auth/logout` revoca el del dispositivo.
- **Detección de robo:** presentar un token que ya fue *rotado* revoca todas las sesiones de la cuenta. Se guarda el motivo de la revocación (`rotado`, `cierre`, `todas`), así que un token cerrado a propósito simplemente deja de servir y no dispara la alarma. Este caso lo detectó una prueba durante el desarrollo.
- Cambiar la contraseña (ADR-039) revoca todas las sesiones. La limpieza diaria borra los tokens vencidos o revocados hace más de 7 días.
- **Interfaz** (`services/conexion.js`): envuelve `window.fetch` para todas las rutas `/api`, así que las pantallas no cambian.
  - Renueva el acceso cuando le quedan menos de 90 s. Si una llamada responde 401, renueva una vez y la reintenta.
  - Si la renovación falla, cierra la sesión.
  - Una sola renovación a la vez, aunque la pidan varias llamadas simultáneas.
  - La subida de video (XHR) renueva antes de empezar.

### Tiempo real (`services/tiempoReal.js` en la API y en la interfaz)
- **Publicación:** cuando algo cambia, el código llama a `publicar(tipo, { athleteId, sessionId })`:
  - `subida`: en cola, analizando o falló;
  - `analisis`: listo;
  - `revision`;
  - `plan`: creado, marcado o cancelado;
  - `carga`;
  - `colaboracion`: mensajes, citas, tareas y ejercicios de una sesión;
  - `consentimiento`.
- **Transporte:** el aviso viaja por **PostgreSQL `NOTIFY`** (canal `metahub_eventos`). Cada proceso de la API escucha con `LISTEN` y lo reenvía por **Server-Sent Events** (`GET /api/eventos`, autenticado con el token de acceso) a las conexiones de quienes pueden ver al atleta: su cuenta, su entrenador y los entrenadores que comparten club, con la misma regla que `athleteAccess`, consultada en la base en cada aviso.
- **Contenido del aviso:** **no lleva datos personales**, solo el tipo y los identificadores. La pantalla vuelve a pedir sus datos por la API, que aplica sus permisos.
- **Duración de la conexión:**
  - se cierra al vencer el acceso y la interfaz la reabre con el renovado;
  - lleva un latido cada 25 s;
  - admite hasta 6 conexiones por cuenta.
- **Proxies:** nginx tiene una ruta sin búfer para `/api/eventos`. Caddy no comprime esa ruta (`@comprimible`) y hace `flush_interval -1`.
- **Pantallas conectadas:** Inicio y ficha (ScopedRoster), Portal del atleta, Calendario (los dos), Revisiones, Subir video, Ejercicios y Colaboración. Si la conexión se corta, siguen actualizándose cada 15–20 s como antes.

## Por qué no Firebase o Supabase
Habría que rehacer el servidor y llevar datos de menores a una empresa externa, contra lo que dice `/privacidad` y con más trámite legal. PostgreSQL ya ofrece `LISTEN/NOTIFY`.

## Verificación
- **Pruebas:**
  - backend: 20 + 88 + 7, con `sesiones-tiempo-real.test.js` (rotación, detección de robo, cierre de un dispositivo, conexión autenticada, avisos sin datos personales, límite de conexiones) y el aviso de subida en `video-pipeline.test.js`;
  - frontend: 94, con `conexion-tiempo-real.test.mjs` (renovación ante 401 y antes de vencer, cierre si falla y lectura de SSE).
- **De punta a punta, a través de nginx:**
  - el atleta marcó un día del plan;
  - el entrenador recibió los avisos en el momento, y un entrenador sin acceso no recibió nada;
  - en el navegador, el calendario del entrenador (con ese atleta elegido) se recargó solo al instante del cambio (antes, hasta 20 s).
- **Renovación contra la base real:** rota, la reutilización cierra todas las sesiones y en la base solo quedan hashes.

## Consecuencias
- La sesión dura 30 días mientras se use la app, y se cierra de inmediato al cerrar sesión o cambiar la contraseña.
- El token de renovación vive en `localStorage`, como el de acceso. La CSP estricta mitiga el riesgo, y pasar a cookies `HttpOnly` sigue pendiente (ADR-020).
- Varias réplicas de la API funcionan sin cambios: cada una escucha el canal de PostgreSQL.
- **Túneles temporales de Cloudflare (trycloudflare):** retienen la conexión SSE y no entregan nada hasta que se cierra. Se probó el 2026-12-01 quitando el `charset` del tipo de contenido (cambio conservado) y con 8 KB de relleno, y no se resolvió. Por eso la interfaz vigila la conexión: si no llega el aviso inicial en 10 s, o pasan 60 s sin latidos, la corta, marca «sin tiempo real» y reintenta cada 2 min. Las pantallas siguen con su actualización cada 15–20 s. En la red local y en un servidor propio detrás de Caddy, los avisos llegan al instante.
