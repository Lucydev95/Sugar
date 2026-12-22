"use strict";
// Takes the pictures for the Store listing with three real clients.
// Usage, on an empty display of at least 1920x1080: SHOTS=<folder> node store/screenshots.js
const { _electron } = require("playwright"),
  path = require("node:path");
const names = ["Mira", "Nova", "Kit"],
  apps = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(name) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--force-device-scale-factor=1.25",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + name,
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => console.log(name, e.message));
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setBounds({
      x: 0,
      y: 0,
      width: 1536,
      height: 864,
    }),
  );
  await p.fill("#nickname", name);
  return p;
}
async function shot(p, name) {
  await p.evaluate(() => {
    document.activeElement?.blur();
    alertCards.replaceChildren();
    $("toast")?.classList.remove("show");
  });
  await p.mouse.move(700, 2);
  await wait(500);
  await p.screenshot({
    path: path.join(process.env.SHOTS || ".", name + ".png"),
  });
  console.log(name);
}
const say = async (p, text) => {
  await p.fill("#message", text);
  await p.press("#message", "Enter");
  await wait(250);
};
// A small made-up game, so that no real one is in the pictures.
function playGame() {
  const c = document.createElement("canvas"),
    g = c.getContext("2d");
  c.width = 1280;
  c.height = 720;
  const stars = Array.from({ length: 160 }, (_, i) => [
    (i * 487) % 1280,
    (i * 211) % 520,
    1 + (i % 3),
  ]);
  const hills = (t, base, size, color, speed) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 720);
    for (let x = 0; x <= 1280; x += 8) {
      const at = x + t * speed;
      g.lineTo(
        x,
        base - Math.sin(at / 170) * size - Math.sin(at / 61) * size * 0.35,
      );
    }
    g.lineTo(1280, 720);
    g.fill();
  };
  let t = 0;
  setInterval(() => {
    t += 1;
    const sky = g.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, "#1a1147");
    sky.addColorStop(0.6, "#7b3f8f");
    sky.addColorStop(1, "#ff9f6b");
    g.fillStyle = sky;
    g.fillRect(0, 0, 1280, 720);
    g.fillStyle = "#fff";
    for (const [x, y, r] of stars)
      g.fillRect((x - t * r * 0.3 + 1e5) % 1280, y, r, r);
    g.fillStyle = "#ffe3a8";
    g.beginPath();
    g.arc(960, 210, 84, 0, 7);
    g.fill();
    hills(t, 520, 60, "#4b2a78", 0.6);
    hills(t, 600, 46, "#2c1a58", 1.4);
    hills(t, 670, 30, "#160d33", 2.6);
    const y = 330 + Math.sin(t / 22) * 26;
    g.fillStyle = "#4de9d9";
    g.beginPath();
    g.moveTo(430, y);
    g.lineTo(330, y - 34);
    g.lineTo(352, y);
    g.lineTo(330, y + 34);
    g.fill();
    g.fillStyle = "#ffb347";
    g.beginPath();
    g.moveTo(344, y - 12);
    g.lineTo(290 - (t % 7) * 4, y);
    g.lineTo(344, y + 12);
    g.fill();
    for (let i = 0; i < 6; i++) {
      g.fillStyle = "#ffe066";
      g.beginPath();
      g.arc(
        (((620 + i * 130 - t * 3) % 1400) + 1400) % 1400,
        330 + Math.sin(i * 1.7) * 90,
        13,
        0,
        7,
      );
      g.fill();
    }
    g.fillStyle = "#fff";
    g.font = "700 34px sans-serif";
    g.fillText("SCORE 12 480", 40, 60);
    g.fillText("COMET COVE", 1010, 60);
  }, 33);
  const stream = c.captureStream(30);
  navigator.mediaDevices.getDisplayMedia = async () => stream;
}
(async () => {
  const [a, b, c] = await Promise.all(names.map(open)),
    all = [a, b, c];
  await a.fill("#title", "Night Shift");
  await a.fill("#port", "47961");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  for (const p of [b, c]) {
    await p.click("#join");
    await p.fill("#url", invite);
    await p.click("#start");
    await p.waitForSelector("#room");
  }
  for (const p of all) {
    await p.waitForFunction(
      () =>
        peers.size === 2 &&
        [...peers.values()].every((x) => x.dc?.readyState === "open"),
    );
    await p.evaluate(() => $("intro").style.display = "none");
  }
  await say(c, "Movie or games tonight?");
  await say(a, "Games! I found a new map 🗺️");
  await say(b, "In. Give me ten minutes, the pizza is still in the oven 🍕");
  await a.evaluate(() =>
    api.send({
      type: "poll",
      op: "create",
      id: crypto.randomUUID(),
      channel: "general",
      question: "When do we start?",
      options: ["8 PM", "9 PM", "After the pizza"],
      multiple: false,
      anonymous: false,
      minutes: 0,
    }),
  );
  for (const p of all) await p.waitForSelector("#posts .pollOption");
  await a.locator("#posts .pollOption").nth(2).click();
  await b.locator("#posts .pollOption").nth(2).click();
  await c.locator("#posts .pollOption").nth(1).click();
  await say(c, "Fine, pizza wins. Save me a slice");
  await b.evaluate(() => {
    for (const [i, value] of [
      [0, "🎮"],
      [1, "🔥"],
      [4, "😂"],
    ])
      if (posts[i])
        api.send({
          type: "react",
          from: posts[i].from,
          id: posts[i].id,
          value,
        });
  });
  await a.evaluate(() => {
    const m = posts.at(-1);
    api.send({ type: "react", from: m.from, id: m.id, value: "😂" });
    api.send({
      type: "schedule",
      op: "create",
      id: crypto.randomUUID(),
      title: "Friday game night",
      text: "Bring snacks. New players welcome.",
      start: new Date().setHours(20, 0, 0, 0) + 3 * 86400000,
      minutes: 120,
      repeat: "weekly",
      voice: "Lounge",
      shifts: clockShifts(),
      zone: "UTC",
    });
  });
  for (const p of all) await p.click('[data-room="Lounge"]');
  for (const p of all)
    await p.waitForFunction(() => users.every((u) => u.voice));
  await wait(1500);
  await shot(a, "1-chat");

  await b.evaluate(playGame);
  await b.click("#share");
  await b.locator(".sources button").first().click();
  await b.selectOption("#size", "720");
  await b.selectOption("#fps", "30");
  await b.click("#begin");
  await b.waitForFunction(() => display?.active);
  await say(b, "Watch this landing");
  await a.locator('[aria-label^="Watch Nova"]').first().click();
  await wait(5000);
  await say(c, "Nobody has ever landed that 😄");
  await say(a, "Clip it if you do!");
  await wait(1000);
  await a.click("#dockStreams");
  await wait(800);
  await shot(a, "2-stream");
  await a.click("#dockStreams");
  await b.click("#share");
  await wait(800);

  await a.click("#startParty");
  await a.fill("#partyTitle", "Friday raid");
  await a.click("#partyCreate");
  await a.waitForSelector("#partyView");
  for (const p of [b, c]) {
    await p.click("#parties [data-party]");
    await p.waitForSelector("#partyView");
  }
  const party = async (p, text) => {
    await p.fill("#partyText", text);
    await p.click("#partySend");
    await wait(250);
  };
  await party(b, "Who picks the first game?");
  await party(c, "We vote, like civilized people");
  await party(a, "Two minutes, then ready check 🔥");
  for (const [p, name] of [
    [a, "Comet Cove"],
    [b, "Lantern Keep"],
    [c, "Tiny Racers"],
  ]) {
    await p.fill("#partyGame", name);
    await p.click("#partyPropose");
    await wait(300);
  }
  const vote = (p, name) =>
    p
      .locator("#partyGames [data-game]")
      .filter({ hasText: name })
      .locator(".partyVote")
      .click();
  await vote(b, "Comet Cove");
  await vote(c, "Comet Cove");
  await vote(a, "Lantern Keep");
  await a.click("#partyCheck");
  await b.click("#partyReady");
  await wait(1200);
  await shot(a, "3-party");

  await a.click("#options");
  await wait(1500);
  await shot(a, "4-voice");
  await a.getByText("Appearance", { exact: true }).click();
  await shot(a, "5-look");
  await a.click("#close");
  await a.click("#events");
  await a.waitForSelector(".eventCard");
  for (const p of [b, c]) {
    await p.click("#events");
    await p.click('.eventCard [data-do="going"]');
  }
  await wait(600);
  await shot(a, "6-events");
})()
  .catch(async (e) => {
    console.error(e);
    process.exitCode = 1;
    for (const [i, x] of apps.entries())
      await (await x.firstWindow())
        .screenshot({
          path: path.join(process.env.SHOTS || ".", "failure" + i + ".png"),
        })
        .catch(() => {});
  })
  .finally(async () => {
    await Promise.race([
      Promise.all(apps.map((x) => x.close().catch(() => {}))),
      wait(6000),
    ]);
    process.exit();
  });
