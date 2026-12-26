const {
  app,
  BrowserWindow,
  ipcMain,
  desktopCapturer,
  session,
  clipboard,
  globalShortcut,
} = require("electron");
const path = require("node:path");
const { rooms, connect } = require("./room");
let host, client, win, source, gaming, desktop, backups;
const { internet, deepLink } = require("./internet");
const mediaRoutes = require("./media-route").routes((m) => client?.send(m));
const storage = require("./storage");
const store = require("./store");
const tr = require("./lang");
const macos = require("./mac");
const lifecycle = require("./lifecycle").create(require("electron"));
let relayLink, handover, joined, leaving;
let pending = deepLink(process.argv || []),
  loaded = false;
let restoreRequested =
  process.platform === "win32" &&
  (process.argv || []).includes("--restore-window");
// The "Uninstall Sugar" entry of the Linux app menu.
const REMOVE = "--uninstall";
let removal,
  removalAsked = (process.argv || []).includes(REMOVE);
function askRemoval() {
  if (!loaded || !removalAsked) return;
  removalAsked = false;
  desktop.show();
  removal?.uninstall().catch((e) => console.warn("Not removed", e.message));
}
function presentInvite() {
  if (!desktop || !win || win.isDestroyed()) return;
  desktop.show(restoreRequested);
  restoreRequested = false;
  if (!loaded) return;
  if (pending) {
    win.webContents.send("invitation", pending);
    pending = null;
  }
}
if (app.requestSingleInstanceLock) {
  if (!app.requestSingleInstanceLock()) app.quit();
  else
    app.on("second-instance", (_, argv) => {
      if (argv.includes("--restore-window")) restoreRequested = true;
      pending = deepLink(argv) || pending;
      if (argv.includes(REMOVE)) removalAsked = true;
      // Signing in must not open a window that is already in the tray.
      const quiet = ["--hidden", store.SIGNED_IN].some((x) => argv.includes(x));
      if (quiet && !pending) return;
      presentInvite();
      askRemoval();
    });
}
// A Mac hands over links this way, also the one that started Sugar.
if (macos.mac) {
  app.on("open-url", (e, url) => {
    e.preventDefault();
    pending = deepLink([url]) || pending;
    presentInvite();
  });
  // A click on the icon in the Dock.
  app.on("activate", () => desktop?.show());
}
if (restoreRequested) app.disableHardwareAcceleration();
const muteKey = "CommandOrControl+Shift+M";
// Keeping the room leaves its server and internet link running for guests.
function stop(keep) {
  storage.clear();
  mediaRoutes.close();
  gaming?.stop();
  if (app.isReady()) globalShortcut.unregister(muteKey);
  const old = client;
  client = null;
  old?.close();
  if (keep !== true || !lifecycle.holding()) lifecycle.left();
  else if (host) return;
  relayLink?.stop();
  handover?.stop();
  host?.close();
  const ended = host?.exited;
  host = null;
  // Its files are only free once the process is gone.
  if (ended) backups?.hold(() => ended);
}
// Reuse existing profiles on upgrade. Respect explicitly selected test profiles.
const previous = path.join(app.getPath("appData"), "Rally");
if (
  !store.active() &&
  !app.commandLine.hasSwitch("user-data-dir") &&
  require("node:fs").existsSync(path.join(previous, "rooms"))
)
  app.setPath("userData", previous);
if (process.platform === "win32")
  app.commandLine.appendSwitch(
    "disable-features",
    "WebRtcAllowWgcDesktopCapturer,WebRtcAllowWgcWindowCapturer",
  );
if (process.platform === "linux")
  app.commandLine.appendSwitch(
    "enable-features",
    "AcceleratedVideoDecodeLinuxGL,AcceleratedVideoEncoder",
  );
const setLanguage = tr.main(app, app.getPath("userData"));
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
lifecycle.prepare();
const started = app.whenReady().then(() => {
  const db = rooms(path.join(app.getPath("userData"), "rooms"));
  relayLink = internet(
    path.join(app.getPath("userData"), "internet-addresses"),
  );
  win = new BrowserWindow({
    width: 1210,
    height: 800,
    minWidth: 900,
    minHeight: 625,
    backgroundColor: "#0b192a",
    frame: false,
    show: !lifecycle.startHidden && !app.commandLine.hasSwitch("self-test"),
    icon: path.join(__dirname, "sugar.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      backgroundThrottling: false,
      contextIsolation: true,
      sandbox: true,
      additionalArguments: store.active() ? ["--sugar-store"] : [],
    },
  });
  require("./encoder").install(ipcMain, win, app);
  if (macos.mac) macos.menu(require("electron"));
  else win.removeMenu();
  desktop = require("./desktop").install(win, require("electron"));
  // Only Sugar's own pop-out windows may open. Everything else is denied.
  const popouts = require("./popout-main").install(win, require("electron"));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("did-start-loading", () => {
    loaded = false;
    stop(lifecycle.recovering());
  });
  session.defaultSession.setPermissionRequestHandler((wc, p, cb, details) => {
    const allowed =
      (wc === win.webContents &&
        [
          "media",
          "display-capture",
          "speaker-selection",
          "fullscreen",
        ].includes(p)) ||
      (p === "fullscreen" && popouts.has(wc));
    if (!macos.mac || !allowed || p !== "media") return cb(allowed);
    macos
      .mediaAllowed(require("electron"), details.mediaTypes)
      .then(cb, () => cb(false));
  });
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    const selected = source;
    source = null;
    cb(selected && req.frame === win.webContents.mainFrame ? selected : {});
  });
  const handle = (key, fn) => ipcMain.handle(key, (_, data) => fn(data));
  lifecycle.install({ win, desktop, handle, halt: stop });
  handle("hotkey", (enabled) => {
    globalShortcut.unregister(muteKey);
    if (!enabled) return true;
    return globalShortcut.register(muteKey, () => {
      if (!win.isDestroyed()) win.webContents.send("mute");
    });
  });
  // The page may not navigate by itself, so it asks for the reload.
  handle("language", ({ language, reload }) => {
    setLanguage(language);
    desktop.relabel();
    if (macos.mac) macos.menu(require("electron"));
    if (reload) win.webContents.reload();
  });
  require("./platform").install(handle, app, win);
  macos.install(handle, require("electron"));
  require("./pages").install(handle, require("electron").shell);
  removal = require("./data-main").install(handle, require("electron"), win);
  require("./notify-main").install(handle, win, require("electron"), desktop);
  gaming = require("./gaming-main").install(handle, win, require("electron"));
  require("./presence-main").install(handle, win, require("electron"));
  require("./support").install(handle, require("electron"));
  require("./klipy").install(handle, require("electron"));
  handle("list", () => {
    let unreadable = 0;
    const servers = db.list(() => unreadable++);
    return {
      servers,
      unreadable,
      copies: handover.list(),
      joined: joined.list(),
    };
  });
  handle("copy", (text) => clipboard.writeText(text));
  handle("sources", async () => {
    if (macos.mac && !macos.screenAllowed(require("electron"), true)) return [];
    const enumerate = (thumbnailSize) =>
      desktopCapturer.getSources({
        types: ["screen", "window"],
        thumbnailSize,
      });
    let screens;
    try {
      const thumbnails = enumerate({ width: 260, height: 146 });
      screens =
        process.platform === "linux" && !process.env.WAYLAND_DISPLAY
          ? await Promise.race([
              thumbnails,
              new Promise((r) => setTimeout(() => r([]), 5000)),
            ])
          : await thumbnails;
    } catch (e) {
      console.warn("Screen thumbnails unavailable", e.message);
    }
    // X11 may time out generating thumbnails. The system portal handles
    // Wayland selection, so never re-open it when the user cancels.
    if (
      !screens?.length &&
      process.platform === "linux" &&
      !process.env.WAYLAND_DISPLAY
    )
      screens = await enumerate({ width: 0, height: 0 });
    choices = (screens || []).filter((x) => !popouts.captures(x.id));
    return choices.map(({ id, name, thumbnail }) => {
      let thumb = "";
      try {
        if (thumbnail && !thumbnail.isEmpty()) thumb = thumbnail.toDataURL();
      } catch {}
      return { id, name, thumb };
    });
  });
  let choices = [];
  // Titles only. Listing windows on Wayland would open the system picker.
  async function openWindows() {
    if (
      process.platform === "linux" &&
      (process.env.WAYLAND_DISPLAY ||
        process.env.XDG_SESSION_TYPE === "wayland")
    )
      return null;
    if (macos.mac && !macos.screenAllowed(require("electron"), false))
      return null;
    const number = (id) => id.split(":")[1];
    const own = new Set(
      BrowserWindow.getAllWindows().map((w) => number(w.getMediaSourceId())),
    );
    const list = await desktopCapturer.getSources({
      types: ["window"],
      thumbnailSize: { width: 0, height: 0 },
    });
    return list.filter(
      (x) => x.id.startsWith("window:") && !own.has(number(x.id)),
    );
  }
  handle("windowTitles", async () => {
    const list = await openWindows();
    return list && list.map(({ id, name }) => ({ id, name }));
  });
  // Offers one open window to "select", as if picked from "sources".
  handle("pickWindow", async ({ id, game, sound }) => {
    const video = (await openWindows())?.find((x) => x.id === id);
    if (!video) return null;
    const audio =
      sound === true
        ? await gaming.gameSound(id, [game, video.name]).catch(() => "")
        : "";
    choices = [video];
    return { id, name: video.name, sound: audio };
  });
  handle("select", ({ id, system }) => {
    const video = choices.find((x) => x.id === id);
    if (!video) throw Error("Source no longer available");
    source = { video };
    gaming.select(id, video.display_id);
    if (["win32", "darwin"].includes(process.platform) && system === true)
      source.audio = "loopback";
    choices = [];
  });
  handle("mediaRoute", (options) => client && mediaRoutes.open(options));
  handle("transfer", (options) =>
    storage.transfer(win, require("electron").dialog, options),
  );
  let archiving = false;
  backups = require("./backups").backups({
    root: path.join(app.getPath("userData"), "rooms"),
    file: path.join(app.getPath("userData"), "backups.json"),
    list: db.list,
    host: () =>
      host?.child.exitCode === null && host.child.signalCode === null
        ? host
        : null,
    busy: () => archiving,
    safeStorage: require("electron").safeStorage,
  });
  backups.start();
  handle("backupPlan", (id) => backups.get(id ?? undefined));
  handle("setBackupPlan", (input) => backups.set(input));
  handle("backupNow", (id) => backups.now(id ?? undefined));
  handle("chooseBackupDir", async (id) => {
    const res = await require("electron").dialog.showOpenDialog(win, {
      title: tr("Choose a folder for automatic backups"),
      properties: ["openDirectory", "createDirectory"],
    });
    if (res.canceled || !res.filePaths[0]) return false;
    return backups.setDir(id ?? host?.id, res.filePaths[0]);
  });
  handle("archive", async (input) => {
    if (archiving || client || host)
      throw Error("Stop hosting before managing backups");
    archiving = true;
    try {
      await backups.idle();
      return await require("./archive").dialogAction(
        path.join(app.getPath("userData"), "rooms"),
        win,
        require("electron").dialog,
        input,
      );
    } finally {
      archiving = false;
    }
  });
  handover = require("./handover-main").handover({
    userData: app.getPath("userData"),
    links: relayLink,
    hold: (fn) => backups.hold(async () => fn()),
    ended: (old) => {
      if (host === old) host = null;
      backups.hold(() => old.exited);
    },
    emit: (m) => win.isDestroyed() || win.webContents.send("event", m),
  });
  joined = require("./joined-main").joined({
    file: path.join(app.getPath("userData"), "servers.json"),
    handover,
    identity: (pin) =>
      storage.identity(app.getPath("userData"), "sugar://-/" + pin),
  });
  handle("glance", (key) => joined.glance(key));
  handle("savedInvite", (key) => joined.invite(key));
  handle("forgetServer", (key) => joined.forget(key));
  handle("hideIp", (on) => handover.hide(on === true));
  handle("follow", (input) =>
    input?.id
      ? handover.open(input.id, input.explicit === true)
      : handover.follow(),
  );
  handle("giveUp", () => handover.giveUp());
  handle("forgetCopy", (id) => handover.forget(id));
  // Gives the server to a stand-in, then this window can leave.
  handle("giveServer", async (to) => {
    if (!handover.successor() && !to) throw Error("Nobody can take over");
    await handover.give(to || handover.successor().id, true);
  });
  handle("closeServer", () => handover.close());
  handle("internetInvite", (options) =>
    relayLink.share(host, options, handover.front()),
  );
  handle("directInvite", (options) => {
    if (!host) throw Error("Start hosting first");
    return host.direct(options);
  });
  handle("stop", () => stop());
  // Measures the host's answer time, unless nobody can see the result.
  handle("pulse", (force) => {
    if (force !== true && (!win.isVisible() || win.isMinimized())) return false;
    if (!host) client?.ping();
    return true;
  });
  require("./probe").install(handle, { port: () => host?.port });
  require("./report").install(handle, {
    app,
    win,
    room: () => host,
    titles: () => db.list().map((r) => r.title),
  });
  handle("start", async (options) => {
    const again = lifecycle.returning(options);
    if (options.follow !== true) handover.giveUp();
    stop(again);
    if (!lifecycle.alive(host)) host = null;
    options = lifecycle.secrets(options);
    if (archiving) throw Error("Finish the backup operation first");
    const invitation = () => host.invite(host.addresses[0] || "127.0.0.1");
    let known = null;
    if (options.id && !host) {
      known = await handover.claimed(options.id);
      // A stand-in may be hosting. Two hosts would split the server.
      const invite =
        known || again ? null : await handover.elsewhere(options.id);
      if (invite) options = { ...options, id: undefined, invite, found: true };
    }
    if (known) host = known.host;
    if (!options.invite && (known || !host))
      await backups.hold(async () => {
        const next = (host =
          known?.host ??
          (await lifecycle.launch(
            () => db.host({ ...options, handover: true }),
            again,
          )));
        lifecycle.hosting(next, () => host === next);
        handover.hosted(next, known ? { ...known, host: next } : {});
        // The owner's address. Someone who stands in has their own.
        if (!known?.acting) relayLink.resume(next);
        next.onLinks(() => {
          if (host === next && !win.isDestroyed())
            win.webContents.send("event", {
              type: "links",
              invite: invitation(),
            });
        });
      });
    let denied = false;
    const emit = (m) => {
      if (["denied", "banned", "kicked"].includes(m.type)) denied = true;
      if (m.type === "closed" && denied) return;
      if (denied && client === c && m.type !== "denied") handover.removed();
      if (client === c && m.type === "welcome") {
        lifecycle.welcomed(m.title);
        if (!room) joined.remember(pin, m.title, options.invite);
        handover.connected({
          send: c.send,
          me: m.id,
          pin,
          title: m.title,
          invite: options.invite,
        });
      }
      if (client === c && !room && m.type === "handover" && !m.op)
        joined.routes(pin, m.on ? m.routes : []);
      if (client === c && handover.receive(m)) return;
      if (client === c && m.type === "media") return mediaRoutes.receive(m);
      if (client === c && !win.isDestroyed()) win.webContents.send("event", m);
    };
    const route = host
      ? host.invite("127.0.0.1")
      : await relayLink.route(options.invite);
    const pin = route.split("/")[3];
    const identity = storage.identity(app.getPath("userData"), route);
    const room = host;
    const c = connect(
      route,
      options.name,
      // These come from Sugar itself, never from the host.
      (m) => ["closed", "latency", "links"].includes(m.type) || emit(m),
      async (reason) => {
        if (client !== c) return;
        if (room) {
          // The server is on its way to another computer. Its last word follows.
          if (handover.movedAway(room)) return;
          return emit({ ...(await lifecycle.closed(room)), reason });
        }
        const follow = denied ? null : handover.lost(reason);
        emit({ type: "closed", follow, reason });
      },
      host?.owner,
      identity,
      options.invite ? options.password : undefined,
      require("./presence-main").greeting(options.presence, identity),
      (ms) => emit({ type: "latency", ms }),
    );
    client = c;
    lifecycle.opened(options, room);
    return host
      ? {
          addresses: host.addresses,
          invite: invitation(),
          acting: !!handover.acting(),
        }
      : options.found
        ? { member: true, invite: options.invite }
        : null;
  });
  ipcMain.on("send", (_, msg) => client?.send(msg));
  win.webContents.on("did-finish-load", () => {
    loaded = true;
    if (pending || restoreRequested) presentInvite();
    askRemoval();
  });
  win.loadFile("index.html");
});
started.catch(lifecycle.failed);
// A stand-in takes over before this computer leaves.
app.on("before-quit", (e) => {
  const next = leaving ? null : handover?.successor();
  if (!next) return stop();
  e.preventDefault();
  leaving = Promise.race([
    handover.give(next.id, true),
    new Promise((r) => setTimeout(r, 12000)),
  ])
    .catch((e) => console.warn("Could not hand the server over", e.message))
    .finally(() => app.quit());
});
app.on("will-quit", () => backups?.close());
app.on("window-all-closed", () => app.quit());
