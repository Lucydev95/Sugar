"use strict";
const fs = require("node:fs");
const path = require("node:path");

// Only the distro package manager runs with elevated privileges. Keep the
// existing client alive through authorization, installation and verification.
async function installLinux(file, item, app, run = runManager, files = fs) {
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
    app.relaunch({ execPath: executable, args: [] });
    app.quit();
    return "restarting";
  } catch {
    return "restartFailed";
  }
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
module.exports = { installLinux };
