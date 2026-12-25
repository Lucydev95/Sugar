E=$PWD/mac-electron-x64/Electron.app/Contents/MacOS/Electron
sw_vers
defaults read com.apple.universalaccess reduceMotion
for frame in true false; do for how in native html; do
mkdir -p /tmp/s-$frame-$how; cd /tmp/s-$frame-$how
echo '{"main":"main.js"}' > package.json
cat > main.js <<J
const { app, BrowserWindow } = require("electron");
app.setPath("userData", __dirname + "/profile");
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 900, height: 700, frame: $frame });
  const start = Date.now(), say = (...a) => console.log("$frame $how", Date.now() - start, ...a, "full", w.isFullScreen(), "size", w.getSize().join("x"));
  for (const n of ["enter-full-screen", "leave-full-screen", "enter-html-full-screen", "leave-html-full-screen"]) w.on(n, () => say(n));
  await w.loadURL("data:text/html,<title>x</title><p>x");
  app.focus({ steal: true });
  await new Promise((r) => setTimeout(r, 3000));
  say("go");
  if ("$how" === "native") w.setFullScreen(true); else w.webContents.executeJavaScript("document.documentElement.requestFullscreen()", true).catch(e => say(e.message));
  setTimeout(() => say("12 s later"), 12000);
  setTimeout(() => { say("leave"); if ("$how" === "native") w.setFullScreen(false); else w.webContents.executeJavaScript("document.exitFullscreen()", true).catch(e => say(e.message)); }, 13000);
  setTimeout(() => { say("end"); app.exit(); }, 25000);
});
J
"$E" . 2>&1 | grep -v ERROR
done; done
log show --last 2m --predicate 'process == "Electron" AND (eventMessage CONTAINS[c] "fullscreen" OR eventMessage CONTAINS[c] "full screen")' --style compact 2>/dev/null | cut -c1-300 | tail -30
exit 0
