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
// Runs before anything else reads the profile or the arguments.
function prepare(app, argv = process.argv) {
  // Windows shows the package the files of an installed Sugar, but keeps new
  // ones apart. A profile of its own stops the two from mixing.
  if (!app.commandLine.hasSwitch("user-data-dir"))
    app.setPath("userData", path.join(app.getPath("appData"), "SugarChat"));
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
module.exports = { active, prepare, startup, SIGNED_IN };
