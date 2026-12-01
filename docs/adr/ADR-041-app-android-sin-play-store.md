# ADR-041: app Android sin Play Store

- **Estado:** aceptado (2026-12-01)
- **Relacionado:** ADR-040 (sesiones renovables y tiempo real), ADR-038 (lanzamiento).

## Contexto
Se pidió una app Android (APK) que se descargue directo en el celular, **sin Play Store**, conectada a la misma base y en tiempo real entre atleta y entrenador.

## Decisión
1. **Capacitor 9** empaqueta la misma interfaz React (`apps/frontend/android`). No se reescribe nada:
   - `capacitor.config.json` con `appId` `cl.metahub.app`;
   - la interfaz se sirve desde `https://localhost` dentro de la app.
   - Permisos: internet y cámara (Laboratorio de captura), sin micrófono.
2. **Dirección del servidor** (`services/conexion.js`):
   - en la web es el mismo origen;
   - en la app es la que trae el APK (`VITE_SERVIDOR_APP` al compilar) o la que el usuario escribe en **Servidor**: se comprueba que responda `/api/health` como MetaHub y se puede cambiar desde Ajustes o el inicio de sesión. Al cambiar de servidor se vuelve a iniciar sesión.
   - **http** se permite solo para pruebas en la red local y la app lo advierte. En producción se usa https.
3. **CORS:** la API acepta el origen `https://localhost` (el de la app) en desarrollo y en producción. El token viaja en la cabecera, y las llamadas siguen exigiendo sesión y permisos.
4. **Compilación reproducible sin instalar nada en el equipo:**
   - imagen `apps/frontend/android-build` con Java 21 (Eclipse Temurin) y las herramientas del Android SDK descargadas de Google; Gradle baja el resto al aceptar las licencias;
   - un solo comando: `bash apps/frontend/scripts/compilar-apk.sh [servidor] [versión]`.
   - El `versionCode` crece con la fecha y la hora, para que Android acepte cada actualización.
5. **Firma:** el almacén de claves `metahub-release.jks` y su contraseña (`clave.env`) viven **fuera del repositorio**, en `~/.metahub-android`. Sin ese almacén no se puede publicar una actualización que Android acepte sobre la app instalada, por lo que hay que respaldarlo.
6. **Distribución desde el propio servidor:**
   - el APK y su ficha (`metahub.json`: versión, tamaño, SHA-256 y fecha) quedan en `public/descargas/`, que la imagen web publica en `/descargas/`;
   - nginx sirve el APK como `application/vnd.android.package-archive` (descarga) y revalida la ficha;
   - la página **«App para Android»** (`/#/app-android`, enlazada desde el inicio de sesión y Ajustes) ofrece la descarga, los pasos para instalar, la dirección a escribir y la huella para verificar el archivo;
   - el APK no se versiona en git.
7. Dentro de la app no se registra el *service worker* de la PWA: los archivos ya vienen en el APK.

## Verificación
- **APK 1.0.0 compilado y firmado** (1,7 MB). `apksigner` verifica la firma v2 con el certificado del almacén (SHA-256 `a0db6a8d…f2d4`). `aapt2` muestra `cl.metahub.app`, minSdk 26 (Android 8), targetSdk 37 y los permisos de internet y cámara.
- **CORS:** la app (`https://localhost`) obtiene 204 con su origen permitido, y un origen ajeno obtiene 403.
- **Descarga:** el APK se sirve con el tipo correcto, también por la IP de la red local, y la página muestra versión, tamaño y huella.
- **Pantallas en 390×844, sin errores:** «App para Android» y «Servidor» (prueba y guarda la dirección, y vuelve al inicio de sesión).
- **Corregido durante la prueba:** el APK habría incluido la carpeta de descargas (con la versión anterior de sí mismo) y un botón de descarga tenía el texto sin contraste.
- **No verificado:** la instalación y el uso en un celular real. No hay emulador en el equipo. Ver `docs/app-android.md` para probarlo.

## Pendiente
- «Compartir con MetaHub» desde la galería (para subir el video original con su cámara lenta) y notificaciones. Requieren complementos nativos.
- Versión para iPhone: Capacitor lo permite, pero requiere un Mac y una cuenta de Apple Developer.
