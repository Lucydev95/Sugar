"use strict";
// Where this computer's chats and settings are, and how to remove them.
// Removing Sugar keeps them unless the person chooses otherwise.
const fs = require("node:fs"),
  path = require("node:path");
const { installedVersion, runRoot } = require("./linux-install");
const { autostart } = require("./autostart");
const { installerFormat } = require("./platform");
const store = require("./store");
const tr = require("./lang");
const PATIENCE = 60;

// Runs after Sugar is gone, because an open program holds its files. Nothing
// is deleted if Sugar is still there in the end.
function eraseAfterExit(
  folder,
  { pid = process.pid, platform = process.platform } = {},
) {
  if (!path.isAbsolute(folder) || path.dirname(folder) === folder)
    throw Error("Unknown data folder");
  const env = { ...process.env };
  let command, args;
  if (platform === "win32") {
    env.ELECTRON_RUN_AS_NODE = "1";
    command = process.execPath;
    args = [path.join(__dirname, "erase.js"), String(pid), folder];
  } else {
    // The program itself can already be removed here.
    command = "/bin/sh";
    args = [
      "-c",
      `n=0; while kill -0 "$1" 2>/dev/null; do n=$((n+1)); [ $n -lt ${PATIENCE * 5} ] || exit 1; sleep 0.2; done
n=0; while [ $n -lt 20 ]; do rm -rf -- "$2" && [ ! -e "$2" ] && exit; n=$((n+1)); sleep 0.5; done; exit 1`,
      "sugar-erase",
      String(pid),
      folder,
    ];
  }
  return new Promise((resolve, reject) => {
    const child = require("node:child_process").spawn(command, args, {
      cwd: path.dirname(folder),
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env,
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve(child);
    });
  });
}

function install(handle, electron, win, options = {}) {
  const { app, dialog, shell } = electron;
  const {
    format = installerFormat(),
    erase = eraseAfterExit,
    remove = (rpm) =>
      runRoot(
        rpm
          ? ["/usr/bin/dnf", "remove", "-y", "sugar-chat"]
          : ["/usr/bin/apt-get", "remove", "-y", "sugar-chat"],
      ),
    version = installedVersion,
    login = () => autostart({ app }),
    files = fs,
  } = options;
  const folder = () => app.getPath("userData");
  // Only a packaged Sugar can be removed, and only where Sugar can ask for it.
  const removable = () =>
    ["RPM", "DEB"].includes(format) &&
    files.existsSync(path.join(__dirname, "package-format")) &&
    files.existsSync("/usr/bin/pkexec") &&
    files.existsSync(format === "RPM" ? "/usr/bin/dnf" : "/usr/bin/apt-get");
  let asking = false;
  async function ask(text) {
    const { response } = await dialog.showMessageBox(win, {
      type: "warning",
      title: "Sugar",
      noLink: true,
      ...text,
    });
    return response;
  }
  const sure = async () =>
    (await ask({
      message: tr("Delete all Sugar data on this computer?"),
      detail:
        tr(
          "This deletes your chats, private messages, settings and every server you host here, for all of its members. It cannot be undone.\n\nFiles, clips and backups you saved elsewhere stay.",
        ) +
        "\n\n" +
        folder(),
      buttons: [tr("Cancel"), tr("Delete everything")],
      defaultId: 0,
      cancelId: 0,
    })) === 1;
  const once = (fn) => async () => {
    if (asking) return false;
    asking = true;
    try {
      return await fn();
    } finally {
      asking = false;
    }
  };
  const eraseData = once(async () => {
    if (!(await sure())) return false;
    await erase(folder());
    app.quit();
    return true;
  });
  const uninstall = once(async () => {
    if (!removable()) return false;
    const choice = await ask({
      type: "question",
      message: tr("Uninstall Sugar?"),
      detail: tr(
        "You can keep your chats, servers and settings on this computer. They come back when you install Sugar again.",
      ),
      buttons: [
        tr("Cancel"),
        tr("Uninstall and keep my chats"),
        tr("Delete everything"),
      ],
      defaultId: 1,
      cancelId: 0,
    });
    if (!choice || (choice === 2 && !(await sure()))) return false;
    const code = await remove(format === "RPM");
    // Closing the password question is a no.
    if (code === 126) return false;
    if (version()) {
      await ask({
        type: "error",
        message: tr("Sugar could not be uninstalled."),
        detail: tr(
          "Nothing was deleted. Try again, or use your software center.",
        ),
        buttons: [tr("OK")],
      });
      return false;
    }
    try {
      login().set({ enabled: false });
    } catch (e) {
      console.warn("Startup entry not removed", e.message);
    }
    if (choice === 2) await erase(folder());
    app.quit();
    return true;
  });
  handle("dataInfo", () => ({
    folder: folder(),
    store: store.active(),
    removable: removable(),
  }));
  handle("openData", async () => {
    const problem = await shell.openPath(folder());
    if (problem) throw Error(problem);
  });
  handle("eraseData", eraseData);
  handle("uninstall", uninstall);
  return { uninstall };
}
module.exports = { install, eraseAfterExit };
