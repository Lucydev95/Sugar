"use strict";
const path = require("node:path");
function install(win, { app, Tray, Menu, nativeImage, ipcMain }) {
  let tray,
    quitting = false;
  function show() {
    if (quitting || win.isDestroyed()) return;
    win.setSkipTaskbar(false);
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  function hide() {
    if (quitting || win.isDestroyed()) return;
    if (!tray || tray.isDestroyed()) {
      // Keep a taskbar recovery path if the tray could not be created.
      if (!win.isMinimized()) win.minimize();
      return;
    }
    win.setSkipTaskbar(true);
    win.hide();
  }
  const quit = () => app.quit();
  const menu = Menu.buildFromTemplate([
    { label: "Show Sugar", click: show },
    { type: "separator" },
    { label: "Quit Sugar", click: quit },
  ]);
  try {
    const icon = nativeImage.createFromPath(path.join(__dirname, "sugar.png"));
    if (icon.isEmpty()) throw Error("Missing Sugar icon");
    tray = new Tray(icon.resize({ width: 32, height: 32 }));
    tray.setToolTip("-Sugar-");
    tray.setContextMenu(menu);
    tray.on("click", show);
    tray.on("double-click", show);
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
  win.on("minimize", hide);
  function updateSize() {
    if (!win.isDestroyed())
      win.webContents.send("window-size", win.isMaximized());
  }
  win.on("maximize", updateSize);
  win.on("unmaximize", updateSize);
  win.webContents.on("did-finish-load", updateSize);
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
  return { show };
}
module.exports = { install };
