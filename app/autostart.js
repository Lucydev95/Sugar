"use strict";
// Optional launch when the person signs in to the computer. The system's own
// entry is the only record, so this always shows what will really happen.
const path = require("node:path"),
  fs = require("node:fs");
const HIDDEN = "--hidden",
  NAME = "Sugar";

// During development and tests Electron is started with the app folder.
function command(app, proc = process) {
  return [proc.execPath, ...(proc.defaultApp ? [app.getAppPath()] : [])];
}

// Desktop entries quote arguments, then escape the whole value once more.
const quote = (arg) =>
  '"' +
  arg
    .replace(/["`$\\]/g, "\\$&")
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "%%") +
  '"';
const escape = (value) => value.replace(/\\/g, "\\\\");
function entry(args, hidden) {
  if (args.some((a) => /[\r\n\0]/.test(a))) throw Error("Unsupported path");
  return [
    "[Desktop Entry]",
    "Type=Application",
    "Name=Sugar",
    "Comment=Start Sugar when you sign in",
    // Desktops skip the entry once Sugar has been removed.
    "TryExec=" + escape(args[0]),
    "Exec=" + args.map(quote).join(" ") + (hidden ? " " + HIDDEN : ""),
    "Terminal=false",
    "StartupNotify=false",
    "X-GNOME-Autostart-enabled=true",
    "",
  ].join("\n");
}
function parse(text) {
  const keys = {};
  let inside = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("[")) inside = line.trim() === "[Desktop Entry]";
    const at = line.indexOf("=");
    if (inside && at > 0) keys[line.slice(0, at).trim()] = line.slice(at + 1);
  }
  const exec = (keys.Exec || "").trim();
  return {
    enabled:
      !!exec &&
      keys.Hidden?.trim() !== "true" &&
      keys["X-GNOME-Autostart-enabled"]?.trim() !== "false",
    hidden: exec.split(/\s+/).includes(HIDDEN),
    program: (keys.TryExec || "").trim().replace(/\\\\/g, "\\"),
  };
}
function linux({ app, env, proc, files }) {
  const folder = path.isAbsolute(env.XDG_CONFIG_HOME || "")
    ? env.XDG_CONFIG_HOME
    : path.join(app.getPath("home"), ".config");
  const file = path.join(folder, "autostart", "sugar-chat.desktop");
  function get() {
    let text;
    try {
      text = files.readFileSync(file, "utf8");
    } catch (e) {
      if (e.code === "ENOENT") return { enabled: false, hidden: false };
      throw e;
    }
    const { enabled, hidden, program } = parse(text);
    return {
      enabled: enabled && (!program || files.existsSync(program)),
      hidden,
    };
  }
  function set({ enabled, hidden }) {
    if (!enabled) return files.rmSync(file, { force: true });
    files.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + "." + proc.pid + ".tmp";
    try {
      files.writeFileSync(tmp, entry(command(app, proc), hidden));
      files.renameSync(tmp, file);
    } catch (e) {
      files.rmSync(tmp, { force: true });
      throw e;
    }
  }
  return { get, set };
}
const RUN = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
// The command that Windows runs at sign-in.
function readRun() {
  try {
    return require("node:child_process").execFileSync(
      path.join(process.env.SystemRoot, "System32", "reg.exe"),
      ["query", RUN, "/v", NAME],
      { encoding: "utf8", windowsHide: true, timeout: 5000, stdio: "pipe" },
    );
  } catch {
    return "";
  }
}
function windows({ app, proc, readEntry }) {
  const [exe, ...args] = command(app, proc);
  // Unquoted, Electron would cut the path at its first space when searching.
  const target = '"' + exe + '"';
  function get() {
    const { launchItems = [] } = app.getLoginItemSettings({ path: target });
    const item = launchItems.find((x) => x.name === NAME && x.scope === "user");
    // Task Manager can switch an entry off without removing it.
    return {
      enabled: !!item?.enabled,
      // Electron leaves options like this one out of the item's arguments.
      hidden:
        !!item &&
        readEntry()
          .trimEnd()
          .endsWith(" " + HIDDEN),
    };
  }
  const set = ({ enabled, hidden }) =>
    app.setLoginItemSettings({
      openAtLogin: enabled,
      enabled,
      name: NAME,
      path: target,
      args: [...args, ...(hidden ? [HIDDEN] : [])],
    });
  return { get, set };
}
// macOS 13 and later keep a list of apps that start at sign-in. It has no place
// for "in the background", so a small file next to the settings remembers it.
function macos({ app, files }) {
  const file = () => path.join(app.getPath("userData"), "start-hidden");
  const settings = { type: "mainAppService" };
  function get() {
    const enabled = app.getLoginItemSettings(settings).status === "enabled";
    return { enabled, hidden: enabled && files.existsSync(file()) };
  }
  function set({ enabled, hidden }) {
    app.setLoginItemSettings({ ...settings, openAtLogin: enabled });
    if (hidden) files.writeFileSync(file(), "");
    else files.rmSync(file(), { force: true });
  }
  return { get, set };
}
function openedHidden(app, platform = process.platform, files = fs) {
  if (platform !== "darwin") return false;
  return (
    app.getLoginItemSettings().wasOpenedAtLogin === true &&
    files.existsSync(path.join(app.getPath("userData"), "start-hidden"))
  );
}
function autostart({
  app,
  platform = process.platform,
  env = process.env,
  proc = process,
  files = fs,
  readEntry = readRun,
}) {
  const system =
    platform === "win32"
      ? windows({ app, proc, readEntry })
      : platform === "linux"
        ? linux({ app, env, proc, files })
        : platform === "darwin"
          ? macos({ app, files })
          : null;
  return {
    get: () => system?.get() ?? null,
    set(input) {
      if (!system) throw Error("Not supported on this system");
      const want = {
        enabled: input?.enabled === true,
        hidden: input?.enabled === true && input.hidden === true,
      };
      system.set(want);
      const now = system.get();
      if (now.enabled !== want.enabled || now.hidden !== want.hidden)
        throw Error("The system did not keep this setting");
      return now;
    },
  };
}
// A Linux tray object can exist while no desktop panel shows it.
async function trayVisible(platform = process.platform) {
  if (platform !== "linux") return true;
  const run = require("node:util").promisify(
    require("node:child_process").execFile,
  );
  const ask = (method, arg) => [
    ["gdbus", "call", "--session", "--dest=org.freedesktop.DBus"].concat(
      "--object-path=/org/freedesktop/DBus",
      "--method=org.freedesktop.DBus." + method,
      arg,
    ),
    ["dbus-send", "--session", "--print-reply"].concat(
      "--dest=org.freedesktop.DBus",
      "/org/freedesktop/DBus",
      "org.freedesktop.DBus." + method,
      "string:" + arg,
    ),
  ];
  for (const [tool, ...args] of ask(
    "NameHasOwner",
    "org.kde.StatusNotifierWatcher",
  ))
    try {
      const { stdout } = await run(tool, args, { timeout: 3000 });
      return /\btrue\b/.test(stdout);
    } catch {}
  return false;
}
module.exports = { autostart, openedHidden, trayVisible, entry, parse, HIDDEN };
