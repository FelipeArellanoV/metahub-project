#!/usr/bin/env bash
# Compila el APK de VeloPist (antes MetaHub) y lo deja listo para descargar desde el propio servidor (ADR-041). Sin Play Store.
#
#   bash apps/frontend/scripts/compilar-apk.sh [servidor] [versión]
#     servidor  dirección que la app trae configurada, p. ej. https://metahub.tucolegio.cl (vacío: la pide al abrir)
#     versión   p. ej. 1.0.0 (por defecto, la de apps/frontend/package.json)
#
# Requisitos: Node (para compilar la interfaz) y Docker (Java y el Android SDK van en la imagen
# apps/frontend/android-build, no se instalan en el equipo). La firma usa el almacén de claves de
# $METAHUB_CLAVES (por defecto ~/.metahub-android): metahub-release.jks y clave.env. RESPÁLDELO: sin él no se puede
# publicar una actualización que Android acepte sobre la app ya instalada.
# Resultado: apps/frontend/public/descargas/metahub-<versión>.apk y metahub.json (versión, tamaño y SHA-256), que la
# imagen web publica en https://<servidor>/descargas/ y la página «App para Android» ofrece para descargar.
set -euo pipefail

SERVIDOR="${1:-}"
FRONT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="${2:-$(node -p "require('$FRONT/package.json').version")}"
# versionCode debe crecer en cada publicación: año, mes, día, hora y minuto (cabe en un entero de Android).
CODIGO="$(date -u +%y%m%d%H%M | sed 's/^0*//' | cut -c1-9)"
CLAVES="${METAHUB_CLAVES:-$HOME/.metahub-android}"

[ -f "$CLAVES/metahub-release.jks" ] && [ -f "$CLAVES/clave.env" ] || {
  echo "Falta el almacén de claves en $CLAVES (metahub-release.jks y clave.env). Ver docs/app-android.md." >&2; exit 1; }
if [ -n "$SERVIDOR" ] && ! printf '%s' "$SERVIDOR" | grep -Eq '^https?://[^ ]+$'; then
  echo "El servidor debe ser una dirección completa, por ejemplo https://metahub.tucolegio.cl" >&2; exit 1
fi

echo "== 1/4 Interfaz (servidor: ${SERVIDOR:-se pide al abrir la app}; versión $VERSION, código $CODIGO)"
cd "$FRONT"
VITE_SERVIDOR_APP="$SERVIDOR" npm run build --silent
# El APK no debe llevar dentro la carpeta de descargas (contendría la versión anterior de sí mismo).
rm -rf dist/descargas

echo "== 2/4 Copia de la interfaz al proyecto Android"
npx cap sync android > /dev/null

echo "== 3/4 Compilación y firma (Docker)"
docker image inspect metahub-android-build > /dev/null 2>&1 || docker build -q -t metahub-android-build "$FRONT/android-build" > /dev/null
ruta_docker() { if command -v cygpath > /dev/null; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
MSYS_NO_PATHCONV=1 docker run --rm \
  -v "$(ruta_docker "$FRONT"):/proyecto" \
  -v "$(ruta_docker "$CLAVES"):/claves:ro" \
  -v metahub-gradle-cache:/cache/gradle \
  -v metahub-android-sdk:/opt/android-sdk \
  --env-file "$(ruta_docker "$CLAVES/clave.env")" \
  -e METAHUB_KEYSTORE=/claves/metahub-release.jks \
  -e METAHUB_VERSION_NAME="$VERSION" -e METAHUB_VERSION_CODE="$CODIGO" \
  -w /proyecto/android metahub-android-build \
  sh -c 'yes | sdkmanager --licenses > /dev/null 2>&1; ./gradlew --no-daemon -q assembleRelease'

echo "== 4/4 Publicación en public/descargas"
APK="$FRONT/android/app/build/outputs/apk/release/app-release.apk"
[ -f "$APK" ] || { echo "No se generó el APK firmado." >&2; exit 1; }
DEST="$FRONT/public/descargas"
mkdir -p "$DEST"
rm -f "$DEST"/metahub-*.apk "$DEST"/velopist-*.apk
ARCHIVO="velopist-$VERSION.apk"
cp "$APK" "$DEST/$ARCHIVO"
node -e "
const fs=require('fs'),crypto=require('crypto');
const f=process.argv[1],b=fs.readFileSync(f);
fs.writeFileSync(process.argv[2],JSON.stringify({archivo:process.argv[3],version:process.argv[4],versionCode:Number(process.argv[5]),
 bytes:b.length,sha256:crypto.createHash('sha256').update(b).digest('hex'),fecha:new Date().toISOString(),
 servidorPorDefecto:process.argv[6]||null},null,2)+'\n');
" "$DEST/$ARCHIVO" "$DEST/metahub.json" "$ARCHIVO" "$VERSION" "$CODIGO" "$SERVIDOR"
echo "Listo: $DEST/$ARCHIVO"
cat "$DEST/metahub.json"
