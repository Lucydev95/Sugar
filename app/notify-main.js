"use strict";
// Desktop notifications and the window's focus, for notify.js in the window.
function install(handle, win, { Notification, nativeImage, screen }, desktop) {
  const icon = nativeImage.createFromPath(
      require("node:path").join(__dirname, "sugar.png"),
    ),
    shown = new Map();
  let balloon;
  // While Sugar quits, the page goes before its window does.
  const alive = () =>
    !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed();
  function focus() {
    if (alive())
      win.webContents.send("window-focus", win.isVisible() && win.isFocused());
  }
  for (const name of ["focus", "blur", "show", "hide", "minimize", "restore"])
    win.on(name, focus);
  win.webContents.on("did-finish-load", focus);
  function open(id) {
    if (!alive()) return;
    desktop.show();
    win.webContents.send("alert-click", id);
  }
  const clean = (text, max) => String(text ?? "").slice(0, max);
  // Linux desktops read the text as markup, and it comes from other members.
  const plain = (text) =>
    process.platform === "linux"
      ? text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      : text;
  handle("alert", ({ id, group, title, body }) => {
    group = clean(group, 200);
    title = clean(title, 120);
    body = clean(body, 300);
    // Windows drops ordinary notifications of apps without a registered shortcut.
    const tray = process.platform === "win32" && desktop.tray?.();
    if (tray && !tray.isDestroyed()) {
      balloon ??= tray.on("balloon-click", () => open(balloon.id));
      balloon.id = id;
      // Windows can refuse an icon that does not have its own large icon size.
      const size = Math.round(32 * screen.getPrimaryDisplay().scaleFactor);
      tray.displayBalloon({
        icon: icon.resize({ width: size, height: size }),
        iconType: "custom",
        title: title.slice(0, 60),
        content: body.slice(0, 250) || " ",
        noSound: true,
        respectQuietTime: true,
      });
      return true;
    }
    if (!Notification.isSupported()) return false;
    shown.get(group)?.close();
    const note = new Notification({
      title,
      body: plain(body),
      icon,
      silent: true,
    });
    shown.set(group, note);
    const forget = () => shown.get(group) === note && shown.delete(group);
    note.on("click", () => {
      forget();
      open(id);
    });
    note.on("close", forget);
    note.on("failed", forget);
    note.show();
    return true;
  });
  handle("clearAlerts", () => {
    for (const note of shown.values()) note.close();
    shown.clear();
  });
}
module.exports = { install };
