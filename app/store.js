"use strict";
// The Microsoft Store version. Windows runs it from a package, so the Store
// installs and updates it, and the package itself holds the sign-in entry.
const path = require("node:path"),
  fs = require("node:fs");
const SIGNED_IN = "--at-sign-in",
  HIDDEN = "--hidden";
const active = () => process.windowsStore === true;
const file = (app) => path.join(app.getPath("userData"), "startup.json");
function hidden(app) {
  try {
    return JSON.parse(fs.readFileSync(file(app), "utf8")).hidden === true;
  } catch {
    return false;
  }
}
// Windows deletes what a Store app keeps in AppData when the app is removed,
// without asking. The person's own folder is left alone, so the chats are there
// again after a new installation. It also keeps this profile apart from the one
// of an installed Sugar.
function profile(app, exe = process.execPath) {
  const folder = path.join(app.getPath("home"), ".sugarchat");
  if (fs.existsSync(folder)) return folder;
  // Version 1.1.0 used AppData. Windows redirects that into the package's folder.
  const [, name, publisher] =
    /[\\/]([a-z0-9.-]+)_[^\\/]*_([a-z0-9]+)[\\/][^\\/]*$/i.exec(exe) || [];
  const seen = path.join(app.getPath("appData"), "SugarChat");
  const old = [
    name &&
      process.env.LOCALAPPDATA &&
      path.join(
        process.env.LOCALAPPDATA,
        "Packages",
        name + "_" + publisher,
        "LocalCache",
        "Roaming",
        "SugarChat",
      ),
    seen,
  ].find((x) => x && fs.existsSync(x));
  if (!old) return folder;
  try {
    move(old, folder);
  } catch (e) {
    // Another start can have moved it in the meantime.
    if (!fs.existsSync(folder)) {
      console.warn("Data not moved", e.code || e.message);
      return seen;
    }
  }
  return folder;
}
// Either the whole folder arrives or the old one stays as it is.
function move(from, to, files = fs) {
  try {
    return files.renameSync(from, to);
  } catch (e) {
    if (files.existsSync(to) || !files.existsSync(from)) throw e;
  }
  // Apps can be installed on another drive, where renaming is impossible.
  const part = to + ".part-" + process.pid;
  try {
    files.cpSync(from, part, { recursive: true, preserveTimestamps: true });
    files.renameSync(part, to);
  } catch (e) {
    files.rmSync(part, { recursive: true, force: true });
    throw e;
  }
  try {
    files.rmSync(from, { recursive: true, force: true });
  } catch {}
}
// Runs before anything else reads the profile or the arguments.
function prepare(app, argv = process.argv) {
  if (!app.commandLine.hasSwitch("user-data-dir"))
    app.setPath("userData", profile(app));
  if (argv.includes(SIGNED_IN) && hidden(app)) argv.push(HIDDEN);
}
async function task(action) {
  const run = require("node:util").promisify(
    require("node:child_process").execFile,
  );
  const core = path.join(__dirname, "rally-core.exe");
  const { stdout } = await run(core, ["--startup", action], {
    timeout: 8000,
    windowsHide: true,
  });
  return JSON.parse(stdout);
}
// The same two functions as in autostart.js.
function startup(app, ask = task) {
  const state = ({ enabled, locked }) => ({
    enabled: enabled === true,
    hidden: enabled === true && hidden(app),
    ...(locked && !enabled ? { locked: true } : {}),
  });
  return {
    get: async () => state(await ask("get")),
    async set(input) {
      const want = {
        enabled: input?.enabled === true,
        hidden: input?.enabled === true && input.hidden === true,
      };
      const now = await ask(want.enabled ? "on" : "off");
      if ((now.enabled === true) !== want.enabled)
        throw Error("The system did not keep this setting");
      const tmp = file(app) + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify({ hidden: want.hidden }));
      fs.renameSync(tmp, file(app));
      return state(now);
    },
  };
}
module.exports = { active, prepare, profile, move, startup, SIGNED_IN };
