const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const frame = {},
  handlers = {};
let display;
class BrowserWindow {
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
    whenReady: () => ({ then: (f) => f() }),
  },
  ipcMain: { handle: (name, fn) => (handlers[name] = fn), on() {} },
  BrowserWindow,
  desktopCapturer: {
    getSources: async () => [
      { id: "screen:1", name: "Monitor" },
      { id: "window:42", name: "Game" },
    ],
  },
  session: {
    defaultSession: {
      setPermissionRequestHandler() {},
      setDisplayMediaRequestHandler: (f) => (display = f),
    },
  },
};
(async () => {
  for (const platform of ["linux", "win32"]) {
    vm.runInNewContext(fs.readFileSync("app/main.js", "utf8"), {
      process: { platform, env: {} },
      __dirname: ".",
      require: (x) =>
        x === "./desktop"
          ? { install: () => ({ show() {} }) }
          : x === "electron"
            ? electron
            : x === "./internet"
              ? require("./app/internet")
              : x === "./room"
                ? { rooms: () => ({}) }
                : x === "./gaming-main"
                  ? require("./app/gaming-main")
                  : x === "./platform"
                    ? { install() {} }
                    : x === "./encoder"
                      ? require("./app/encoder")
                      : x === "./media-route"
                        ? require("./app/media-route")
                        : x === "./storage"
                          ? require("./app/storage")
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
  }
  console.log(
    "Source selection and explicit Windows audio opt-in passed with simulated Electron APIs",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
