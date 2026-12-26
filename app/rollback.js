"use strict";
// Gets the installer of the previous version and puts that version back.
const fs = require("node:fs"),
  path = require("node:path");
const guard = require("./update-guard");
const platform = require("./platform");
const tr = require("./lang");
const {
  reopenAfterExit,
  installedVersion,
  runManager,
} = require("./linux-install");

// Only installers with our own names, directly inside the updates folder.
async function clean(root, keep) {
  let names = [];
  try {
    names = await fs.promises.readdir(root);
  } catch {}
  for (const name of names) {
    const found = guard.parse(name);
    if (!found || (!found.partial && keep.includes(found.v))) continue;
    const file = path.join(root, name);
    try {
      if ((await fs.promises.lstat(file)).isFile())
        await fs.promises.unlink(file);
    } catch {}
  }
}
// The running version for going back, an unfinished update, and the newest
// download that still waits for its installation.
async function tidy(root, profile, version) {
  const { update, bad } = guard.read(profile);
  let names = [];
  try {
    names = await fs.promises.readdir(root);
  } catch {}
  const waiting = names
    .map((name) => guard.parse(name))
    .filter((x) => x && !x.partial && !bad.includes(x.v))
    .map((x) => x.v)
    .reduce((a, v) => (platform.newer("v" + v, a) ? v : a), version);
  await clean(root, [version, waiting, update?.from, update?.to.v]);
}

// The kept installer, or the same one from GitHub, both fully checked.
async function previous(root, update, format) {
  await fs.promises.mkdir(root, { recursive: true, mode: 0o700 });
  const kept = update.previous;
  if (kept?.v === update.from) {
    const dest = path.join(root, kept.name);
    if (await platform.matches(dest, kept)) return { dest, item: kept };
  }
  const item = await platform.release(update.from, format);
  const dest = path.join(root, item.name);
  if (!(await platform.matches(dest, item))) {
    await fs.promises.rm(dest, { force: true });
    await platform.download(item, dest);
    if (!(await platform.matches(dest, item)))
      throw Error("Integrity check failed");
  }
  return { dest, item };
}

// "restored" on Linux means the previous package is installed. On Windows and
// Mac, "closing" means the setup waits for this process to end.
async function restore(profile, system = {}) {
  const {
    os = process.platform,
    format = platform.installerFormat(),
    run = runManager,
    installed = installedVersion,
    spawn = require("node:child_process").spawn,
  } = system;
  const { update } = guard.read(profile);
  if (!update || !platform.newer("v" + update.to.v, update.from))
    return "unavailable";
  let found;
  try {
    found = await previous(path.join(profile, "updates"), update, format);
  } catch (e) {
    console.warn("Previous version unavailable", e.message);
    return "download";
  }
  const { dest, item } = found;
  if (os === "win32" || os === "darwin") {
    if (os === "darwin" && !require("./mac-install").replaceable())
      return "failed";
    guard.edit(profile, (s) => {
      if (s.update) s.update.rollback = true;
    });
    const child = platform.startSetup(dest, item, os, process.pid, spawn, [
      "/REOPEN",
    ]);
    if (!child) return "download";
    return new Promise((resolve) => {
      child.once("error", () => resolve("failed"));
      child.once("spawn", () => resolve("closing"));
    });
  }
  const code = await run(
    item.name.endsWith(".rpm") ? "/usr/bin/dnf" : "/usr/bin/apt-get",
    dest,
    true,
  );
  if (installed() !== update.from)
    return code === 126 || code === 127 ? "cancelled" : "failed";
  guard.edit(profile, (s) => s.update && guard.restored(s));
  return "restored";
}

const reasons = {
  cancelled: "The system prompt was not approved.",
  download:
    "The installer could not be downloaded. Check your internet connection and free disk space.",
  failed: "The installation failed.",
  unavailable: "There is no older version to go back to.",
};
// Shown instead of Sugar when a new version keeps failing.
async function offer(app, profile, system = {}) {
  const { dialog = require("electron").dialog, reopen = openAgain } = system;
  await app.whenReady();
  tr.main(app, profile);
  // Closing the small window must not end the process halfway.
  app.on("window-all-closed", () => {});
  const { update } = guard.read(profile);
  if (!update) return reopen(app);
  const { from, to } = update;
  const link = "github.com/Lucydev95/Sugar/releases";
  let problem = "";
  for (;;) {
    const { response } = await dialog.showMessageBox({
      type: "warning",
      title: "-Sugar-",
      message: problem
        ? tr("Sugar {0} could not be put back.", from)
        : tr("Sugar {0} did not start properly.", to.v),
      detail: problem
        ? tr(
            "{0} You can also download Sugar {1} from {2}.",
            problem,
            from,
            link,
          )
        : tr(
            "You can go back to Sugar {0}. Your chats and settings stay on this computer.",
            from,
          ) +
          (process.platform === "linux"
            ? " " + tr("Your system will ask for approval.")
            : ""),
      buttons: [
        tr("Go back to {0}", from),
        tr("Try {0} again", to.v),
        tr("Quit"),
      ],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    if (response === 2) return app.exit(0);
    if (response === 1) {
      guard.edit(profile, (s) => {
        if (s.update) Object.assign(s.update, { starts: 0, failed: false });
      });
      return reopen(app);
    }
    const close = progress(from, system);
    const result = await restore(profile, system).catch((e) => {
      console.error(e);
      return "failed";
    });
    close();
    if (result === "closing") return app.exit(0);
    if (result === "restored") return reopen(app);
    problem = tr(reasons[result]);
  }
}
async function openAgain(app) {
  if (process.platform === "linux")
    await reopenAfterExit(process.execPath, process.argv.slice(1));
  else app.relaunch();
  app.exit(0);
}
function progress(version, { window = true } = {}) {
  if (!window) return () => {};
  const { BrowserWindow } = require("electron");
  const win = new BrowserWindow({
    width: 420,
    height: 130,
    title: "-Sugar-",
    resizable: false,
    closable: false,
    backgroundColor: "#0b192a",
    icon: path.join(__dirname, "sugar.png"),
    webPreferences: { sandbox: true, javascript: false },
  });
  win.removeMenu();
  win.loadURL(
    "data:text/html;charset=utf-8," +
      encodeURIComponent(
        `<title>-Sugar-</title><body style="font:16px sans-serif;color:#dff;background:#0b192a;text-align:center;padding-top:20px">${tr("Getting Sugar {0} ready. This can take a few minutes.", version)}`,
      ),
  );
  return () => win.destroy();
}
module.exports = { clean, offer, previous, restore, tidy };
