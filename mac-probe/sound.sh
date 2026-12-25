export E=$PWD/mac-electron-x64/Electron.app/Contents/MacOS/Electron
cp mac/app-audio.m /tmp/b.m
sed 's/AutoStartKey : @YES/AutoStartKey : @NO/' /tmp/b.m > /tmp/ab.m
sed 's/DriftCompensationKey : @YES/DriftCompensationKey : @NO/' /tmp/b.m > /tmp/bd.m
for v in b ab bd; do
clang -O2 -fobjc-arc -mmacosx-version-min=13.0 /tmp/$v.m -framework Foundation -framework CoreAudio -framework CoreGraphics -framework AVFAudio -o /tmp/sugar-audio-$v
codesign --force --sign - /tmp/sugar-audio-$v
done
for db in "$HOME" ""; do
  sudo sqlite3 "$db/Library/Application Support/com.apple.TCC/TCC.db" "insert or replace into access (service,client,client_type,auth_value,auth_reason,auth_version,indirect_object_identifier,flags) values ('kTCCServiceAudioCapture','/opt/hca/hosted-compute-agent',1,2,0,1,'UNUSED',0)"
done
node mac-probe/sound.js $1
exit 0
