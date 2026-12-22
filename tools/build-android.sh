#!/usr/bin/env bash
# Gera dist/JogaloReborn.apk a partir de web/ (dist/web) + projeto Android mínimo (WebView).
set -euo pipefail

SDK="${ANDROID_HOME:-$LOCALAPPDATA/Android/Sdk}"

BT="$(ls -d "$SDK"/build-tools/*/ 2>/dev/null | sort -V | tail -1)"
BT="${BT%/}"
[ -x "$BT/aapt2.exe" ] || { echo "Android build-tools não encontrado em $SDK" >&2; exit 1; }
AJ="$(ls "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1)"
[ -f "$AJ" ] || { echo "Android platform (android.jar) não encontrada em $SDK" >&2; exit 1; }

MIN_SDK=23
TARGET_SDK=36
HERE="$(cd "$(dirname "$0")/../android" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
OUT="$ROOT/dist"
APK_NAME="JogaloReborn.apk"

echo "> SDK: build-tools $(basename "$BT") · plataforma $(basename "$(dirname "$AJ")") · minSdk $MIN_SDK · targetSdk $TARGET_SDK"

echo "> empacotando site"
( cd "$ROOT" && node tools/pack-site.mjs )

echo "> sincronizando assets do app"
rm -rf "$HERE/app/src/main/assets/www"
mkdir -p "$HERE/app/src/main/assets"
cp -r "$ROOT/dist/web" "$HERE/app/src/main/assets/www"

cd "$HERE"
rm -rf build
mkdir -p build/gen build/classes build/dex build/res

echo "> aapt2 compile"
"$BT/aapt2.exe" compile --dir app/src/main/res -o build/res.zip

echo "> aapt2 link"
"$BT/aapt2.exe" link -o build/base.apk \
  -I "$AJ" \
  --manifest app/src/main/AndroidManifest.xml \
  -A app/src/main/assets \
  --java build/gen \
  --auto-add-overlay \
  --min-sdk-version "$MIN_SDK" \
  --target-sdk-version "$TARGET_SDK" \
  build/res.zip

echo "> javac"
find app/src/main/java build/gen -name '*.java' > build/sources.txt
javac -nowarn -source 11 -target 11 -classpath "$AJ" -d build/classes @build/sources.txt

echo "> d8"
"$BT/d8.bat" --lib "$AJ" --min-api "$MIN_SDK" --output build/dex $(find build/classes -name '*.class')

echo "> package"
cp build/base.apk build/unsigned.apk
python - <<'PY'
import zipfile, shutil
shutil.copyfile('build/unsigned.apk', 'build/unsigned2.apk')
with zipfile.ZipFile('build/unsigned2.apk', 'a', zipfile.ZIP_DEFLATED) as z:
    z.write('build/dex/classes.dex', 'classes.dex')
shutil.move('build/unsigned2.apk', 'build/unsigned.apk')
PY

echo "> zipalign"
"$BT/zipalign.exe" -f 4 build/unsigned.apk build/aligned.apk

mkdir -p android-keys
if [ ! -f android-keys/debug.keystore ]; then
  keytool -genkeypair -v -keystore android-keys/debug.keystore -storepass android -alias androiddebugkey \
    -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Jogalo Reborn, OU=Preservation, O=JR, L=BR, S=BR, C=BR" >/dev/null 2>&1
fi

echo "> sign"
mkdir -p "$OUT"
KS="$(cygpath -w "$HERE/android-keys/debug.keystore")"
IN="$(cygpath -w "$HERE/build/aligned.apk")"
OUTF="$(cygpath -w "$OUT/$APK_NAME")"
"$BT/apksigner.bat" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUTF" "$IN"

"$BT/apksigner.bat" verify --print-certs "$OUTF" | head -3
ls -lh "$OUT/$APK_NAME"
