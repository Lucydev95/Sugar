"use strict";
// Windows for popped-out streams and chat. The main page fills them itself, so
// they need no preload and get no access to Sugar's bridge.
const path = require("node:path"),
  fs = require("node:fs");
const kinds = {
  stream: { width: 960, height: 580, minWidth: 340, minHeight: 230 },
  chat: { width: 420, height: 660, minWidth: 330, minHeight: 360 },
};
const frameNames = /^sugar-(?:stream-\d{1,9}|chat)$/;
const limit = 16;

const overlap = (r, b) =>
  Math.min(r.x + r.width, b.x + b.width) - Math.max(r.x, b.x) >= 100 &&
  // The title bar has to be within reach, not just any corner.
  b.y >= r.y - 8 &&
  b.y <= r.y + r.height - 60;
const reachable = (bounds, areas) => areas.some((r) => overlap(r, bounds));
// Turns a saved place into window options. Anything unusable is left out, so
// the system picks a spot. `areas` are the work areas, the primary one first.
function place(kind, saved, areas, shift = 0) {
  const base = kinds[kind],
    number = (n) => Number.isSafeInteger(n) && Math.abs(n) < 100000;
  const size = (key, min) =>
    number(saved?.[key]) ? Math.max(base[min], saved[key]) : base[key];
  const spot = {
    x: saved?.x + shift,
    y: saved?.y + shift,
    width: size("width", "minWidth"),
    height: size("height", "minHeight"),
  };
  const known = number(spot.x) && number(spot.y) && reachable(spot, areas);
  const area = (known && areas.find((r) => overlap(r, spot))) || areas[0];
  // Leave wider windows alone if they really span several screens.
  if (!known || areas.length === 1) spot.width = Math.min(spot.width, area.width);
  spot.height = Math.min(spot.height, area.height);
  if (!known) {
    delete spot.x;
    delete spot.y;
  }
  return spot;
}

function install(win, { app, ipcMain, screen }) {
  const open = new Map(),
    file = path.join(app.getPath("userData"), "popouts.json");
  // A Wayland app can neither read nor choose where its windows are, and
  // cannot keep them on top.
  const placed = !(
    process.platform === "linux" &&
    (process.env.WAYLAND_DISPLAY ||
      process.env.XDG_SESSION_TYPE === "wayland") &&
    app.commandLine.getSwitchValue("ozone-platform") !== "x11"
  );
  let memory;
  function saved() {
    if (memory) return memory;
    try {
      memory = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {}
    if (!memory || typeof memory !== "object" || Array.isArray(memory))
      memory = {};
    return memory;
  }
  function keep(entry) {
    const { w, key } = entry;
    if (w.isDestroyed()) return;
    const { x, y, width, height } = w.getNormalBounds();
    saved()[key] = {
      ...(placed ? { x, y } : {}),
      width,
      height,
      full: w.isMaximized(),
      top: entry.top,
    };
    try {
      fs.writeFileSync(file + ".tmp", JSON.stringify(memory));
      fs.renameSync(file + ".tmp", file);
    } catch (e) {
      console.warn("Window positions", e.message);
    }
  }
  const areas = () => {
    const first = screen.getPrimaryDisplay();
    return [
      first,
      ...screen.getAllDisplays().filter((d) => d.id !== first.id),
    ].map((d) => d.workArea);
  };
  const tell = (name, state) => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed())
      win.webContents.send("popout", name, state);
  };
  function report(name) {
    const { w, top } = open.get(name) || {};
    if (!w || w.isDestroyed()) return;
    tell(name, {
      maximized: w.isMaximized(),
      visible: w.isVisible() && !w.isMinimized(),
      top,
      canTop: placed,
    });
  }
  // Used when the page behind the windows is gone, so nothing can close them.
  function drop() {
    for (const [name, entry] of [...open]) {
      open.delete(name);
      keep(entry);
      if (!entry.w.isDestroyed()) entry.w.destroy();
    }
  }
  function slot(kind) {
    const used = new Set([...open.values()].map((e) => e.key));
    for (let i = 0; ; i++) if (!used.has(kind + i)) return i;
  }
  let next;
  win.webContents.setWindowOpenHandler(({ url, frameName, features }) => {
    if (
      url !== "about:blank" ||
      !frameNames.test(frameName) ||
      open.has(frameName) ||
      open.size >= limit
    )
      return { action: "deny" };
    const kind = frameName.split("-")[1],
      index = slot(kind),
      own = saved()[kind + index];
    next = {
      name: frameName,
      key: kind + index,
      full: own?.full === true,
      top: placed && (own || saved()[kind + 0])?.top === true,
      quiet: features === "inactive",
    };
    return {
      action: "allow",
      overrideBrowserWindowOptions: {
        // Further streams open a little lower than the first one.
        ...place(kind, own || saved()[kind + 0], areas(), own ? 0 : index * 36),
        minWidth: kinds[kind].minWidth,
        minHeight: kinds[kind].minHeight,
        frame: false,
        show: false,
        title: "-Sugar-",
        backgroundColor: "#0b192a",
        icon: path.join(__dirname, "sugar.png"),
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          nodeIntegrationInSubFrames: false,
          webviewTag: false,
          preload: undefined,
          // Friends keep getting playback reports from a covered stream.
          backgroundThrottling: kind === "chat",
        },
      },
    };
  });
  win.webContents.on("did-create-window", (w, { frameName }) => {
    const wanted = next;
    if (wanted?.name !== frameName) return w.destroy();
    const name = frameName,
      entry = { w, key: wanted.key, top: wanted.top };
    open.set(name, entry);
    w.removeMenu?.();
    const page = w.webContents;
    page.setWindowOpenHandler(() => ({ action: "deny" }));
    for (const type of ["will-navigate", "will-frame-navigate"])
      page.on(type, (e) => e.preventDefault());
    for (const type of [
      "maximize",
      "unmaximize",
      "minimize",
      "restore",
      "show",
      "hide",
    ])
      w.on(type, () => report(name));
    let timer;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => keep(entry), 800);
    };
    w.on("resize", later);
    w.on("move", later);
    w.on("close", () => keep(entry));
    w.on("closed", () => {
      clearTimeout(timer);
      if (open.get(name) === entry) open.delete(name);
      tell(name, null);
    });
    if (entry.top) w.setAlwaysOnTop(true);
    if (wanted.full) w.maximize();
    if (wanted.quiet) w.showInactive();
    else w.show();
    report(name);
  });
  const actions = {
    state() {},
    minimize: ({ w }) => w.minimize(),
    maximize: ({ w }) => (w.isMaximized() ? w.unmaximize() : w.maximize()),
    close: ({ w }) => w.close(),
    top(entry) {
      if (!placed) return;
      entry.top = !entry.top;
      entry.w.setAlwaysOnTop(entry.top);
      keep(entry);
    },
    show({ w }) {
      if (w.isMinimized()) w.restore();
      if (placed && !w.isMaximized() && !reachable(w.getBounds(), areas()))
        w.center();
      w.show();
      w.focus();
    },
  };
  ipcMain.on("popout", (event, name, action) => {
    if (
      win.isDestroyed() ||
      event.sender !== win.webContents ||
      event.senderFrame !== win.webContents.mainFrame
    )
      return;
    const entry = open.get(name);
    if (!entry || entry.w.isDestroyed() || !Object.hasOwn(actions, action))
      return;
    actions[action](entry);
    report(name);
  });
  win.webContents.on("did-start-loading", drop);
  win.webContents.on("render-process-gone", drop);
  win.on("closed", drop);
  const windows = () =>
    [...open.values()].map((e) => e.w).filter((w) => !w.isDestroyed());
  return {
    has: (wc) => windows().some((w) => w.webContents === wc),
    captures: (id) =>
      windows().some(
        (w) => w.getMediaSourceId().split(":")[1] === id.split(":")[1],
      ),
  };
}
module.exports = { install, place };
