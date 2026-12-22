const { _electron } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  if (!process.env.EXE)
    throw Error("Set EXE to the extracted Linux package executable");
  const app = await _electron.launch({
    executablePath: process.env.EXE,
    args: [
      "--no-sandbox",
      "--user-data-dir=" + process.cwd() + "/tmp/rpmtest" + process.pid,
    ],
  });
  try {
    const p = await app.firstWindow();
    await p.waitForSelector("#setupOptions");
    await app.evaluate(({ app, shell }) => {
      const path = process.getBuiltinModule("path"),
        crypto = process.getBuiltinModule("crypto"),
        bytes = Buffer.from("harmless fixture");
      const root = app.getPath("userData");
      app.setPath("downloads", root);
      shell.showItemInFolder = (file) => (global.shown = path.basename(file));
      global.requests = [];
      global.commands = [];
      global.status = 126;
      const fs = process.getBuiltinModule("fs"),
        cp = process.getBuiltinModule("child_process");
      const exists = fs.existsSync,
        read = fs.readFileSync,
        access = fs.accessSync,
        spawn = cp.spawn;
      fs.existsSync = (f) =>
        ["/usr/bin/pkexec", "/usr/bin/dnf", "/usr/bin/apt-get"].includes(f) ||
        exists(f);
      fs.readFileSync = (f, ...a) =>
        f === "/opt/sugar-chat/resources/app/package.json"
          ? JSON.stringify({ name: "sugar-chat", version: "99.0.0" })
          : read(f, ...a);
      fs.accessSync = (f, ...a) =>
        f === "/opt/sugar-chat/electron" ? undefined : access(f, ...a);
      cp.spawn = (cmd, args, ...opts) => {
        if (cmd === "/bin/sh" && args[2] === "sugar-reopen") {
          global.restarted = args.slice(3);
          const helper = new (process.getBuiltinModule("events").EventEmitter)();
          helper.unref = () => {};
          setTimeout(() => helper.emit("spawn"), 0);
          return helper;
        }
        // Nothing was really installed, so the new version can't test itself.
        if (args.includes("--self-test"))
          return spawn(
            "/bin/echo",
            ["Sugar self-test passed 99.0.0"],
            ...opts,
          );
        if (cmd !== "/usr/bin/pkexec") return spawn(cmd, args, ...opts);
        global.commands.push([cmd, ...args]);
        const e = new (process.getBuiltinModule("events").EventEmitter)();
        setTimeout(() => e.emit("close", global.status), 100);
        return e;
      };
      global.realQuit = app.quit.bind(app);
      app.quit = () => {
        global.didQuit = true;
      };
      global.fetch = async (url) => {
        if (url.endsWith("/releases/latest"))
          return Response.json({
            tag_name: "v99.0.0",
            assets: [
              "Sugar-99.0.0-amd64.deb",
              "sugar-chat-99.0.0-1.x86_64.rpm",
            ].map((name) => ({
              name,
              digest:
                "sha256:" +
                crypto.createHash("sha256").update(bytes).digest("hex"),
              size: bytes.length,
            })),
          });
        global.requests.push(url);
        return new Response(bytes);
      };
    });
    const format = process.env.FORMAT || "RPM";
    assert.equal(await p.evaluate(() => api.installerFormat()), format);
    await p.click("#setupOptions");
    await p.getByText("Network & updates", { exact: true }).click();
    await p.waitForFunction(() => !checkingUpdate);
    // Simulate pressing Check during a slower in-flight automatic check.
    await app.evaluate(() => {
      const previous = global.fetch;
      global.fetch = async (...args) => {
        if (args[0].endsWith("/releases/latest"))
          await new Promise((r) => setTimeout(r, 500));
        return previous(...args);
      };
    });
    await p.evaluate(() => {
      prefs.autoDownload = false;
      void checkRelease();
    });
    await p.getByText("Check for updates", { exact: true }).click();
    await p.getByText("Download only", { exact: true }).click();
    await p.getByText("Verified package saved to Downloads.").waitFor();
    await p.getByText("Install and restart", { exact: true }).click();
    await p.waitForFunction(() =>
      $("update").textContent.includes("cancelled"),
    );
    assert(!(await app.evaluate(() => global.didQuit)));
    await p.click("#close");
    await p.fill("#nickname", "Mira");
    await p.fill("#title", "Test room");
    await p.fill("#port", "47952");
    await p.click("#start");
    await p.waitForSelector("#room");
    await p.evaluate(async () => {
      prefs.autoCheck = prefs.autoDownload = prefs.autoInstall = true;
      await checkRelease();
    });
    assert.equal(await app.evaluate(() => global.commands.length), 1);
    await p.click("#update");
    await p.getByText("Later", { exact: true }).click();
    assert(await p.evaluate(() => !!host));
    await app.evaluate(() => {
      global.status = 0;
    });
    await p.evaluate(() => leave());
    await p.waitForFunction(() =>
      $("update").textContent.includes("Restarting Sugar"),
    );
    const out = await app.evaluate(() => ({
      shown: global.shown,
      commands: global.commands,
      requests: global.requests,
      restart: global.restarted,
      quit: global.didQuit,
    }));
    const pkg =
      format === "RPM"
        ? "sugar-chat-99.0.0-1.x86_64.rpm"
        : "Sugar-99.0.0-amd64.deb";
    assert.equal(out.shown, pkg);
    assert.equal(out.requests.length, 2);
    assert(out.requests.every((x) => x.endsWith("/" + pkg)));
    assert.equal(out.commands.length, 2);
    for (const cmd of out.commands) {
      assert.deepEqual(cmd.slice(0, 5), [
        "/usr/bin/pkexec",
        "--disable-internal-agent",
        format === "RPM" ? "/usr/bin/dnf" : "/usr/bin/apt-get",
        "install",
        "-y",
      ]);
      assert(cmd[5].endsWith("/updates/" + pkg));
    }
    assert.deepEqual(out.restart, [
      String(app.process().pid),
      "/opt/sugar-chat/electron",
    ]);
    assert(out.quit);
    console.log(
      format,
      "manual download, cancel, defer while hosting, automatic install and relaunch request passed with simulated manager",
    );
  } finally {
    await app
      .evaluate(({ app }) => {
        if (global.realQuit) app.quit = global.realQuit;
      })
      .catch(() => {});
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
