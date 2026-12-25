"use strict";
const path = require("node:path");
const tr = require("./lang");
const mac = process.platform === "darwin";
function install(win, { app, Tray, Menu, nativeImage, ipcMain, screen }) {
  let tray,
    icon,
    balloonClick = null,
    parked = false,
    quitting = false;
  function show(recover = false) {
    if (quitting || win.isDestroyed()) return;
    parked = false;
    win.setSkipTaskbar(false);
    if (win.isMinimized()) win.restore();
    if (process.platform === "win32") {
      const bounds = win.getBounds();
      const visible = screen
        .getAllDisplays()
        .some(
          ({ workArea: r }) =>
            Math.min(r.x + r.width, bounds.x + bounds.width) -
              Math.max(r.x, bounds.x) >=
              100 &&
            Math.min(r.y + r.height, bounds.y + bounds.height) -
              Math.max(r.y, bounds.y) >=
              60,
        );
      if (recover === true || !visible) {
        if (win.isFullScreen()) win.setFullScreen(false);
        if (win.isMaximized()) win.unmaximize();
        const r = screen.getPrimaryDisplay().workArea;
        const width = Math.min(1210, r.width),
          height = Math.min(800, r.height);
        win.setBounds({
          x: r.x + Math.max(0, Math.floor((r.width - width) / 2)),
          y: r.y + Math.max(0, Math.floor((r.height - height) / 2)),
          width,
          height,
        });
      }
    }
    win.show();
    win.focus();
    if (process.platform === "win32") win.moveTop();
  }
  function hide() {
    if (quitting || win.isDestroyed()) return;
    if (!tray || tray.isDestroyed() || parked) {
      // Keep a taskbar recovery path if the tray could not be created.
      if (!win.isMinimized()) win.minimize();
      return;
    }
    // A hidden full-screen window would leave an empty black space on a Mac.
    if (mac && win.isFullScreen()) {
      win.once("leave-full-screen", hide);
      win.setFullScreen(false);
      return;
    }
    win.setSkipTaskbar(true);
    win.hide();
  }
  // Starting at sign-in: stay in the taskbar until a tray is there to find
  // Sugar in, then move over unless the window was opened in the meantime.
  function park() {
    if (win.isVisible()) return;
    parked = true;
    win.showInactive();
    win.minimize();
  }
  function tuck() {
    if (!tray || tray.isDestroyed()) return false;
    if (parked ? win.isMinimized() : !win.isVisible()) {
      parked = false;
      hide();
    }
    return true;
  }
  win.on("restore", () => (parked = false));
  const quit = () => app.quit();
  let menu;
  // Also runs again after the language changed.
  function relabel() {
    menu = Menu.buildFromTemplate([
      { label: tr("Show Sugar"), click: show },
      { type: "separator" },
      { label: tr("Quit Sugar"), click: quit },
    ]);
    if (tray && !tray.isDestroyed()) tray.setContextMenu(menu);
  }
  relabel();
  try {
    if (app.commandLine?.hasSwitch("self-test")) throw Error("Self-test");
    icon = nativeImage.createFromPath(path.join(__dirname, "sugar.png"));
    if (icon.isEmpty()) throw Error("Missing Sugar icon");
    const size = mac ? 18 : 32;
    const small = icon.resize({ width: size, height: size });
    // Sharp screens draw two dots for each one.
    if (mac)
      small.addRepresentation({
        scaleFactor: 2,
        dataURL: icon.resize({ width: 36, height: 36 }).toDataURL(),
      });
    tray = new Tray(small);
    tray.setToolTip("-Sugar-");
    tray.setContextMenu(menu);
    // In the menu bar of a Mac, a click opens the menu.
    if (!mac) {
      tray.on("click", show);
      tray.on("double-click", show);
    }
    tray.on("balloon-click", () => balloonClick?.());
  } catch (e) {
    tray?.destroy();
    tray = null;
    console.warn("System tray unavailable", e.message);
  }
  app.on("before-quit", () => {
    quitting = true;
  });
  app.on("will-quit", () => {
    tray?.destroy();
    require("electron").globalShortcut.unregisterAll();
  });
  win.on("session-end", () => {
    quitting = true;
  });
  win.on("close", (e) => {
    if (quitting) return;
    e.preventDefault();
    hide();
  });
  // On a Mac the Dock keeps minimized windows.
  if (!mac) win.on("minimize", hide);
  function updateSize() {
    if (!win.isDestroyed())
      win.webContents.send("window-size", win.isMaximized());
  }
  win.on("maximize", updateSize);
  win.on("unmaximize", updateSize);
  win.webContents.on("did-finish-load", updateSize);
  function updateShown() {
    if (!win.isDestroyed())
      win.webContents.send(
        "window-shown",
        win.isVisible() && !win.isMinimized(),
      );
  }
  for (const event of ["show", "hide", "minimize", "restore"])
    win.on(event, updateShown);
  win.webContents.on("did-finish-load", updateShown);
  ipcMain.on("window-action", (event, action) => {
    if (
      win.isDestroyed() ||
      event.sender !== win.webContents ||
      event.senderFrame !== win.webContents.mainFrame
    )
      return;
    switch (action) {
      case "quit":
        quit();
        break;
      case "hide":
        hide();
        break;
      case "maximize":
        win.isMaximized() ? win.unmaximize() : win.maximize();
        break;
      case "menu":
        menu.popup({ window: win });
        break;
    }
  });
  // Windows drops ordinary notifications of apps without a registered shortcut,
  // so they appear at the tray icon there. False means it was not shown.
  function balloon(title, text, click) {
    if (process.platform !== "win32" || !tray || tray.isDestroyed())
      return false;
    balloonClick = click;
    // Windows can refuse an icon that does not have its own large icon size.
    const size = Math.round(32 * screen.getPrimaryDisplay().scaleFactor);
    tray.displayBalloon({
      icon: icon.resize({ width: size, height: size }),
      iconType: "custom",
      title: title.slice(0, 60),
      content: text.slice(0, 250) || " ",
      noSound: true,
      respectQuietTime: true,
    });
    return true;
  }
  return { show, park, tuck, balloon, relabel };
}
module.exports = { install };
