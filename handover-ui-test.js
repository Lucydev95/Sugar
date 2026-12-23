// Host handover with three desktop clients. SHOT=folder also saves pictures.
const { _electron } = require("playwright"),
  assert = require("node:assert"),
  path = require("node:path");
const names = ["", "Ann", "Ben", "Cas"],
  apps = [];
const root = path.join(process.cwd(), "tmp" + process.pid);
async function open(i) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE && !process.env.EXEAPP ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + root + i,
    ],
    timeout: 30000,
  });
  apps[i] = app;
  const p = await app.firstWindow();
  p.setDefaultTimeout(45000);
  p.on("pageerror", (e) => {
    console.log(i, e.stack);
    process.exitCode = 1;
  });
  if (process.env.DEBUG)
    app.process().stderr.on("data", (d) => {
      if (!/dbus|gpu|vaapi|GL/i.test(d)) console.log(i, String(d).trim());
    });
  await p.fill("#nickname", names[i]);
  return p;
}
const has = (p, sel, text) =>
  p.waitForFunction(
    ([sel, text]) =>
      [...document.querySelectorAll(sel)].some((e) =>
        e.textContent.includes(text),
      ),
    [sel, text],
  );
const say = async (p, text) => {
  await p.fill("#message", text);
  await p.press("#message", "Enter");
};
const read = (p, text) => has(p, "#posts article", text);
const local = (p) =>
  p.evaluate(() => host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"));
async function join(p, invite) {
  await p.click("#join");
  await p.fill("#url", invite);
  await p.click("#start");
  await p.waitForSelector("#room");
}
async function shot(p, name) {
  if (!process.env.SHOT) return;
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(process.env.SHOT, name + ".png") });
}
(async () => {
  let [a, b, c] = await Promise.all([open(1), open(2), open(3)]);
  await a.fill("#title", "Night Shift");
  await a.fill("#port", "47990");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await local(a);
  for (const p of [b, c]) await join(p, invite);
  await say(a, "from the start");
  await read(c, "from the start");

  // Choosing a stand-in
  await a.click("#manage");
  await a.click("#adminTab-handover");
  await a.waitForFunction(() => $("standInChoice").options.length === 2);
  await a.selectOption("#standInChoice", { label: "Ben" });
  await a.click("#askStandIn");
  await has(a, "#standIns", "Waiting for their answer");
  await has(b, "#heading", "Stand in for Ann?");
  await shot(b, "consent");
  await b.click("#standIn");
  await has(a, "#standIns", "copy up to date");
  await shot(a, "settings");
  assert(await c.isHidden("#handover"));
  await a.click("#close");
  assert.equal(await b.innerText("#handover"), "You are a stand-in");

  // Everyone is talking, Cas is muted
  for (const p of [a, b, c]) {
    await p.click('[data-room="Lounge"]');
    await p.waitForFunction(() => !!mic);
  }
  await c.click("#mic");
  await b.fill("#message", "half a thought");
  await a.click("#exit");
  await shot(a, "leave");
  await a.click("#giveAndLeave");
  await a.waitForSelector("#home");
  await has(b, "#status", "Hosting for Ann");
  await has(c, "#status", "Hosted by Ben");
  await shot(b, "hosting");
  // Ann sees on her start screen that people are on her server
  await a.waitForSelector("#saved .onlineDot");
  for (const [p, muted] of [
    [b, false],
    [c, true],
  ])
    assert.equal(
      await p
        .waitForFunction(() => mic && { muted })
        .then((v) => v.jsonValue())
        .then((v) => v.muted),
      muted,
    );
  assert.equal(await b.inputValue("#message"), "half a thought");
  await b.fill("#message", "");
  await b.waitForFunction(() =>
    [...peers.values()].some((p) => p.dc?.readyState === "open"),
  );
  await say(c, "while Ann was away");
  await read(b, "while Ann was away");
  assert.equal(await b.evaluate(() => roleOf(me)), "Member");
  assert(await b.isVisible("#invite"));
  console.log("Choosing a stand-in and leaving passed");

  // The owner comes back
  await a.click("#saved button");
  await has(a, "#status", "Hosted by Ben");
  await read(a, "while Ann was away");
  assert.equal(await a.evaluate(() => roleOf(me)), "Owner");
  assert(await a.isHidden("#invite"));
  await shot(a, "back");
  await b.waitForFunction(() => !!$("handover") && !$("handover").hidden);
  // The copy has to be complete first
  await a.waitForTimeout(2500);
  await a.click("#handover");
  await a.click("#takeBack");
  await has(a, "#status", "Hosting locally");
  for (const p of [b, c]) await has(p, "#status", "Connected");
  await say(b, "all together again");
  await read(a, "all together again");
  await read(a, "while Ann was away");
  await c.waitForFunction(() => !!mic);
  console.log("Taking hosting back passed");

  // Ann's PC loses power
  await a.click("#manage");
  await a.click("#adminTab-handover");
  await has(a, "#standIns", "copy up to date");
  const { spawnSync } = require("node:child_process");
  const pid = apps[1].process().pid;
  if (process.platform === "win32")
    spawnSync("taskkill", ["/F", "/T", "/PID", String(pid)]);
  const kids =
    process.platform === "win32"
      ? []
      : String(spawnSync("pgrep", ["-f", "user-data-dir=" + root + "1"]).stdout)
          .split("\n")
          .filter(Boolean)
          .map(Number);
  const all = [pid, ...kids];
  for (const k of [...all])
    all.push(
      ...String(spawnSync("pgrep", ["-P", String(k)]).stdout)
        .split("\n")
        .filter(Boolean)
        .map(Number),
    );
  const started = Date.now();
  for (const k of new Set(all))
    try {
      process.kill(k, "SIGKILL");
    } catch {}
  await shot(c, "searching");
  await has(b, "#status", "Hosting for Ann");
  await has(c, "#status", "Hosted by Ben");
  console.log("Taken over after", Date.now() - started, "ms");
  await say(c, "still running");
  await read(b, "still running");

  // Quitting Sugar as the stand-in, with nobody left to take over
  await b.click("#exit");
  await has(b, "#heading", "Stop hosting?");
  await b.getByText("Stop server", { exact: true }).click();
  await b.waitForSelector("#home");
  // Stopped on purpose, so Cas is told and does not go looking
  await c.waitForSelector("#home");
  await has(c, "#toast", "Ben stopped the server.");
  await has(b, "#saved", "You stand in for");
  await shot(b, "start-screen");
  await b.click("#saved [data-copy]");
  await b.click("#hostCopy");
  // The status text of the last session is still in the hidden room.
  await b.waitForSelector("#room");
  await has(b, "#status", "Hosting for Ann");
  await join(c, await local(b));
  await has(c, "#status", "Hosted by Ben");
  a = await open(1);
  if (await a.isVisible("#modal")) {
    await a.click("#reopen");
  } else await a.click("#saved button");
  await has(a, "#status", "Hosted by Ben");
  await read(a, "still running");
  await a.waitForTimeout(2500);
  // Quitting hands over by itself
  await apps[2].evaluate(({ app }) => void app.quit());
  await has(a, "#status", "Hosting locally");
  await has(c, "#status", "Connected");
  await read(a, "still running");
  console.log("Lost power, the start screen and quitting passed");
})()
  .catch(async (e) => {
    console.error(e);
    for (const [i, app] of apps.entries())
      if (app)
        try {
          const p = await app.firstWindow();
          console.log(
            names[i],
            await p.evaluate(() => [
              $("status").textContent,
              $("toast").textContent,
              $("modal").open && $("content").textContent,
              $("home").hidden,
            ]),
          );
        } catch {}
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps) await app?.close().catch(() => {});
    process.exit();
  });
