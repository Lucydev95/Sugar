const { _electron } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + process.cwd() + "/setting" + process.pid,
    ],
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(15000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    async function open() {
      await p.click("#setupOptions");
      await p.getByText("Screen sharing", { exact: true }).click();
    }
    await open();
    await p.waitForFunction(
      () => !document.body.innerText.includes("Checking video encoders"),
    );
    assert.equal(await p.inputValue("#priority"), "game");
    for (const v of ["qsv", "amf", "nvenc", "webrtc", "auto"]) {
      await p.selectOption("#encoder", v);
      assert.equal(await p.isDisabled("#codec"), v === "webrtc");
      if (v !== "webrtc")
        for (const c of ["h264", "av1", "auto"])
          await p.selectOption("#codec", c);
    }
    await p.screenshot({ path: "quality05.png" });
    await p.selectOption("#encoder", "nvenc");
    await p.selectOption("#codec", "av1");
    await p.click("#save");
    await p.reload();
    await open();
    assert.equal(await p.inputValue("#encoder"), "nvenc");
    assert.equal(await p.inputValue("#codec"), "av1");
    await p.selectOption("#encoder", "webrtc");
    await p.click("#reset");
    assert.equal(await p.isDisabled("#codec"), false);
    assert.equal(await p.inputValue("#encoder"), "auto");
    assert.equal(await p.inputValue("#codec"), "auto");
    assert.deepEqual(errors, []);
    console.log("Encoder selector, codec controls, reload, reset passed");
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
