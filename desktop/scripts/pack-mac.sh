#!/bin/sh
# Builds dist/Party-Night-mac-<arch>.dmg from the Electron already in node_modules, with no downloads.
# (`npm run dist:mac` with electron-builder is the usual way; this is the offline fallback.)
# Unsigned (ad-hoc): first open needs right-click → Open.
# `pack-mac.sh dev` builds "Party Night Dev": its own app and data, with updates from this computer.
set -e
cd "$(dirname "$0")/.."
ARCH=$(uname -m)
if [ "$1" = dev ]; then
  NAME="Party Night Dev"; ID=app.partynight.desktop.dev; FILE=Party-Night-Dev-mac; export PN_ICON_COLOR='#7c4dff'
  node scripts/prepare-app.js --published
else
  NAME="Party Night"; ID=app.partynight.desktop; FILE=Party-Night-mac
  node scripts/prepare-app.js --published --production
fi
rm -rf dist/stage && mkdir -p dist/stage
APP="dist/stage/$NAME.app"
cp -R node_modules/electron/dist/Electron.app "$APP"
R="$APP/Contents/Resources/app"
mkdir -p "$R/node_modules"
cp boot.js updater.js main.js preload.js start.html start.css start.js icon.svg package.json "$R/"
cp -R app "$R/app"
PN_NAME="$NAME" node -e 'const fs=require("fs"),f=process.argv[1],p=JSON.parse(fs.readFileSync(f,"utf8"));p.productName=process.env.PN_NAME;fs.writeFileSync(f,JSON.stringify(p,null,2)+"\n")' "$R/package.json"   # the app reads its environment from this name
# qrcode and the packages it needs
for d in $(node -e "const s=new Set();(function a(n){if(s.has(n))return;s.add(n);Object.keys(require('./node_modules/'+n+'/package.json').dependencies||{}).forEach(a)})('qrcode');console.log([...s].join(' '))"); do
  cp -R "node_modules/$d" "$R/node_modules/$d"
done
rm -f "$APP/Contents/Resources/default_app.asar"
mv "$APP/Contents/MacOS/Electron" "$APP/Contents/MacOS/$NAME"
P="$APP/Contents/Info.plist"
plutil -replace CFBundleExecutable -string "$NAME" "$P"
plutil -replace CFBundleName -string "$NAME" "$P"
plutil -replace CFBundleDisplayName -string "$NAME" "$P"
plutil -replace CFBundleIdentifier -string "$ID" "$P"
V=$(node -p "require('./package.json').version")
plutil -replace CFBundleShortVersionString -string "$V" "$P"
plutil -replace CFBundleVersion -string "$V" "$P"
plutil -replace NSLocalNetworkUsageDescription -string "Party Night lets phones on your Wi-Fi join the game." "$P"
plutil -replace NSBonjourServices -json '["_http._tcp"]' "$P"
# helper apps follow the app's name
for h in "$APP/Contents/Frameworks/Electron Helper"*.app; do
  b=$(basename "$h" .app); n="$(echo "$b" | sed "s/Electron/$NAME/")"
  mv "$h" "$APP/Contents/Frameworks/$n.app"; H="$APP/Contents/Frameworks/$n.app"
  mv "$H/Contents/MacOS/$b" "$H/Contents/MacOS/$n"
  plutil -replace CFBundleExecutable -string "$n" "$H/Contents/Info.plist"
  plutil -replace CFBundleName -string "$n" "$H/Contents/Info.plist"
  id=$(plutil -extract CFBundleIdentifier raw "$H/Contents/Info.plist")
  plutil -replace CFBundleIdentifier -string "$(echo "$id" | sed "s/com.github.Electron/$ID/")" "$H/Contents/Info.plist"
done
NODE_PATH=node_modules node scripts/make-icon.js dist/icon.iconset "$APP/Contents/Resources/electron.icns" > /dev/null
codesign --force --deep --sign - "$APP"
ln -sfn /Applications dist/stage/Applications
OUT="dist/$FILE-$([ "$ARCH" = arm64 ] && echo apple-silicon || echo intel).dmg"
rm -f dist/raw.dmg "$OUT"
hdiutil makehybrid -hfs -hfs-volume-name "$NAME" -o dist/raw.dmg dist/stage > /dev/null
hdiutil convert dist/raw.dmg -format UDZO -o "$OUT" > /dev/null
rm -rf dist/raw.dmg dist/stage dist/icon.iconset
echo "Built $OUT"
