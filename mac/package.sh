#!/bin/bash
# Makes ../output/Sugar-<version>-mac-<chip>.dmg on a Mac of the same kind.
# Without an Apple Developer ID, macOS asks each person to allow the app once.
set -eu
chip=$1
version=$(node -p 'require("./app/package.json").version')
triple=x86_64-apple-darwin
[ "$chip" != arm64 ] || triple=aarch64-apple-darwin
stage=$(mktemp -d "$PWD/stage.XXXXXX")
mkdir -p ../output "$stage/disk"
app=$stage/disk/SugarChat.app
ditto "mac-electron-$chip/Electron.app" "$app"
set_key() { plutil -replace "$2" -string "$3" "$1/Contents/Info.plist"; }

# macOS shows these names in the Dock, the menu bar and Activity Monitor.
mv "$app/Contents/MacOS/Electron" "$app/Contents/MacOS/SugarChat"
for part in "" " (GPU)" " (Plugin)" " (Renderer)"; do
  helper="$app/Contents/Frameworks/SugarChat Helper$part.app"
  mv "$app/Contents/Frameworks/Electron Helper$part.app" "$helper"
  mv "$helper/Contents/MacOS/Electron Helper$part" "$helper/Contents/MacOS/SugarChat Helper$part"
  set_key "$helper" CFBundleExecutable "SugarChat Helper$part"
  set_key "$helper" CFBundleName "SugarChat Helper$part"
  set_key "$helper" CFBundleDisplayName "SugarChat Helper$part"
  kind=$(printf %s "$part" | tr -d ' ()')
  set_key "$helper" CFBundleIdentifier "io.github.lucydev95.sugarchat.helper${kind:+.$kind}"
done
set_key "$app" CFBundleExecutable SugarChat
set_key "$app" CFBundleName SugarChat
set_key "$app" CFBundleDisplayName SugarChat
set_key "$app" CFBundleIdentifier io.github.lucydev95.sugarchat
set_key "$app" CFBundleShortVersionString "$version"
set_key "$app" CFBundleVersion "$version"
set_key "$app" CFBundleIconFile sugar.icns
set_key "$app" LSApplicationCategoryType public.app-category.social-networking
plutil -remove ElectronAsarIntegrity "$app/Contents/Info.plist" 2>/dev/null || true
plutil -replace CFBundleURLTypes -json '[{"CFBundleURLName":"SugarChat invite","CFBundleURLSchemes":["sugar"]}]' "$app/Contents/Info.plist"

resources=$app/Contents/Resources
rm -f "$resources/default_app.asar" "$resources/electron.icns"
cp mac/sugar.icns "$resources/"
cp "mac-electron-$chip/LICENSE" "$resources/Electron-LICENSE"
cp "mac-electron-$chip/LICENSES.chromium.html" "$resources/"
mkdir "$resources/app"
cp -r app/. "$resources/app/"
rm -f "$resources"/app/*.exe
cp mac/Mac-notices.txt "$resources/app/"
cp "core/target/$triple/release/rally-core" "link/target/$triple/release/sugar-link" "$resources/app/"
clang -O2 -fobjc-arc -Wall -Werror -mmacosx-version-min=13.0 -arch "${chip/x64/x86_64}" mac/app-audio.m \
  -framework Foundation -framework CoreAudio -framework CoreGraphics -framework AVFAudio \
  -o "$resources/app/sugar-audio"

# The reasons macOS shows when it asks for a permission.
python3 mac/reasons.py "$app"

for tool in rally-core sugar-link sugar-audio; do
  codesign --force --sign - "$resources/app/$tool"
done
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"

ln -s /Applications "$stage/disk/Applications"
image=$PWD/../output/Sugar-$version-mac-$chip.dmg
rm -f "$image"
# The disk service is sometimes busy for a moment.
for try in 1 2 3 4 5; do
  hdiutil create -volname SugarChat -srcfolder "$stage/disk" -format ULFO -fs HFS+ -ov "$image" && break
  [ $try != 5 ]
  sleep 10
done
rm -rf "$stage"
