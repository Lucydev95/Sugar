const { _electron } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { rooms, connect } = require("./app/room");
(async () => {
  // Windows does not let a test move the folder with the old profile.
  if (process.platform === "win32") return console.log("Skipped on Windows");
  const cfg = fs.mkdtempSync(path.resolve("migration-"));
  const db = rooms(path.join(cfg, "Rally", "rooms"));
  const h = await db.host({ title: "Saved host", port: 47839 });
  const old = h.invite("127.0.0.1").replace("sugar:", "rally:");
  await new Promise((resolve) => {
    const c = connect(
      old,
      "Alice",
      (m) => {
        if (m.type === "welcome") {
          c.close();
          resolve();
        }
      },
      () => {},
    );
  });
  h.close();
  const app = await _electron.launch({
    executablePath: process.env.EXE || path.resolve("linux/electron"),
    env: { ...process.env, XDG_CONFIG_HOME: cfg, HOME: cfg },
    args: [...(process.env.EXE ? [] : ["app"]), "--no-sandbox"],
  });
  try {
    const p = await app.firstWindow();
    const profile = await app.evaluate(({ app }) => app.getPath("userData"));
    console.log(profile);
    assert.equal(profile, path.join(cfg, "Rally"));
    await p.fill("#nickname", "Alice");
    await p.click("#saved button", { timeout: 5000 });
    await p.waitForFunction(() => $("server").innerText === "Saved host");
    console.log("Upgrade and legacy invites passed");
  } finally {
    await app.close();
  }
})();
