#!/bin/bash
# Packs the app into build/Flurakio-Buchhaltung.dmg – the file people download.
# The name stays the same for every version, so the website link never has to change.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d "build/Flurakio Buchhaltung.app" ] || ./scripts/build_app.sh
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
cp -R "build/Flurakio Buchhaltung.app" "$STAGE/"
ln -s /Applications "$STAGE/Programme"
rm -f build/Flurakio-Buchhaltung.dmg
hdiutil create -volname "Flurakio Buchhaltung" -srcfolder "$STAGE" -ov -format UDZO build/Flurakio-Buchhaltung.dmg >/dev/null
echo "Fertig: build/Flurakio-Buchhaltung.dmg"
shasum -a 256 build/Flurakio-Buchhaltung.dmg
