#!/bin/bash
# Builds build/Flurakio Buchhaltung.app (Apple Silicon + Intel).
# Needs: Xcode (free in the Mac App Store) and vendor/python (./scripts/fetch_python.sh).
set -euo pipefail
cd "$(dirname "$0")/.."

[ -x vendor/python/arm64/bin/python3 ] && [ -x vendor/python/x86_64/bin/python3 ] \
    || { echo "vendor/python fehlt. Zuerst ausführen: ./scripts/fetch_python.sh"; exit 1; }
if [ -z "${DEVELOPER_DIR:-}" ] && [ -d /Applications/Xcode.app ]; then
    export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
fi

APP="build/Flurakio Buchhaltung.app"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

universal() { # $1 = swift source, $2 = output
    xcrun swiftc -O -target arm64-apple-macos13.0  "$1" -o "$TMP/a"
    xcrun swiftc -O -target x86_64-apple-macos13.0 "$1" -o "$TMP/x"
    lipo -create "$TMP/a" "$TMP/x" -output "$2"
}

echo "Übersetze Fenster und Textleser ..."
universal mac/main.swift "$APP/Contents/MacOS/Flurakio Buchhaltung"

# Program files (Python + web page). textleser.swift stays out: the app gets the finished textleser.
rsync -a --exclude __pycache__ --exclude textleser.swift --exclude .DS_Store App/ "$APP/Contents/Resources/App/"
mkdir -p "$APP/Contents/Resources/App/_bin"
universal App/textleser.swift "$APP/Contents/Resources/App/_bin/textleser"
cp Verfahrensdokumentation.md "$APP/Contents/Resources/"

echo "Kopiere Python ..."
rsync -a vendor/python/ "$APP/Contents/Resources/python/"
# test folders and the IDLE editor are not needed and only make the download bigger
for a in arm64 x86_64; do
    lib="$APP/Contents/Resources/python/$a/lib/python3.13"
    rm -rf "$lib/test" "$lib/idlelib" "$lib/tkinter" "$lib/turtledemo" "$lib/ensurepip"
    base="$APP/Contents/Resources/python/$a"
    rm -rf "$base"/lib/itcl* "$base"/lib/libtcl* "$base"/lib/tcl* "$base"/lib/thread* "$base"/include "$base"/share
    rm -f "$lib"/lib-dynload/_tkinter*.so
    find "$APP/Contents/Resources/python/$a" -name "__pycache__" -type d -prune -exec rm -rf {} +
done

cp Resources/Info.plist "$APP/Contents/Info.plist"
cp Resources/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
cp LICENSE THIRD_PARTY_NOTICES.md "$APP/Contents/Resources/"

# Ad-hoc signature: every program file inside first, then the app. No paid Apple account involved,
# therefore macOS asks once before the first start (see README, "Erster Start").
find "$APP/Contents/Resources" -type f \( -perm +111 -o -name "*.dylib" -o -name "*.so" \) -print0 \
    | xargs -0 -n 50 codesign --force --sign - 2>/dev/null || true
codesign --force --sign - "$APP"
codesign --verify --strict "$APP"
echo "Fertig: $APP (Version $(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' Resources/Info.plist))"
