const { _electron } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  if (!process.env.EXE)
    throw Error("Set EXE to the extracted RPM electron executable");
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
      global.fetch = async (url) => {
        if (url.endsWith("/releases/latest"))
          return Response.json({
            tag_name: "v0.9.1",
            assets: [
              "Sugar-0.9.1-amd64.deb",
              "sugar-chat-0.9.1-1.x86_64.rpm",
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
    assert.equal(await p.evaluate(() => api.installerFormat()), "RPM");
    await p.click("#setupOptions");
    await p.getByText("Network & updates", { exact: true }).click();
    await p.getByText("Check for updates", { exact: true }).click();
    await p.getByText("Download verified RPM", { exact: true }).click();
    await p.waitForFunction(() => $("toast").innerText.includes("Verified"));
    await p.click("#close");
    await p.evaluate(async () => {
      prefs.autoCheck = prefs.autoDownload = prefs.autoInstall = true;
      await checkRelease();
      await api.cancelUpdate();
    });
    assert.match(await p.innerText("#update"), /RPM.*on exit/);
    const [shown, requests] = await app.evaluate(() => [
      global.shown,
      global.requests,
    ]);
    assert.equal(shown, "sugar-chat-0.9.1-1.x86_64.rpm");
    assert.equal(requests.length, 2);
    assert(requests.every((x) => x.endsWith("/" + shown)));
    console.log(
      "Packaged manual and automatic update paths selected RPM with Debian listed first",
      requests,
    );
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
