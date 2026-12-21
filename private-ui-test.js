const { _electron } = require("playwright"),
  assert = require("node:assert");
const apps = [];
async function open(i) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + i,
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(32000);
  p.on("pageerror", (e) => console.log(i, e.message));
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", "" + ["", "Mira", "Nova"][i]);
  return p;
}
const fs = require("node:fs"),
  path = require("node:path");
(async () => {
  const a = await open(1),
    b = await open(2);
  const click = (p, t) => p.getByText(t, { exact: true }).first().click();
  await a.fill("#port", "47913");
  await a.fill("#title", "Harbour");
  await a.click("#security");
  await a.fill("#guestPassword", "guest-testing");
  await a.fill("#historyKey", "host-testing");
  await a.fill("#confirmHistory", "host-testing");
  await click(a, "Apply to new server");
  await a.click("#start");
  await a.waitForSelector("#room");
  await a.click("#invite");
  await a.selectOption("#lifetime", "900");
  await a.click("#close");
  const link = process.env.INTERNET
    ? await a.evaluate(() => api.internetInvite(900))
    : await a.evaluate(() => host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"));
  await b.click("#join");
  await b.fill("#url", link);
  await b.fill("#joinPassword", "wrong");
  await b.click("#start");
  await b
    .waitForFunction(() => $("hint").textContent.includes("incorrect"))
    .catch(async (err) => {
      console.log(
        "Join status",
        await b.evaluate(() => [
          $("hint").textContent,
          $("room").hidden,
          $("start").disabled,
        ]),
      );
      throw err;
    });
  async function join() {
    await b.click("#join");
    await b.fill("#url", link);
    await b.fill("#joinPassword", "guest-testing");
    await b.click("#start");
    await b.waitForSelector("#room");
  }
  await join();
  const peer = () => [...peers.values()][0];
  for (const p of [a, b])
    await p.waitForFunction(() => [...peers.values()][0]?.secure);
  assert.equal(
    await a.evaluate(() => [...peers.values()][0].code),
    await b.evaluate(() => [...peers.values()][0].code),
  );
  for (const p of [a, b])
    await p.evaluate(() => directChat([...peers.keys()][0]));
  await a.evaluate(() => {
    const dc = [...peers.values()][0].dc,
      send = dc.send.bind(dc);
    dc.send = (data) => {
      if (typeof data === "string" && JSON.parse(data).type === "dm-box")
        window.envelope = data;
      send(data);
    };
  });
  await a.fill("#dmText", "quiet message");
  await a.press("#dmText", "Enter");
  await b.waitForFunction(() => $("dmList").textContent === "quiet message");
  assert(
    await a.evaluate(
      () => !!window.envelope && !window.envelope.includes("quiet message"),
    ),
  );
  await a.evaluate(() => {
    const dc = [...peers.values()][0].dc;
    dc.send(window.envelope);
    dc.send(JSON.stringify({ type: "private", text: "old format" }));
  });
  await a.fill("#dmText", "second");
  await a.press("#dmText", "Enter");
  await b.waitForFunction(() => $("dmList").children.length === 2);
  assert.equal(await b.locator("#dmList p").last().innerText(), "second");
  console.log(
    "Password prompt, matching security codes, sealed messages and duplicate suppression passed",
  );
  await a.click("#close");
  await b.click("#close");
  await b.evaluate(
    () =>
      (localStorage["dm.pin." + me + "." + [...peers.keys()][0]] = "obsolete"),
  );
  await b.click("#exit");
  await a.waitForFunction(() => users.length === 1);
  await join();
  await b.waitForFunction(() => [...peers.values()][0]?.changed);
  await b.evaluate(() => directChat([...peers.keys()][0]));
  assert(await b.isDisabled("#dmSend"));
  await b.click("#close");
  await b.click("#exit");
  await a.click("#exit");
  await click(a, "Stop server");
  await a.waitForSelector("#home");
  await click(a, "Harbour");
  await a.fill("#unlock", "host-testing");
  await click(a, "Unlock & host");
  await a.waitForSelector("#room");
  await a.click("#exit");
  await click(a, "Stop server");
  await a.waitForSelector("#home");
  const file = path.resolve("backup-test-" + process.pid + ".sugarbackup");
  await apps[0].evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ filePath: file, canceled: false });
  }, file);
  await apps[1].evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = async () => ({
      filePaths: [file],
      canceled: false,
    });
  }, file);
  await a.click("#security");
  await click(a, "Back up Harbour");
  await a.fill("#archiveKey", "external-backup");
  await a.fill("#confirmKey", "external-backup");
  await click(a, "Save encrypted backup");
  await a.waitForFunction(() => !$("modal").open);
  await b.click("#create");
  await b.click("#security");
  await click(b, "Restore a backup");
  await b.fill("#archiveKey", "external-backup");
  await click(b, "Choose backup");
  await b.waitForFunction(() => !$("modal").open);
  await click(b, "Harbour");
  await b.fill("#unlock", "host-testing");
  await click(b, "Unlock & host");
  await b.waitForSelector("#room");
  console.log(
    "Changed key blocked, history unlock and backup migration to second profile passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });
