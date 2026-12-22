"use strict";
const fs = require("node:fs");
const path = require("node:path");

// Only the distro package manager runs with elevated privileges. Keep the
// existing client alive through authorization, installation and verification.
async function installLinux(
  file,
  item,
  app,
  run = runManager,
  files = fs,
  reopen = reopenAfterExit,
) {
  const rpm = item.name.endsWith(".rpm");
  const manager = rpm ? "/usr/bin/dnf" : "/usr/bin/apt-get";
  if (!files.existsSync("/usr/bin/pkexec") || !files.existsSync(manager))
    return "unavailable";
  const code = await run(manager, file);
  if (code === 126) return "cancelled";
  if (code === 127) return "denied";
  if (code !== 0) return "failed";
  const root = "/opt/sugar-chat";
  const executable = path.join(root, "electron");
  try {
    const installed = JSON.parse(
      files.readFileSync(path.join(root, "resources/app/package.json"), "utf8"),
    );
    if (installed.name !== "sugar-chat" || installed.version !== item.v)
      return "unchanged";
    files.accessSync(executable, fs.constants.X_OK);
    // Explicitly use the new installed executable, never the old process
    // image or a stale invitation passed to the previous instance.
    await reopen(executable);
    app.quit();
    return "restarting";
  } catch {
    return "restartFailed";
  }
}
// app.relaunch() starts the new process with no_new_privs set. That disables
// the setuid Chromium sandbox, so Sugar crashes where user namespaces are
// restricted, and it blocks pkexec for the next update. Use a plain child.
function reopenAfterExit(executable) {
  const script =
    'n=0; while kill -0 "$1" 2>/dev/null && [ $n -lt 150 ]; do sleep 0.2; n=$((n+1)); done; exec "$2"';
  return new Promise((resolve, reject) => {
    const child = require("node:child_process").spawn(
      "/bin/sh",
      ["-c", script, "sugar-reopen", String(process.pid), executable],
      { detached: true, stdio: "ignore" },
    );
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}
function runManager(manager, file) {
  return new Promise((resolve) => {
    const child = require("node:child_process").spawn(
      "/usr/bin/pkexec",
      ["--disable-internal-agent", manager, "install", "-y", file],
      { stdio: "ignore", cwd: "/" },
    );
    child.once("error", () => resolve(-1));
    child.once("close", resolve);
  });
}
module.exports = { installLinux, reopenAfterExit };
