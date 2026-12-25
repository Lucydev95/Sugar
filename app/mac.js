"use strict";
// What only a Mac needs: the menu bar at the top of the screen, and the
// questions macOS asks before an app may use the microphone or the screen.
const tr = require("./lang");
const mac = process.platform === "darwin";
const panes = {
  screen: "Privacy_ScreenCapture",
  audio: "Privacy_AudioCapture",
  microphone: "Privacy_Microphone",
  camera: "Privacy_Camera",
};

// Without this menu, copy, paste and quit have no keys on a Mac.
function menu({ Menu }) {
  const line = { type: "separator" };
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "SugarChat",
        submenu: [
          { label: tr("Hide Sugar"), role: "hide" },
          { label: tr("Hide other apps"), role: "hideOthers" },
          line,
          { label: tr("Quit Sugar"), role: "quit" },
        ],
      },
      {
        label: tr("Edit"),
        submenu: [
          { label: tr("Undo"), role: "undo" },
          { label: tr("Redo"), role: "redo" },
          line,
          { label: tr("Cut"), role: "cut" },
          { label: tr("Copy"), role: "copy" },
          { label: tr("Paste"), role: "paste" },
          { label: tr("Select all"), role: "selectAll" },
        ],
      },
      {
        label: tr("Window"),
        role: "window",
        submenu: [
          { label: tr("Minimize"), role: "minimize" },
          { label: tr("Close"), role: "close" },
        ],
      },
    ]),
  );
}

// macOS asks the person once. Later it answers with what they chose.
async function mediaAllowed({ systemPreferences }, types = []) {
  let ok = true;
  for (const [type, name] of [
    ["audio", "microphone"],
    ["video", "camera"],
  ])
    if (types.includes(type))
      ok = (await systemPreferences.askForMediaAccess(name)) && ok;
  return ok;
}

let asked = false;
// Listing the screens without permission never ends, so it only runs to make
// macOS ask. The permission counts from the next start of Sugar.
function screenAllowed({ systemPreferences, desktopCapturer }, ask) {
  if (systemPreferences.getMediaAccessStatus("screen") === "granted")
    return true;
  if (ask && !asked) {
    asked = true;
    desktopCapturer
      .getSources({ types: ["screen"], thumbnailSize: { width: 0, height: 0 } })
      .catch(() => {});
  }
  return false;
}

function install(handle, electron) {
  const { shell, app } = electron;
  handle("screenAllowed", () => !mac || screenAllowed(electron, false));
  handle("openPrivacy", (pane) => {
    if (!mac || !Object.hasOwn(panes, pane)) throw Error("Unknown setting");
    return shell.openExternal(
      "x-apple.systempreferences:com.apple.preference.security?" + panes[pane],
    );
  });
  // Leaves through the normal way out, then starts again.
  handle("reopen", () => {
    if (!mac) throw Error("Unavailable");
    app.relaunch();
    app.quit();
  });
}
module.exports = { mac, menu, mediaAllowed, screenAllowed, install };
