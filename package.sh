#!/bin/bash
set -eu
# Use a clean staging directory when rebuilding after an update.
stage="$(mktemp -d "$PWD/stage.XXXXXX")"
mkdir -p "$stage/deb" "$stage/windows"

mkdir -p ../output "$stage"/deb/DEBIAN "$stage"/deb/opt/sugar-chat "$stage"/deb/usr/share/applications "$stage"/deb/usr/bin "$stage"/deb/usr/share/icons/hicolor/128x128/apps "$stage/windows"
cp -r linux/. "$stage"/deb/opt/sugar-chat/
cp -r win32/. "$stage"/windows/
mv -f "$stage"/windows/electron.exe "$stage"/windows/-Sugar-.exe
cp sugar.ico "$stage"/windows/
for dir in "$stage"/deb/opt/sugar-chat "$stage/windows";do
 mv -f "$dir/resources/default_app.asar" default_app.asar
 mkdir -p "$dir/resources/app"
 cp -r app/* "$dir/resources/app/"
done
test ! -f "$stage"/windows/resources/app/rally-core || mv "$stage"/windows/resources/app/rally-core build-helper
test ! -f "$stage/windows/resources/app/sugar-link" || mv "$stage/windows/resources/app/sugar-link" "$stage/"
cp "${SUGAR_LINK_WINDOWS:-link/target/x86_64-pc-windows-gnu/release/sugar-link.exe}" "$stage"/windows/resources/app/
cp "${SUGAR_LINK_LINUX:-link/target/release/sugar-link}" "$stage"/deb/opt/sugar-chat/resources/app/
cp sugar-audio.exe "$stage"/windows/resources/app/
cp encoder/ffbuild-win/ffmpeg.exe "$stage"/windows/resources/app/sugar-encoder.exe
cp encoder/NOTICE.txt "$stage"/windows/resources/app/Encoder-notices.txt
cp core/target/x86_64-pc-windows-gnu/release/rally-core.exe "$stage"/windows/resources/app/
cp core/target/release/rally-core "$stage"/deb/opt/sugar-chat/resources/app/
cat >"$stage"/deb/DEBIAN/control <<'DESC'
Package: sugar-chat
Version: 0.8.1
Architecture: amd64
Maintainer: -Sugar- Project <sugar@example.invalid>
Depends: libgtk-3-0, libnss3, libasound2, libgbm1, libxss1, libnotify4, libxtst6, libx11-xcb1, libxkbcommon0, libdrm2
Recommends: fonts-noto-color-emoji, pulseaudio-utils
Description: -Sugar- self-hosted voice, chat and screen sharing
DESC
cat >"$stage"/deb/usr/share/applications/sugar-chat.desktop <<'DESK'
[Desktop Entry]
Type=Application
Name=-Sugar-
Exec=/usr/bin/sugar-chat -- %u
MimeType=x-scheme-handler/sugar;
Icon=sugar-chat
Categories=Network;Chat;
Terminal=false
DESK
cp app/sugar.png "$stage"/deb/usr/share/icons/hicolor/128x128/apps/sugar-chat.png
ln -sf /opt/sugar-chat/electron "$stage"/deb/usr/bin/sugar-chat
echo deb > "$stage/deb/opt/sugar-chat/resources/app/package-format"
chmod -R a+rX "$stage/deb"
chmod 4755 "$stage"/deb/opt/sugar-chat/chrome-sandbox
dpkg-deb -Zzstd -z3 --root-owner-group --build "$stage/deb" ../output/Sugar-0.8.1-amd64.deb &
pid=$!
cp setup.nsi wizard.bmp sugar.ico "$stage/"
cd "$stage"
python3 - <<'PY' 
from pathlib import Path
with open('remove.nsh','w') as f:
 for p in sorted(Path('windows').rglob('*'),reverse=True):
  print(('RMDir' if p.is_dir() else 'Delete')+' "$INSTDIR\\'+str(p.relative_to('windows')).replace('/','\\')+'"',file=f)
PY
makensis -V2 setup.nsi
wait "$pid"
