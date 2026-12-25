"use strict";
const path = require("node:path"),
  { spawn, execFile } = require("node:child_process");
const windows = process.platform === "win32",
  mac = process.platform === "darwin";
const run = require("node:util").promisify(execFile);
const fs = require("node:fs");
async function windowPid(id) {
  const number = /^window:(\d+)/.exec(id)?.[1];
  if (!number) return 0;
  try {
    const { stdout } = await run("xprop", ["-id", number, "_NET_WM_PID"], {
      timeout: 1500,
    });
    const pid = Number(/= (\d+)/.exec(stdout)?.[1]) || 0;
    // A sandboxed game reports a number that means another process here.
    // Those are low and belong to the system rather than this user.
    return pid && fs.statSync("/proc/" + pid).uid === process.getuid()
      ? pid
      : 0;
  } catch {
    return 0;
  }
}
function parentPid(pid) {
  try {
    const stat = fs.readFileSync("/proc/" + pid + "/stat", "utf8");
    return Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]) || 0;
  } catch {
    return 0;
  }
}
// Finds the playing app that is certainly this game, or nothing. With a known
// process, only it and its children count. Otherwise the full name must match.
function matchSound(apps, pid, names, parent) {
  const belongs = (p) => {
    for (let i = 0; p > 1 && i < 32; i++, p = parent(p))
      if (p === pid) return true;
    return false;
  };
  const plain = (s) =>
    String(s)
      .toLowerCase()
      .replace(/\.exe$/, "")
      .replace(/[^\p{L}\p{N}]/gu, "");
  const wanted = names.map(plain).filter(Boolean);
  const found = apps.filter((x) =>
    pid ? belongs(x.pid) : wanted.includes(plain(x.app)),
  );
  if (!pid && new Set(found.map((x) => x.pid)).size > 1) return null;
  return found.find((x) => !x.paused) || found[0] || null;
}
// Chromium captures windows, and monitors from Windows 11 24H2 (build 26100),
// with Windows Graphics Capture, where Windows converts HDR to 8-bit SDR.
// Older monitor capture copies the desktop without a proper conversion.
function captureColor(display, platform, release) {
  const hdr =
    platform === "win32" &&
    !!display &&
    (display.depthPerComponent > 8 ||
      /PQ|2084|HLG|B67|HDR|SCRGB|80_NITS/i.test(display.colorSpace || ""));
  const converted = Number(String(release).split(".")[2]) >= 26100;
  return { hdr, correct: hdr && !converted };
}
// Above other windows, on a Mac also above full-screen games.
function float(w) {
  w.setAlwaysOnTop(true, "screen-saver");
  if (mac)
    w.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    });
}
function install(handle, win, { BrowserWindow, globalShortcut, screen, app }) {
  let talk,
    audio,
    dot,
    hud,
    shortcuts = [],
    allowed = new Map(),
    clipBound = false,
    windowId;
  const saves = new Map();
  const clipKey = "CommandOrControl+Alt+C";
  handle("saveVideo", async ({ id, mode, chunk, done }) => {
    const fs = require("node:fs/promises");
    if (!id) {
      if (!["Record", "Replay"].includes(mode)) throw Error("Invalid mode");
      const dir = path.join(app.getPath("videos"), "Sugar");
      await fs.mkdir(dir, { recursive: true });
      const token = require("node:crypto").randomUUID();
      const file = path.join(
        dir,
        "Sugar-" + mode + "-" + Date.now() + "-" + token.slice(0, 6) + ".webm",
      );
      await fs.writeFile(file, "", { flag: "wx", mode: 0o600 });
      saves.set(token, file);
      return token;
    }
    const file = saves.get(id);
    if (!file) throw Error("Invalid recording");
    if (done) {
      saves.delete(id);
      return file;
    }
    if (!(chunk instanceof Uint8Array) || chunk.length > 1048576)
      throw Error("Invalid chunk");
    try {
      await fs.appendFile(file, chunk);
    } catch (e) {
      saves.delete(id);
      throw e;
    }
  });
  function send(key, value) {
    if (!win.isDestroyed()) win.webContents.send(key, value);
  }
  function endAudio() {
    const old = audio;
    audio = null;
    old?.kill();
  }
  function release() {
    shortcuts.forEach((k) => globalShortcut.unregister(k));
    shortcuts = [];
    const old = talk;
    talk = null;
    old?.kill();
  }
  function hideDot() {
    if (dot && !dot.isDestroyed()) dot.destroy();
    dot = null;
  }
  handle("liveDot", async (active) => {
    if (!active) return hideDot();
    if (dot && !dot.isDestroyed()) return;
    const bounds = (sharedScreen || screen.getPrimaryDisplay()).bounds;
    const w = (dot = new BrowserWindow({
      x: bounds.x + bounds.width - 32,
      y: bounds.y + 12,
      width: 20,
      height: 20,
      frame: false,
      transparent: true,
      focusable: false,
      skipTaskbar: true,
      resizable: false,
      hasShadow: false,
      show: false,
      webPreferences: { sandbox: true, contextIsolation: true },
    }));
    float(w);
    w.setIgnoreMouseEvents(true);
    if (windows) w.setContentProtection(true);
    await w.loadFile(path.join(__dirname, "live.html"));
    if (dot === w && !w.isDestroyed()) w.showInactive();
  });
  let sharedScreen;
  handle("clipKey", (enabled) => {
    if (clipBound) globalShortcut.unregister(clipKey);
    clipBound =
      !!enabled && globalShortcut.register(clipKey, () => send("clipKey"));
    return clipBound || !enabled;
  });
  handle("captureColor", () =>
    captureColor(
      windowId ? null : sharedScreen || screen.getPrimaryDisplay(),
      process.platform,
      require("node:os").release(),
    ),
  );
  function stop() {
    hideDot();
    release();
    if (clipBound) globalShortcut.unregister(clipKey);
    clipBound = false;
    endAudio();
    hud?.destroy();
    hud = null;
  }
  win.on("closed", stop);
  win.webContents.on("did-start-loading", stop);
  handle("bindings", ({ key, board }) => {
    release();
    const errors = [];
    if (key && /^F([6-9]|10)$/.test(key)) {
      if (
        !windows &&
        !mac &&
        (process.env.WAYLAND_DISPLAY || !process.env.DISPLAY)
      )
        errors.push("Use X11 for global talk");
      else {
        const child = (talk = spawn(
          path.join(__dirname, windows ? "rally-core.exe" : "rally-core"),
          ["--talk", key.slice(1)],
          { windowsHide: true },
        ));
        require("node:readline")
          .createInterface({ input: child.stdout })
          .on("line", (line) => {
            if (talk === child) send("talkKey", line === "1");
          });
        child.on("error", () => {});
        child.on("close", () => {
          if (child === talk) {
            talk = null;
            send("talkKey", null);
          }
        });
      }
    }
    if (board)
      for (let i = 1; i <= 9; i++) {
        const code = "CommandOrControl+Alt+" + i;
        if (globalShortcut.register(code, () => send("soundKey", i)))
          shortcuts.push(code);
        else errors.push(code + " unavailable");
      }
    return errors;
  });
  handle("overlay", async (lines) => {
    if (!lines) {
      hud?.destroy();
      hud = null;
      return;
    }
    if (!hud || hud.isDestroyed()) {
      const { x, y } = screen.getPrimaryDisplay().workArea;
      const w = (hud = new BrowserWindow({
        x: x + 16,
        y: y + 16,
        width: 250,
        height: 320,
        frame: false,
        transparent: true,
        focusable: false,
        skipTaskbar: true,
        resizable: false,
        show: false,
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          preload: path.join(__dirname, "hud-preload.js"),
        },
      }));
      float(w);
      w.setIgnoreMouseEvents(true);
      w.setContentProtection(true);
      await w.loadFile("hud.html");
      if (w !== hud || w.isDestroyed()) return;
      w.showInactive();
    }
    hud.webContents.send("speakers", lines);
  });
  async function playing() {
    if (windows || mac) return [];
    const list = async (kind) =>
      JSON.parse(
        (await run("pactl", ["-f", "json", "list", kind], { timeout: 2500 }))
          .stdout,
      );
    const [inputs, sinks] = await Promise.all([
      list("sink-inputs"),
      list("sinks"),
    ]);
    const monitor = (x) =>
      sinks.find((s) => s.index === x.sink)?.monitor_source;
    const items = inputs
      .filter((x) => monitor(x) != null)
      .filter(
        (x) =>
          x.properties?.["application.name"] &&
          !/sugar|electron/i.test(x.properties["application.name"]),
      )
      .map((x) => ({
        id: String(x.index),
        monitor: monitor(x),
        name: x.properties["application.name"] + " · " + x.index,
        app: x.properties["application.name"],
        pid: Number(x.properties["application.process.id"]) || 0,
        paused: x.corked === true,
      }));
    allowed = new Map(items.map((x) => [x.id, x.monitor]));
    return items;
  }
  handle("audioApps", async () =>
    (await playing()).map(({ id, monitor, name }) => ({ id, monitor, name })),
  );
  async function gameSound(id, names) {
    if (windows || mac) return "process";
    const [apps, pid] = await Promise.all([playing(), windowPid(id)]);
    const match = matchSound(apps, pid, names, parentPid);
    return match ? "app:" + match.id : "";
  }
  handle("appSound", (id) => {
    endAudio();
    if (!id) return;
    if (windows || mac ? !windowId || id !== windowId : !allowed.has(id))
      throw Error("Select an application");
    const child = (audio =
      windows || mac
        ? spawn(
            path.join(__dirname, windows ? "sugar-audio.exe" : "sugar-audio"),
            [id],
            { windowsHide: true },
          )
        : spawn("parec", [
            "--monitor-stream=" + id,
            "--device=" + allowed.get(id),
            "--format=s16le",
            "--channels=2",
            "--rate=48000",
            "--latency-msec=40",
          ]));
    child.on("error", () => {});
    child.stdout.on("data", (buf) => {
      if (child === audio) send("pcm", buf);
    });
    child.on("close", () => {
      if (child === audio) {
        audio = null;
        send("pcm", null);
      }
    });
  });
  return {
    stop,
    gameSound,
    select(id, displayId) {
      sharedScreen =
        displayId &&
        screen.getAllDisplays().find((d) => String(d.id) === displayId);
      windowId = /^window:(\d+)/.exec(id)?.[1];
    },
  };
}
module.exports = { install, matchSound, captureColor };
