"use strict";
// Bringing Sugar back after a crash. Secrets for rejoining stay in this
// process, or on disk only when the system keyring can encrypt them.
const path = require("node:path"),
  fs = require("node:fs");
const { autostart, openedHidden, trayVisible, HIDDEN } = require("./autostart");
const store = require("./store");
const tr = require("./lang");
const WINDOW = 120000,
  LIMIT = 3;
const kinds = ["renderer", "gpu", "host", "main", "unresponsive"];
const file = (app, name) => path.join(app.getPath("userData"), name);
function readJson(target) {
  try {
    return JSON.parse(fs.readFileSync(target, "utf8"));
  } catch {
    return null;
  }
}
// Finish on disk before the rename, so a power cut leaves the old or new file.
function writeJson(target, value) {
  const tmp = target + ".tmp";
  try {
    const fd = fs.openSync(tmp, "w", 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(value));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, target);
    return true;
  } catch (e) {
    console.warn("Could not save", path.basename(target), e.code);
    return false;
  }
}
const remove = (target) => {
  try {
    fs.rmSync(target, { force: true });
  } catch {}
};

const logFile = (app) => file(app, "crash-log.json");
const plainReason = (s) =>
  String(s || "unknown")
    .replace(/[^\w .:-]/g, "")
    .slice(0, 80);
// [{time, kind, reason, code, version}], oldest first, at most 20.
function crashLog(app = require("electron").app) {
  const list = readJson(logFile(app));
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (x) => x && kinds.includes(x.kind) && !Number.isNaN(Date.parse(x.time)),
    )
    .map((x) => ({
      time: new Date(x.time).toISOString(),
      kind: x.kind,
      reason: plainReason(x.reason),
      code: Number.isInteger(x.code) ? x.code : null,
      version: plainReason(x.version),
    }))
    .slice(-20);
}

// True once something happened LIMIT times within the window.
function counter(limit = LIMIT, span = WINDOW, clock = Date.now) {
  let times = [];
  const hit = () => {
    const now = clock();
    times = times.filter((t) => now - t < span).concat(now);
    return times.length >= limit;
  };
  hit.reset = () => (times = []);
  return hit;
}

function create(electron, argv = process.argv) {
  const { app, dialog, safeStorage } = electron;
  // The update check starts and stops Sugar by itself. It must leave no trace.
  const idle = argv.includes("--self-test");
  // A Mac starts Sugar without arguments, so this can only be asked once the
  // app is ready.
  let quiet;
  const startHidden = () =>
    (quiet ??= !idle && (argv.includes(HIDDEN) || openedHidden(app)));
  const crashes = counter(),
    hostEnds = counter(),
    gpuEnds = counter();
  let win,
    desktop,
    halt = () => {},
    quitting = false,
    ready = false,
    marking = false,
    // The open room, with what is needed to come back to it.
    session = null,
    drafts = null,
    // The person's own TURN relay. It only ever lives in memory.
    relay = null,
    resume = false,
    offer = null,
    asking = null,
    restarting = false,
    gpuOff = false,
    lastError = "",
    lastErrorTime = 0;

  function log(kind, reason, code, version = app.getVersion()) {
    if (idle) return;
    writeJson(logFile(app), [
      ...crashLog(app).slice(-19),
      {
        time: new Date().toISOString(),
        kind,
        reason: plainReason(reason),
        code: Number.isInteger(code) ? code : null,
        version,
      },
    ]);
  }

  // Marker: present while Sugar runs, so finding one means it did not quit.
  const marker = () => file(app, "session.json");
  function encrypt(secret) {
    try {
      if (
        // A Mac asks for the person's password here after every update, because
        // Sugar has no Apple signature.
        process.platform === "darwin" ||
        !safeStorage.isEncryptionAvailable() ||
        (process.platform === "linux" &&
          ["basic_text", "unknown"].includes(
            safeStorage.getSelectedStorageBackend(),
          ))
      )
        return;
      return safeStorage
        .encryptString(JSON.stringify(secret))
        .toString("base64");
    } catch {}
  }
  function mark() {
    if (!marking) return;
    let room = null;
    if (session?.title) {
      const { id, title, invite, password } = session;
      room = id
        ? { id, title }
        : { title, secret: encrypt({ invite, password }) };
    }
    if (room && relay?.only === true) room.relay = true;
    writeJson(marker(), { version: app.getVersion(), room });
  }
  function unmark() {
    if (marking) remove(marker());
    marking = false;
  }
  function previous() {
    const old = readJson(marker());
    if (!old) {
      // An empty or cut off marker still means that Sugar did not quit.
      if (fs.existsSync(marker())) log("main", "closed unexpectedly");
      return null;
    }
    log("main", "closed unexpectedly", null, plainReason(old.version));
    const { id, title, secret } = old.room || {};
    if (typeof title !== "string" || !title) return null;
    const room = { title: title.slice(0, 100) };
    if (old.room.relay === true) room.relay = true;
    if (typeof id === "string" && /^[a-f0-9-]{36}$/.test(id))
      return { ...room, id };
    try {
      const { invite, password } = JSON.parse(
        safeStorage.decryptString(Buffer.from(secret, "base64")),
      );
      if (typeof invite === "string") Object.assign(room, { invite, password });
    } catch {}
    return room;
  }

  const graphicsOff = () =>
    writeJson(file(app, "graphics.json"), { off: true, told: false });
  // Before the app is ready, once the profile folder is known.
  function prepare() {
    if (idle || !app.hasSingleInstanceLock()) return;
    // Without another way to draw, Chromium ends the whole app on the third
    // graphics crash, before it can be counted.
    const [first, second] = crashLog(app).slice(-2);
    if (
      fs.existsSync(marker()) &&
      first?.kind === "gpu" &&
      second?.kind === "gpu" &&
      Date.parse(second.time) - Date.parse(first.time) < WINDOW
    )
      graphicsOff();
    const state = readJson(file(app, "graphics.json"));
    if (state?.off === true) {
      gpuOff = true;
      app.disableHardwareAcceleration();
    }
    process.on("uncaughtException", (e) => broken(e, !win));
    process.on("unhandledRejection", (e) => broken(e));
    app.on("child-process-gone", (_, d) => {
      if (d.type !== "GPU" || d.reason === "clean-exit" || quitting) return;
      log("gpu", d.reason, d.exitCode);
      // Chromium tries software drawing by itself. This is for the next start.
      if (gpuEnds() && !gpuOff) graphicsOff();
    });
    app.on("before-quit", () => (quitting = true));
    app.on("will-quit", unmark);
  }
  // Messages can hold addresses or file names, so record only where it broke.
  function broken(error, fatal = false) {
    console.error(error);
    if (idle) return;
    const at = /([\w-]+\.js:\d+):\d+/.exec(error?.stack || "")?.[1];
    const reason = [error?.code || error?.name || "Error", at]
      .filter(Boolean)
      .join(" ");
    if (reason !== lastError || Date.now() - lastErrorTime > 60000)
      log("main", reason);
    lastError = reason;
    lastErrorTime = Date.now();
    // Without a window Sugar would keep running unseen and block new starts.
    if (!fatal || quitting) return;
    quitting = true;
    dialog.showErrorBox(
      tr("Sugar could not start"),
      tr(
        "Start Sugar again. If this keeps happening, install the latest version.",
      ),
    );
    unmark();
    app.exit(1);
  }

  function install(options) {
    ({ win, desktop, halt } = options);
    const { handle } = options;
    const login = store.active() ? store.startup(app) : autostart({ app });
    if (!idle) {
      offer = previous();
      marking = true;
      mark();
    }
    const contents = win.webContents;
    contents.on("render-process-gone", (_, d) => gone(d));
    contents.on("did-finish-load", () => (ready = true));
    win.on("unresponsive", stuck);
    win.on("responsive", () => asking?.abort?.());
    // Windows ends the program right after this when someone signs out.
    win.on("session-end", () => {
      quitting = true;
      unmark();
    });
    handle("recovery", recovered);
    handle("keepDrafts", keepDrafts);
    handle("keepRelay", (input) => {
      relay = input ?? null;
      mark();
    });
    handle("startup", async () => {
      let state = null;
      try {
        state = await login.get();
      } catch (e) {
        state = { enabled: false, hidden: false, error: true };
      }
      return { login: state, gpuOff };
    });
    handle("setStartup", (input) => {
      if (idle) throw Error("Unavailable");
      return login.set(input);
    });
    handle("graphicsOn", () => {
      remove(file(app, "graphics.json"));
      if (fs.existsSync(file(app, "graphics.json")))
        throw Error("Could not change the graphics setting");
      gpuOff = false;
    });
    if (startHidden()) tuck();
  }
  // Started at sign-in. The panel with the tray can take a while to appear.
  async function tuck() {
    for (let i = 0; i < 20; i++) {
      if ((await trayVisible()) && desktop.tuck()) return;
      if (!i) desktop.park();
      await new Promise((r) => setTimeout(r, 1500));
      if (win.isDestroyed()) return;
    }
  }

  // The window
  function load() {
    if (quitting || win.isDestroyed()) return;
    resume = !!session;
    restarting = true;
    win
      .loadFile("index.html")
      .catch(() => {})
      .finally(() => (restarting = false));
  }
  async function gone({ reason, exitCode }) {
    if (quitting || idle) return;
    const wasStuck = asking === "restart";
    asking?.abort?.();
    asking = null;
    ready = false;
    if (!wasStuck) log("renderer", reason, exitCode);
    // Guests stay in a room that is hosted here. Only this member drops out.
    halt(true);
    if (!crashes()) return setTimeout(load, 300);
    const { response } = await dialog.showMessageBox({
      type: "error",
      title: "Sugar",
      message: tr("The Sugar window keeps closing."),
      detail: session?.id
        ? tr("Your room is still open for your friends. Quitting closes it.")
        : tr("Try again, or quit and start Sugar later."),
      buttons: [tr("Try again"), tr("Quit Sugar")],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (response === 1) return app.quit();
    crashes.reset();
    load();
  }
  async function stuck() {
    if (quitting || idle || asking || win.webContents.isCrashed()) return;
    const restart = () => {
      log("unresponsive", "not responding");
      asking = "restart";
      win.webContents.forcefullyCrashRenderer();
    };
    if (!win.isVisible() || win.isMinimized()) return restart();
    const question = (asking = new AbortController());
    const { response } = await dialog.showMessageBox(win, {
      type: "warning",
      title: "Sugar",
      message: tr("Sugar is not responding."),
      detail: tr(
        "You can wait, or restart the window. Sugar then returns to your room.",
      ),
      buttons: [tr("Wait"), tr("Restart window")],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
      signal: question.signal,
    });
    if (asking !== question) return;
    asking = null;
    if (response === 1 && !question.signal.aborted) restart();
  }
  // Someone playing a game does not see that their microphone is off.
  function tell(text) {
    const body = tr.said(text);
    if (win.isDestroyed() || win.isFocused()) return;
    // Coming back to the room must not depend on the desktop's notifications.
    try {
      if (desktop.balloon?.("Sugar", body, () => desktop.show())) return;
      const { Notification } = electron;
      if (!Notification?.isSupported()) return;
      const note = new Notification({ title: "Sugar", body });
      note.on("click", () => desktop.show());
      note.show();
    } catch (e) {
      console.warn("Notification failed", e.message);
    }
  }

  // Asked once by each new page: what to return to, or what to offer.
  function recovered() {
    const out = { relay };
    if (gpuOff) {
      const state = readJson(file(app, "graphics.json"));
      if (state?.told === false) {
        out.gpuOff = true;
        writeJson(file(app, "graphics.json"), { off: true, told: true });
      }
    }
    if (resume && session) {
      const { id, invite, password, name } = session;
      out.resume = { ...(id ? { id } : { invite, password }), name, drafts };
      out.resume.told = messages.window;
      tell(messages.window);
    } else if (offer && !session) out.offer = offer;
    resume = false;
    offer = null;
    return out;
  }
  const messages = {
    window:
      "The Sugar window had to restart, so your microphone, camera and screen share are off.",
    host: "Your room had to restart, so your microphone, camera and screen share are off.",
  };
  // Unsent text only ever lives in memory, and only for the open room.
  function keepDrafts(input) {
    drafts = null;
    if (!session || !input || typeof input.me !== "string") return;
    const list = Array.isArray(input.list) ? input.list.slice(0, 200) : [];
    drafts = {
      me: input.me.slice(0, 100),
      channel: String(input.channel ?? "").slice(0, 100),
      list: list
        .filter(
          (x) =>
            Array.isArray(x) &&
            typeof x[0] === "string" &&
            typeof x[1] === "string",
        )
        .map(([key, text]) => [key.slice(0, 100), text.slice(0, 4000)]),
    };
  }

  // The room
  const alive = (host) =>
    !!host && host.child.exitCode === null && host.child.signalCode === null;
  // True when this start returns to the room that is already open here.
  const returning = (options) => !!session?.id && options?.id === session.id;
  const secrets = (options) =>
    returning(options) && session.passphrase
      ? { ...options, passphrase: session.passphrase }
      : options;
  // A server that just died can hold its port for a moment.
  async function launch(start, again) {
    for (let left = again ? 6 : 0; ; left--)
      try {
        return await start();
      } catch (e) {
        if (
          left <= 0 ||
          !/in use|only one usage|os error (98|10048)/i.test(e.message)
        )
          throw e;
        await new Promise((r) => setTimeout(r, 500));
      }
  }
  function hosting(host, current) {
    host.exited.then(() => {
      if (!current() || quitting) return;
      const { exitCode, signalCode } = host.child;
      log("host", signalCode || "exited", exitCode);
    });
  }
  function opened(options, host) {
    session = {
      id: host?.id,
      name: String(options.name || "").slice(0, 32),
      ...(host
        ? { passphrase: options.passphrase }
        : { invite: options.invite, password: options.password }),
    };
  }
  function welcomed(title) {
    if (!session || typeof title !== "string") return;
    session.title = title.slice(0, 100);
    mark();
  }
  function left() {
    if (!session) return;
    session = drafts = null;
    resume = false;
    mark();
  }
  // The host's own connection ended. Works out if the room can come back.
  async function closed(host) {
    if (!host) return { type: "closed" };
    const message = { type: "closed", id: host.id, server: "failed" };
    const enough = hostEnds();
    // The connection can end a moment before the server's exit is noticed.
    await Promise.race([host.exited, new Promise((r) => setTimeout(r, 1000))]);
    if (!host.id || enough) return message;
    tell(messages.host);
    return { ...message, server: "restart", told: messages.host };
  }
  return {
    get startHidden() {
      return startHidden();
    },
    prepare,
    install,
    alive,
    returning,
    secrets,
    launch,
    hosting,
    opened,
    welcomed,
    left,
    closed,
    recovering: () => restarting,
    failed: (e) => broken(e, true),
    // Whether a room should outlast a window that is being restarted.
    holding: () => !!session,
    crashLog: () => crashLog(app),
  };
}
module.exports = { create, crashLog, counter };
