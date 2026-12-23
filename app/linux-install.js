"use strict";
const fs = require("node:fs");
const path = require("node:path");
const root = "/opt/sugar-chat";

// Only the distro package manager runs with elevated privileges. Keep the
// existing client alive through authorization, installation and verification.
async function installLinux(
  file,
  item,
  app,
  run = runManager,
  files = fs,
  reopen = reopenAfterExit,
  check = require("./self-test").check,
) {
  const rpm = item.name.endsWith(".rpm");
  const manager = rpm ? "/usr/bin/dnf" : "/usr/bin/apt-get";
  if (!files.existsSync("/usr/bin/pkexec") || !files.existsSync(manager))
    return "unavailable";
  const before = installedVersion(files);
  const code = await run(manager, file);
  if (code === 126) return "cancelled";
  if (code === 127) return "denied";
  const now = installedVersion(files);
  // The package manager can stop halfway, with files already replaced.
  if (before && !now) return "unhealthy";
  if (now !== item.v) return code ? "failed" : "unchanged";
  if (code && before === item.v) return "failed";
  const executable = path.join(root, "electron");
  try {
    files.accessSync(executable, fs.constants.X_OK);
  } catch {
    return "unhealthy";
  }
  // The old version is still open here, so a broken one never replaces it.
  if (!(await check(executable, item.v))) return "unhealthy";
  try {
    // Explicitly use the new installed executable, never the old process
    // image or a stale invitation passed to the previous instance.
    await reopen(executable);
    app.quit();
    return "restarting";
  } catch {
    return "restartFailed";
  }
}
function installedVersion(files = fs) {
  try {
    const { name, version } = JSON.parse(
      files.readFileSync(path.join(root, "resources/app/package.json"), "utf8"),
    );
    return name === "sugar-chat" && typeof version === "string" ? version : "";
  } catch {
    return "";
  }
}
// app.relaunch() starts the new process with no_new_privs set. That disables
// the setuid Chromium sandbox, so Sugar crashes where user namespaces are
// restricted, and it blocks pkexec for the next update. Use a plain child.
function reopenAfterExit(executable, args = []) {
  const script =
    'n=0; while kill -0 "$1" 2>/dev/null && [ $n -lt 150 ]; do sleep 0.2; n=$((n+1)); done; shift; exec "$@"';
  return new Promise((resolve, reject) => {
    const child = require("node:child_process").spawn(
      "/bin/sh",
      ["-c", script, "sugar-reopen", String(process.pid), executable, ...args],
      { detached: true, stdio: "ignore" },
    );
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}
// dnf 4 and dnf 5 both take a package file for "downgrade". apt has no such
// command and needs the extra option.
function managerArgs(manager, file, downgrade = false) {
  if (manager.endsWith("dnf"))
    return [downgrade ? "downgrade" : "install", "-y", file];
  return ["install", "-y", ...(downgrade ? ["--allow-downgrades"] : []), file];
}
function runManager(manager, file, downgrade) {
  return runRoot([manager, ...managerArgs(manager, file, downgrade)]);
}
// The system asks for the password.
function runRoot(command) {
  return new Promise((resolve) => {
    const child = require("node:child_process").spawn(
      "/usr/bin/pkexec",
      ["--disable-internal-agent", ...command],
      { stdio: "ignore", cwd: "/" },
    );
    child.once("error", () => resolve(-1));
    child.once("close", resolve);
  });
}
module.exports = {
  installLinux,
  installedVersion,
  managerArgs,
  reopenAfterExit,
  runManager,
  runRoot,
};
