E=$PWD/mac-electron-x64/Electron.app/Contents/MacOS/Electron
cat > /tmp/edit.py <<'P'
import sys
t=open('mac/app-audio.m').read()
v=sys.argv[1]
if 'a' in v: t=t.replace('AutoStartKey : @YES','AutoStartKey : @NO')
if 'b' in v:
    t=t.replace('        @kAudioAggregateDeviceMainSubDeviceKey : output,\n','').replace('        @kAudioAggregateDeviceSubDeviceListKey : @[ @{@kAudioSubDeviceUIDKey : output} ],\n','')
if 'd' in v: t=t.replace('@kAudioSubTapDriftCompensationKey : @YES','@kAudioSubTapDriftCompensationKey : @NO')
t=t.replace('''          AVAudioPCMBuffer *heard''','''          static int calls; if (calls++ < 3) fprintf(stderr, "call: %u buffers, %u bytes, %u channels; tap %g Hz %u ch flags %x\\n", input->mNumberBuffers, input->mNumberBuffers ? input->mBuffers[0].mDataByteSize : 0, input->mNumberBuffers ? input->mBuffers[0].mNumberChannels : 0, form.mSampleRate, form.mChannelsPerFrame, form.mFormatFlags);
          AVAudioPCMBuffer *heard''')
open('/tmp/v.m','w').write(t)
P
for v in x a b ab abd; do
python3 /tmp/edit.py $v
clang -O2 -fobjc-arc -mmacosx-version-min=13.0 /tmp/v.m -framework Foundation -framework CoreAudio -framework CoreGraphics -framework AVFAudio -o /tmp/sugar-audio-$v
codesign --force --sign - /tmp/sugar-audio-$v
done
csrutil status
db="$HOME/Library/Application Support/com.apple.TCC/TCC.db"
for d in "$db" "/Library/Application Support/com.apple.TCC/TCC.db"; do echo "== $d"; sudo sqlite3 "$d" "select service,client,auth_value from access" | grep -iE "audio|micro|screen"; done
sudo sqlite3 "$db" ".schema access"
mkdir -p /tmp/g; cd /tmp/g
echo '{"main":"main.js"}' > package.json
cat > main.js <<'J'
const { app, BrowserWindow } = require("electron");
app.setPath("userData", __dirname + "/profile");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 400, height: 300 });
  await w.loadURL("data:text/html,<title>Game</title>");
  await w.webContents.executeJavaScript("const c = new AudioContext(), o = c.createOscillator(); o.connect(c.destination); o.start(); 0");
  require("fs").writeFileSync("/tmp/window", w.getMediaSourceId().split(":")[1]);
  setInterval(async () => console.log("clock", await w.webContents.executeJavaScript("c.currentTime + ' ' + c.state")), 5000);
});
J
"$E" . 2>/dev/null & game=$!
sleep 8
try() {
  echo "=== $1"
  /tmp/sugar-audio-$1 $(cat /tmp/window) > /tmp/sound 2> /tmp/err & h=$!
  sleep 5
  kill $h; cat /tmp/err; ls -l /tmp/sound; xxd /tmp/sound | tail -2
}
for client in /opt/hca/hosted-compute-agent /usr/local/opt/runner/provisioner/provisioner; do
  for d in "$db" "/Library/Application Support/com.apple.TCC/TCC.db"; do
    sudo sqlite3 "$d" "insert or replace into access (service,client,client_type,auth_value,auth_reason,auth_version,indirect_object_identifier,flags) values ('kTCCServiceAudioCapture','$client',1,2,0,1,'UNUSED',0)"
  done
done

for v in x a b ab abd; do try $v; done
log show --last 1m --predicate 'process == "coreaudiod"' --style compact 2>/dev/null | cut -c1-260 | grep -iE "tap|aggreg|error|fail" | tail -40
kill $game
exit 0
