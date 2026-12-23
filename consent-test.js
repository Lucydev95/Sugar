const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const frame = {},
  handlers = {};
let display;
let wayland, sources;
const listed = [];
class BrowserWindow {
  static getAllWindows() {
    return [new BrowserWindow()];
  }
  getMediaSourceId() {
    return "window:7:1";
  }
  constructor() {
    this.webContents = { on() {}, setWindowOpenHandler() {}, mainFrame: frame };
  }
  on() {}
  removeMenu() {}
  loadFile() {}
}
const electron = {
  app: {
    commandLine: { hasSwitch: () => true, appendSwitch() {} },
    on() {},
    getPath: () => ".",
    whenReady: () => ({ then: (f) => (f(), Promise.resolve()) }),
  },
  ipcMain: { handle: (name, fn) => (handlers[name] = fn), on() {} },
  BrowserWindow,
  desktopCapturer: {
    getSources: async (options) => {
      listed.push(options);
      return sources.filter((x) => options.types.includes(x.id.split(":")[0]));
    },
  },
  session: {
    defaultSession: {
      setPermissionRequestHandler() {},
      setDisplayMediaRequestHandler: (f) => (display = f),
    },
  },
};
// Load the helper as the platform under test would.
function gamingFor(platform) {
  const real = Object.getOwnPropertyDescriptor(process, "platform");
  delete require.cache[require.resolve("./app/gaming-main")];
  Object.defineProperty(process, "platform", { ...real, value: platform });
  try {
    return require("./app/gaming-main");
  } finally {
    Object.defineProperty(process, "platform", real);
  }
}
(async () => {
  for (const platform of ["linux", "win32"]) {
    wayland = {};
    sources = [
      { id: "screen:1", name: "Monitor" },
      { id: "window:42", name: "Game" },
      { id: "window:7:0", name: "-Sugar-" },
    ];
    vm.runInNewContext(fs.readFileSync("app/main.js", "utf8"), {
      process: { platform, env: wayland },
      __dirname: ".",
      require: (x) =>
        x === "./lang"
          ? Object.assign((text) => text, { main() {} })
          : x === "./popout-main"
          ? { install: () => ({ captures: () => false }) }
          : x === "./lifecycle"
            ? { create: () => new Proxy({}, { get: () => () => {} }) }
            : x === "./desktop"
              ? { install: () => ({ show() {} }) }
              : x === "./backups"
                ? { backups: () => ({ start() {} }) }
                : x === "./handover-main"
                  ? { handover: () => ({}) }
                : x === "electron"
                  ? electron
                  : x === "./internet"
                    ? require("./app/internet")
                    : x === "./room"
                      ? { rooms: () => ({}) }
                      : x === "./gaming-main"
                        ? gamingFor(platform)
                        : [
                              "./platform",
                              "./presence-main",
                              "./notify-main",
                            ].includes(x)
                          ? { install() {} }
                          : x === "./encoder"
                            ? require("./app/encoder")
                            : x === "./media-route"
                              ? require("./app/media-route")
                              : ["./storage", "./store", "./pages", "./support"].includes(x)
                                ? require("./app/" + x)
                                : ["./probe", "./report"].includes(x)
                                  ? { install() {} }
                                  : require(x),
    });
    for (const id of ["window:42", "screen:1"])
      for (const system of [false, true]) {
        await handlers.sources();
        handlers.select(null, { id, system });
        display({ frame }, (s) => {
          assert.equal(s.video.id, id);
          assert.equal(
            s.audio,
            platform === "win32" && system ? "loopback" : undefined,
          );
        });
        display({ frame }, (s) => assert.equal(s.video, undefined));
      }
    await handlers.sources();
    assert.throws(() => handlers.select(null, { id: "window:000" }));
    // Go Live lists titles without images, and leaves the open picker alone.
    listed.length = 0;
    const titles = await handlers.windowTitles();
    assert.equal(
      JSON.stringify(titles),
      JSON.stringify([{ id: "window:42", name: "Game" }]),
    );
    assert.equal(
      JSON.stringify(listed),
      '[{"types":["window"],"thumbnailSize":{"width":0,"height":0}}]',
    );
    handlers.select(null, { id: "screen:1" });
    display({ frame }, (s) => assert.equal(s.video.id, "screen:1"));
    assert.throws(() => handlers.select(null, { id: "window:42" }));
    for (const id of ["screen:1", "window:7:0", "window:000", undefined])
      assert.equal(await handlers.pickWindow(null, { id }), null);
    assert.throws(() => handlers.select(null, { id: "window:42" }));
    const picked = await handlers.pickWindow(null, { id: "window:42" });
    assert.equal(picked.name, "Game");
    assert.equal(picked.sound, "");
    assert.throws(() => handlers.select(null, { id: "screen:1" }));
    handlers.select(null, { id: "window:42" });
    display({ frame }, (s) => {
      assert.equal(s.video.id, "window:42");
      assert.equal(s.audio, undefined);
    });
    assert.throws(() => handlers.select(null, { id: "window:42" }));
    if (platform === "win32")
      assert.equal(
        (
          await handlers.pickWindow(null, {
            id: "window:42",
            game: "Game",
            sound: true,
          })
        ).sound,
        "process",
      );
    sources = sources.filter((x) => x.id !== "window:42");
    assert.equal(await handlers.pickWindow(null, { id: "window:42" }), null);
    if (platform === "linux")
      for (const key of ["WAYLAND_DISPLAY", "XDG_SESSION_TYPE"]) {
        wayland[key] = "wayland";
        listed.length = 0;
        assert.equal(await handlers.windowTitles(), null);
        assert.equal(await handlers.pickWindow(null, { id: "window:7" }), null);
        assert.equal(listed.length, 0, "Never opens the system picker");
        delete wayland[key];
      }
  }
  console.log(
    "Source selection, Go Live windows and explicit Windows audio opt-in passed with simulated Electron APIs",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
