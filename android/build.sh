#!/usr/bin/env bash
# Rebuilds web/public/download/sema.apk (WebView shell around the Sema workspace).
# Needs: JDK 17+, Android platform android.jar, aapt2, r8 (d8), keytool, jarsigner.
set -euo pipefail
cd "$(dirname "$0")"

SDK=${ANDROID_JAR:?set ANDROID_JAR to the platform android.jar}
AAPT2=${AAPT2:?set AAPT2 to the aapt2 binary}
R8_JAR=${R8_JAR:?set R8_JAR to r8.jar}

rm -rf build && mkdir -p build/classes build/dex
"$AAPT2" compile --dir res -o build/res.zip
"$AAPT2" link -o build/app-unsigned.apk -I "$SDK" --manifest AndroidManifest.xml build/res.zip \
  --min-sdk-version 21 --target-sdk-version 29 --version-code 1 --version-name 1.0 --auto-add-overlay
javac --release 8 -classpath "$SDK" -d build/classes src/ke/sema/app/MainActivity.java
java -cp "$R8_JAR" com.android.tools.r8.D8 --release --min-api 21 --lib "$SDK" \
  --output build/dex build/classes/ke/sema/app/*.class

python3 - <<'PY'
import zipfile
zin = zipfile.ZipFile('build/app-unsigned.apk')
zout = zipfile.ZipFile('build/sema-unaligned.apk', 'w', zipfile.ZIP_DEFLATED)
for item in zin.infolist():
    zout.writestr(item, zin.read(item.filename))
zout.write('build/dex/classes.dex', 'classes.dex')
zout.close(); zin.close()
PY

keytool -genkeypair -keystore build/sema.keystore -alias sema -keyalg RSA -keysize 2048 \
  -validity 10000 -storepass sema123 -keypass sema123 \
  -dname "CN=Sema, OU=Product, O=Sema, L=Nairobi, C=KE" 2>/dev/null || true
jarsigner -keystore build/sema.keystore -storepass sema123 -keypass sema123 build/sema-unaligned.apk sema
cp build/sema-unaligned.apk ../web/public/download/sema.apk
echo "APK -> web/public/download/sema.apk"
