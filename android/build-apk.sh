#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
SDK="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-35/android.jar"
VERSION="$(node -p "require('$ROOT_DIR/package.json').version")"
OUT_APK="$ROOT_DIR/release/x象棋-${VERSION}-android.apk"
WORK="$ANDROID_DIR/build"
KEYSTORE="${HOME}/.android/xxiangqi-release.jks"

echo "=== Building x象棋 Android APK v${VERSION} ==="
rm -rf "$WORK"
mkdir -p "$WORK/compiled-res" "$WORK/gen" "$WORK/classes" "$WORK/dex" "$WORK/stage/assets/public" "$WORK/stage/assets/engine" "$WORK/stage/lib/arm64-v8a" "$ROOT_DIR/release"

# 1. Stage web assets & native Pikafish ARM64 engine
cp -r "$ROOT_DIR/dist/." "$WORK/stage/assets/public/"
rm -f "$WORK/stage/assets/public/engine/pikafish/pikafish.nnue"
cp "$ROOT_DIR/engine/desktop/pikafish.nnue" "$WORK/stage/assets/engine/pikafish.nnue"
cp "$ROOT_DIR/engine/desktop/Pikafish-Android-arm64-universal" "$WORK/stage/lib/arm64-v8a/libpikafish.so"
chmod 755 "$WORK/stage/lib/arm64-v8a/libpikafish.so"

# 2. Compile & link Android resources with aapt2
"$BUILD_TOOLS/aapt2" compile --dir "$ANDROID_DIR/res" -o "$WORK/compiled-res/res.zip"
"$BUILD_TOOLS/aapt2" link \
  -o "$WORK/unaligned.apk" \
  -I "$PLATFORM" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  --java "$WORK/gen" \
  --auto-add-overlay \
  "$WORK/compiled-res/res.zip"

# 3. Compile Java sources -> classes
javac --release 11 -encoding UTF-8 -cp "$PLATFORM" -d "$WORK/classes" \
  $(find "$ANDROID_DIR/src" "$WORK/gen" -name '*.java')

# 4. Convert classes -> classes.dex
"$BUILD_TOOLS/d8" --lib "$PLATFORM" --min-api 26 --output "$WORK/dex" \
  $(find "$WORK/classes" -name '*.class')

# 5. Add classes.dex, assets, and native lib to APK
cp "$WORK/dex/classes.dex" "$WORK/stage/classes.dex"
(
  cd "$WORK/stage"
  # Store already-compressed binary assets & .nnue uncompressed for fast startup/extraction
  zip -q -u "$WORK/unaligned.apk" classes.dex
  zip -q -r -u "$WORK/unaligned.apk" lib
  zip -q -r -0 -u "$WORK/unaligned.apk" assets/engine
  zip -q -r -u "$WORK/unaligned.apk" assets/public
)

# 6. Align APK
"$BUILD_TOOLS/zipalign" -p -f 4 "$WORK/unaligned.apk" "$WORK/aligned.apk"

# 7. Generate signing keystore once (stored outside repo in ~/.android/)
mkdir -p "$(dirname "$KEYSTORE")"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v -keystore "$KEYSTORE" -storetype PKCS12 \
    -alias xxiangqi -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass xxiangqi2026 -keypass xxiangqi2026 \
    -dname "CN=xXiangqi, OU=App, O=xXiangqi, L=CN, S=CN, C=CN" >/dev/null 2>&1
fi

# 8. Sign APK (v1 + v2 + v3)
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias xxiangqi \
  --ks-pass pass:xxiangqi2026 \
  --key-pass pass:xxiangqi2026 \
  --out "$OUT_APK" \
  "$WORK/aligned.apk"

# 9. Verify signature & metadata
"$BUILD_TOOLS/apksigner" verify "$OUT_APK"
ls -lh "$OUT_APK"
echo "=== APK READY: $OUT_APK ==="
