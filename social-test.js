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
  const close = (p) => p.click("#close");
  const click = (p, t) => p.getByText(t, { exact: true }).first().click();
  await a.fill("#port", "47889");
  await a.fill("#title", "Night Shift");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = process.env.INTERNET
    ? await a.evaluate(() => api.internetInvite())
    : await a.evaluate(() => host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"));
  async function join() {
    await b.click("#join");
    await b.fill("#url", invite);
    await b.click("#start");
    await b.waitForSelector("#room");
    for (const p of [a, b])
      await p.waitForFunction(
        () => [...peers.values()][0]?.dc?.readyState === "open",
      );
  }
  await join();
  const uid = await b.evaluate(() => me);
  const pic = "app/sugar.png";
  await b.click("#profile");
  await b.fill("#customStatus", "Late night");
  for (const k of ["avatar", "banner"]) {
    await b.setInputFiles("#" + k, pic);
    await b.waitForFunction(
      () => !$("content").innerText.includes("Processing…"),
    );
  }
  await click(b, "Save profile");
  await a.waitForFunction(() =>
    users.some((u) => u.status === "Late night" && u.avatar && u.banner),
  );
  await a.locator("#members .person").filter({ hasText: "Nova" }).click();
  await click(a, "Add friend");
  await close(a);
  await b.waitForFunction(() =>
    Object.values(book).some((c) => c.state === "incoming"),
  );
  await b.click("#friends");
  await b.locator("#content button").first().click();
  await click(b, "Accept friend");
  await click(b, "Private messages");
  await b.fill("#dmText", "direct only");
  await b.press("#dmText", "Enter");
  await close(b);
  await a.waitForFunction(() =>
    Object.values(book).some((c) => c.state === "friends" && c.unread === 1),
  );
  await a.click("#friends");
  await a.locator("#content button").first().click();
  await click(a, "Private messages");
  assert.equal(await a.innerText("#dmList"), "direct only");
  await close(a);
  assert(await a.evaluate(() => !posts.length));
  console.log(
    "Profile art, status, friend request, acceptance and private delivery passed",
  );
  for (const [key, value] of [
    ["text", "squad"],
    ["voice", "Raid"],
  ]) {
    await a.click(key === "text" ? "#addText" : "#addVoice");
    await a.fill("#newChannel", value);
    await a.locator("#content button").click();
  }
  await b.waitForFunction(
    () => channels.includes("squad") && meta.voice.includes("Raid"),
  );
  await a.click("#manage");
  for (const k of ["icon", "background"]) {
    await a.setInputFiles("#server-" + k, pic);
    await b.waitForFunction((k) => !!meta[k], k);
  }
  await close(a);
  for (const p of [a, b]) {
    await click(p, "squad");
    await p.click('[data-room="Lounge"]');
    await p.waitForFunction(() => !!mic);
  }
  await b.click('[data-room="Raid"]');
  await a.waitForFunction(
    () => users.every((u) => u.voice) && [...peers.values()][0].audio.muted,
  );
  await a.click('[data-room="Raid"]');
  await a.waitForFunction(() => ![...peers.values()][0].audio.muted);
  console.log("Custom channels, room artwork and voice separation passed");
  async function say(p, t) {
    await p.fill("#message", t);
    await p.press("#message", "Enter");
  }
  await say(a, "First");
  await b.waitForSelector("#posts article");
  await b.click('[title="Reply"]');
  await say(b, "Second");
  await a.waitForSelector(".quote");
  await a.locator('article [title="Edit"]').first().click();
  await a.fill("#content textarea", "Edited");
  await click(a, "Save edit");
  await b.waitForFunction(() => $("posts").textContent.includes("Edited"));
  await b.locator('article [title="React"]').first().click();
  await click(b, "🔥");
  await a.waitForSelector(".reaction");
  // A shrinking chat follows the newest message, so scroll up after that.
  await b.evaluate(async () => {
    $("feed").style.maxHeight = "140px";
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    $("feed").scrollTop = 0;
  });
  await a.locator('article [title="Pin"]').first().click();
  await b.waitForFunction(() => $("posts").textContent.includes("pinned"));
  assert.equal(await b.evaluate(() => $("feed").scrollTop), 0);
  await b.evaluate(() => ($("feed").style.maxHeight = ""));
  await b.click("#pins");
  assert((await b.innerText("#content")).includes("Edited"));
  await close(b);
  for (const kind of ["emoji", "sticker", "gif"]) {
    await a.click("#library");
    await click(a, "Manage");
    await a.fill('[placeholder="Short name"]', "custom" + kind);
    await a.selectOption("#content select", kind);
    await a.setInputFiles("#newArt", kind === "gif" ? "app/gifs/gg.gif" : pic);
    await click(a, "Add to server");
    await b.waitForFunction((k) => !!meta.assets["custom" + k], kind);
    await close(a);
  }
  await b.click("#library");
  // With a KLIPY key the picker opens on GIF search.
  await click(b, "GIFs & stickers");
  await b.fill("#content input:first-child", "hype");
  await click(b, "hype");
  await b.press("#message", "Enter");
  await say(b, ":customemoji: :customsticker: :customgif:");
  await a.waitForFunction(
    () =>
      document.querySelectorAll("article img.art").length === 4 &&
      [...document.querySelectorAll("article img.art")].every(
        (i) => i.naturalWidth,
      ),
  );
  console.log(
    "Reply, edit, reaction, pin, GIF search, custom emoji, sticker and GIF passed",
  );
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT });
  const dest = path.resolve("transfer" + process.pid + ".png");
  await apps[1].evaluate(({ dialog }, dest) => {
    dialog.showSaveDialog = async () => ({ filePath: dest, canceled: false });
  }, dest);
  await a.evaluate(
    async (data) => {
      const dt = new DataTransfer();
      dt.items.add(
        new File(
          [Uint8Array.from(atob(data), (x) => x.charCodeAt(0))],
          "hi.png",
          { type: "image/png" },
        ),
      );
      window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt }));
    },
    fs.readFileSync(pic, "base64"),
  );
  await click(a, "Send to Nova");
  await click(b, "Save file");
  await b.waitForFunction(
    () => document.querySelector("#transfers section>img")?.naturalWidth,
  );
  assert(fs.readFileSync(dest).equals(fs.readFileSync(pic)));
  console.log(
    "Drop, peer choice, explicit save, file bytes and preview passed",
  );
  if (process.env.VIDEO_TEST) {
    const movie = dest + ".webm";
    await apps[1].evaluate(({ dialog }, movie) => {
      dialog.showSaveDialog = async () => ({
        filePath: movie,
        canceled: false,
      });
    }, movie);
    const expected = await a.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext("2d"),
        stream = canvas.captureStream(24);
      const recorder = new MediaRecorder(stream, {
          mimeType: "video/webm;codecs=vp8",
        }),
        parts = [];
      recorder.ondataavailable = (e) => parts.push(e.data);
      const end = new Promise((resolve) => (recorder.onstop = resolve));
      recorder.start();
      for (let n = 0; n < 28; n++) {
        const frame = ctx.createImageData(320, 180);
        for (let i = 0; i < frame.data.length; i += 4) {
          frame.data[i] = Math.random() * 255;
          frame.data[i + 1] = n * 8;
          frame.data[i + 2] = 240;
          frame.data[i + 3] = 255;
        }
        ctx.putImageData(frame, 0, 0);
        await new Promise((r) => setTimeout(r, 45));
      }
      recorder.stop();
      await end;
      stream.getTracks().forEach((t) => t.stop());
      const file = new File(parts, "clip.webm", { type: "video/webm" });
      shareFiles([file]);
      return file.size;
    });
    assert(expected > 32768);
    await click(a, "Send to Nova");
    await click(b, "Save file");
    await b.waitForFunction(
      () => document.querySelector("#transfers video")?.videoWidth === 320,
    );
    assert.equal(fs.statSync(movie).size, expected);
    console.log("Multi-chunk WebM saved and decoded", expected);
  }
  await a.locator("#members .person").filter({ hasText: "Nova" }).click();
  await a.selectOption("#role", "Reader");
  await close(a);
  await b.waitForFunction(() => roleOf(me) === "Reader");
  await b.evaluate(() => {
    api.send({
      type: "chat",
      channel: "squad",
      id: crypto.randomUUID(),
      text: "blocked",
    });
    api.send({ type: "role", key: me, value: "Moderator" });
    api.send({ type: "channel", key: "text", value: "blocked" });
  });
  await a.evaluate(() => directChat([...peers.keys()][0]));
  await a.fill("#dmText", "Unsent draft");
  await b.click("#exit");
  await a.waitForFunction(() => users.length === 1);
  await a.waitForFunction(() => $("dmSend").disabled && !$("dmOffline").hidden);
  await b.fill("#nickname", "Nova II");
  await join();
  await a.waitForFunction(
    () => !$("dmSend").disabled && $("heading").textContent.includes("Nova II"),
  );
  assert.equal(await a.inputValue("#dmText"), "Unsent draft");
  await close(a);
  assert.equal(await b.evaluate(() => me), uid);
  assert(
    await b.evaluate(
      () =>
        roleOf(me) === "Reader" &&
        !channels.includes("blocked") &&
        !posts.some((p) => ["blocked", "direct only"].includes(p.text)) &&
        Object.values(book)[0].state === "friends" &&
        Object.values(meta.changes).some((c) => c.pinned && c.edited),
    ),
  );
  console.log(
    "Role enforcement, reconnect identity, history, friends and pins passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });
