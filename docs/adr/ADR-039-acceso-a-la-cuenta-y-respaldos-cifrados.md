# ADR-039: acceso a la cuenta y respaldos cifrados

- **Estado:** aceptado (2026-12-01)
- **Relacionado:** ADR-020 (producción), ADR-038 (preparación para el lanzamiento).

## Contexto
ADR-038 dejó pendientes tres cosas para un lanzamiento:
- no había forma de recuperar una contraseña olvidada;
- cualquiera podía registrarse como entrenador;
- los respaldos de la base (con datos de menores) se guardaban sin cifrar.

## Decisión
1. **Registro de entrenadores según la instalación** (`REGISTRO_ENTRENADORES`):
   - `codigo` (por defecto en producción): se pide el código de invitación `CODIGO_REGISTRO`, que la institución entrega a sus entrenadores. Se compara en tiempo constante. La API no arranca si el código tiene menos de 12 caracteres.
   - `cerrado`: no se crean cuentas desde la página.
   - `abierto`: valor por defecto en desarrollo.

   `GET /api/auth/config` informa la política, y el inicio de sesión pide el código o explica que el registro está cerrado.
2. **Recuperar la contraseña** (`services/cuentaAcceso.js`, migración 012 `password_resets`):
   - El enlace tiene 32 bytes aleatorios. Se guarda **solo su hash SHA-256**, vence en 30 minutos, sirve una vez (se marca como usado en la misma consulta) y uno nuevo anula los anteriores.
   - «¿Olvidaste tu contraseña?» responde lo mismo exista o no la cuenta, y limita los pedidos por IP y por correo. El correo sale por SMTP (`SMTP_URL`, `MAIL_FROM`, con nodemailer 10.6.2, sin vulnerabilidades conocidas).
   - **Sin correo configurado:**
     - la pantalla lo dice antes de pedir el correo;
     - el administrador genera el enlace con `scripts/enlace-restablecer.js <correo>`;
     - el **entrenador responsable** puede generar desde la ficha un enlace para su atleta (`POST /api/athletes/:id/enlace-acceso`). Solo funciona con cuentas de atleta y solo para sus propios atletas.
   - Las sesiones duran 15 minutos, así que una sesión abierta antes del cambio vence sola.
3. **Respaldos cifrados** (`BACKUP_PASSPHRASE`, recomendada):
   - La imagen del respaldo pasa a ser la de la base más OpenSSL (`deploy/backup/Dockerfile`).
   - Con la frase definida, cada respaldo se cifra con AES-256-CBC y clave PBKDF2 de 200 000 iteraciones (`metahub-*.dump.enc`). Antes de darlo por bueno, se comprueba que se descifra y se lista.
   - Sin la frase, el respaldo queda como antes.
   - El procedimiento para restaurar un respaldo cifrado está en `docs/despliegue.md`.
4. **Defecto previo corregido:** la lista de atletas desde PostgreSQL no devolvía `hasAccount`, así que toda ficha decía «Sin cuenta vinculada» aunque el atleta tuviera cuenta.

## Verificación
- **Pruebas:**
  - backend: 20 + 83 + 7, con `cuenta-acceso.test.js` (política de registro, configuración de producción, enlace de un solo uso, que solo se guarde el hash, contenido del correo) y la prueba de seguridad ajustada;
  - frontend: 88 y el build.
- **De punta a punta en desarrollo, con una cuenta temporal ya eliminada:**
  - sin SMTP, «olvidé» responde 403 con la explicación;
  - el script del administrador genera el enlace y la contraseña cambia;
  - reutilizar el enlace da 400;
  - la contraseña antigua da 401 y la nueva 200;
  - en la base solo queda el hash, de 64 caracteres.
- El entrenador generó el enlace de «Atleta Prueba UI» desde la ficha, sin usarlo, y luego se borró.
- **Respaldo cifrado:** con la base de desarrollo, el archivo empieza con `Salted__` y es ilegible sin la frase. Con ella, se descifra y lista sus 37 tablas.
- Pantallas en 390×844, en oscuro y claro, sin errores. Se corrigió el fondo de las páginas públicas en el tema oscuro.
- **No verificado:** el envío por un servidor SMTP real. El envío está probado con un transporte simulado. Hay que probarlo una vez con el proveedor de correo de la institución.

## No incluido
- **Sesión en cookies `HttpOnly`** (ADR-020). Exige cambiar todas las llamadas de la interfaz y agregar protección CSRF. La CSP estricta (sin scripts en línea ni externos) reduce el riesgo de robo del token y las sesiones duran 15 minutos. Queda como mejora.
