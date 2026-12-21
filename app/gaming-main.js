"use strict";
const path = require("node:path"),
  { spawn, execFile } = require("node:child_process");
const windows = process.platform === "win32";
function install(handle, win, { BrowserWindow, globalShortcut, screen, app }) {
  let talk,
    audio,
    dot,
    hud,
    shortcuts = [],
    allowed = new Map(),
    windowId;
  const saves = new Map();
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
    w.setAlwaysOnTop(true, "screen-saver");
    w.setIgnoreMouseEvents(true);
    if (windows) w.setContentProtection(true);
    await w.loadFile(path.join(__dirname, "live.html"));
    if (dot === w && !w.isDestroyed()) w.showInactive();
  });
  let sharedScreen;
  function stop() {
    hideDot();
    release();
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
      if (!windows && (process.env.WAYLAND_DISPLAY || !process.env.DISPLAY))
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
      w.setAlwaysOnTop(true, "screen-saver");
      w.setIgnoreMouseEvents(true);
      w.setContentProtection(true);
      await w.loadFile("hud.html");
      if (w !== hud || w.isDestroyed()) return;
      w.showInactive();
    }
    hud.webContents.send("speakers", lines);
  });
  handle("audioApps", async () => {
    if (windows) return [];
    const list = async (kind) =>
      JSON.parse(
        (
          await require("node:util").promisify(execFile)(
            "pactl",
            ["-f", "json", "list", kind],
            { timeout: 2500 },
          )
        ).stdout,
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
      }));
    allowed = new Map(items.map((x) => [x.id, x.monitor]));
    return items;
  });
  handle("appSound", (id) => {
    endAudio();
    if (!id) return;
    if (windows ? !windowId || id !== windowId : !allowed.has(id))
      throw Error("Select an application");
    const child = (audio = windows
      ? spawn(path.join(__dirname, "sugar-audio.exe"), [id], {
          windowsHide: true,
        })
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
    select(id, displayId) {
      sharedScreen =
        displayId &&
        screen.getAllDisplays().find((d) => String(d.id) === displayId);
      windowId = /^window:(\d+)/.exec(id)?.[1];
    },
  };
}
module.exports = { install };
