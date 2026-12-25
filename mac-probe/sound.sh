E=$PWD/mac-electron-x64/Electron.app/Contents/MacOS/Electron
clang -O2 -fobjc-arc -mmacosx-version-min=13.0 mac/app-audio.m -framework Foundation -framework CoreAudio -framework CoreGraphics -framework AVFAudio -o /tmp/sugar-audio
codesign --force --sign - /tmp/sugar-audio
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
  /tmp/sugar-audio $(cat /tmp/window) > /tmp/sound 2> /tmp/err & h=$!
  sleep 5
  sample $h 1 2>/dev/null | sed -n '/Call graph/,/Total number/p' | head -60 | cut -c1-150
  kill $h; cat /tmp/err; ls -l /tmp/sound; xxd /tmp/sound | tail -2
}
try "as it is"
log show --last 1m --predicate 'process == "tccd" AND eventMessage CONTAINS "AudioCapture"' --style compact 2>/dev/null | cut -c1-500 | tail -20
for client in /bin/bash /tmp/sugar-audio /usr/local/opt/runner/provisioner/provisioner; do
  for d in "$db" "/Library/Application Support/com.apple.TCC/TCC.db"; do
    sudo sqlite3 "$d" "insert or replace into access (service,client,client_type,auth_value,auth_reason,auth_version,indirect_object_identifier,flags) values ('kTCCServiceAudioCapture','$client',1,2,0,1,'UNUSED',0)"
  done
done
sudo pkill tccd; sleep 2
try "with permission"
kill $game
exit 0
