# App Android de VeloPist (antes MetaHub), sin Play Store

La app es la misma interfaz web empaquetada con Capacitor (ADR-041). Se descarga desde el propio servidor de VeloPist, en `https://<dominio>/#/app-android`.

## Compilar y publicar el APK

Requisitos: Node y Docker. Java y el Android SDK van dentro de la imagen `apps/frontend/android-build` y no se instalan en el equipo.

```bash
# Con la dirección de producción incluida (la app no la pide al abrirse):
bash apps/frontend/scripts/compilar-apk.sh https://metahub.tucolegio.cl 1.0.1
# Sin dirección (la app la pide la primera vez):
bash apps/frontend/scripts/compilar-apk.sh "" 1.0.1
```

El resultado queda en `apps/frontend/public/descargas/`: `metahub-<versión>.apk` y `metahub.json`. Después, reconstruya la imagen web para publicarlo:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build frontend
```

La primera compilación descarga Gradle y el SDK (unos 10 minutos). Las siguientes usan la caché de los volúmenes `metahub-gradle-cache` y `metahub-android-sdk`.

## Clave de firma: respáldela

Android solo acepta una actualización si viene firmada con **la misma clave** que la app instalada.
- **Dónde está:** la clave está en `~/.metahub-android/` (`metahub-release.jks` y `clave.env`, con la contraseña), fuera del repositorio.
- **Respaldo:** guarde una copia de esos dos archivos en un lugar seguro fuera del computador.
- **Si se pierde:** cada persona tendrá que desinstalar la app y volver a instalarla.

Para crearla en otro equipo (solo si no existe una):
```bash
mkdir -p ~/.metahub-android && P=$(openssl rand -hex 24) && echo "METAHUB_KEYSTORE_PASSWORD=$P" > ~/.metahub-android/clave.env
docker run --rm -v ~/.metahub-android:/claves -e P="$P" metahub-android-build \
  keytool -genkeypair -keystore /claves/metahub-release.jks -alias metahub -keyalg RSA -keysize 4096 \
  -validity 10000 -storepass "$P" -keypass "$P" -dname "CN=MetaHub, O=MetaHub, C=CL"
```

## Instalar en un celular

1. En el celular, abra `https://<dominio>/#/app-android` y toque **Descargar**.
2. Abra el archivo y, si Android lo pide, permita **instalar apps de esta fuente**.
3. Abra VeloPist:
   - si no trae la dirección, escriba la del servidor (la misma de la página);
   - después, inicie sesión.

La sesión dura 30 días mientras se use la app (ADR-040). Lo que haga el atleta o el entrenador aparece al instante en la app del otro.

**Prueba en la red local** (sin dominio): con MetaHub corriendo en el PC (`docker compose up -d`) y el celular en el mismo Wi-Fi, abra `http://<IP del PC>/#/app-android`. En la app, escriba `http://<IP del PC>` como servidor; la app advierte que la conexión no va cifrada. Si el celular no llega, permita el puerto 80 en el firewall de Windows para redes privadas.

## Actualizar
Compile con una versión mayor y publique. El `versionCode` crece solo con la fecha. Cada persona descarga e instala encima, sin desinstalar, y sus datos se conservan porque están en el servidor.
