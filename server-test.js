const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  assert = require("node:assert/strict"),
  { spawn } = require("node:child_process"),
  { once } = require("node:events");
const { connect } = require("./app/room");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-server-"));
async function test() {
  const file = path.join(root, "key");
  fs.writeFileSync(file, "sample server pass");
  const env = {
    ...process.env,
    SUGAR_DATA: root,
    SUGAR_PORT: "47914",
    SUGAR_TTL: "90",
    SUGAR_PASSWORD_FILE: file,
  };
  const child = spawn(process.execPath, ["server.js"], {
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    const [out] = await once(child.stdout, "data");
    assert(out.toString().includes("ready"));
    const invite = path.join(root, "direct.invite"),
      link = fs.readFileSync(invite, "utf8").trim();
    // Windows has no such file modes.
    if (process.platform !== "win32")
      assert.equal(fs.statSync(invite).mode & 0o077, 0);
    await new Promise((ok, no) => {
      const s = connect(
        link,
        "Tester",
        (m) => {
          if (m.type === "welcome") {
            s.close();
            ok();
          }
        },
        () => no(Error("Join failed")),
        undefined,
        undefined,
        "sample server pass",
      );
    });
    child.kill("SIGHUP");
    await new Promise((r) => setTimeout(r, 500));
    assert.notEqual(fs.readFileSync(invite, "utf8").trim(), link);
  } finally {
    const exit = once(child, "exit");
    child.kill("SIGTERM");
    await exit;
  }
  console.log(
    "Headless password join, private invite permissions, refresh and graceful shutdown passed",
  );
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
