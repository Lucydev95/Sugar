"use strict";
// Custom emojis, the picker, reactions and stream invitations between two real apps.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  zlib = require("node:zlib");
const apps = [],
  dirs = [];
async function open(i) {
  const dir = process.cwd() + "/tmp" + process.pid + i;
  dirs.push(dir);
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + dir,
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(16000);
  p.on("pageerror", (e) => {
    console.log(i, e.stack);
    process.exitCode = 1;
  });
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 200));
  });
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  return p;
}
const shot = (p, name) =>
  process.env.SHOTS && p.screenshot({ path: process.env.SHOTS + "/" + name });

// A minimal animated PNG writer. paint(frame, x, y) returns [r, g, b, a].
function apng(size, frames, ms, paint) {
  const chunk = (id, data) => {
    const body = Buffer.concat([Buffer.from(id), data]),
      out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body) >>> 0, body.length + 4);
    return out;
  };
  const u32 = (...list) => {
    const b = Buffer.alloc(4 * list.length);
    list.forEach((v, i) => b.writeUInt32BE(v, i * 4));
    return b;
  };
  const parts = [
    Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
    chunk(
      "IHDR",
      Buffer.concat([u32(size, size), Buffer.from([8, 6, 0, 0, 0])]),
    ),
    chunk("acTL", u32(frames, 0)),
  ];
  let n = 0;
  for (let f = 0; f < frames; f++) {
    const raw = Buffer.alloc(size * (size * 4 + 1));
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        raw.set(paint(f, x, y), y * (size * 4 + 1) + 1 + x * 4);
    parts.push(
      chunk(
        "fcTL",
        Buffer.concat([
          u32(n++, size, size, 0, 0),
          Buffer.from([ms >> 8, ms & 255, 3, 232, 0, 0]),
        ]),
      ),
    );
    const data = zlib.deflateSync(raw);
    parts.push(
      f ? chunk("fdAT", Buffer.concat([u32(n++), data])) : chunk("IDAT", data),
    );
  }
  parts.push(chunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(parts);
}
// Decodes stored artwork with the browser, independent of the code that made it.
const decoded = (p, name) =>
  p.evaluate(async (name) => {
    const { src } = meta.assets[name],
      data = Uint8Array.from(atob(src.split(",")[1]), (c) => c.charCodeAt(0)),
      d = new ImageDecoder({ data, type: "image/webp" });
    await d.tracks.ready;
    await d.completed;
    const t = d.tracks.selectedTrack,
      out = {
        length: src.length,
        count: t.frameCount,
        loops: t.repetitionCount === Infinity,
        ms: [],
        colors: [],
      };
    for (let i = 0; i < t.frameCount; i++) {
      const { image } = await d.decode({ frameIndex: i }),
        c = new OffscreenCanvas(
          image.displayWidth,
          image.displayHeight,
        ).getContext("2d", { willReadFrequently: true });
      out.size = [image.displayWidth, image.displayHeight];
      out.ms.push(image.duration / 1000);
      c.drawImage(image, 0, 0);
      const at = (x, y) => [
        ...c.getImageData(out.size[0] * x, out.size[1] * y, 1, 1).data,
      ];
      out.colors.push([at(0.5, 0.5), at(0.02, 0.02)]);
      image.close();
    }
    return out;
  }, name);
const near = (a, b, by = 24) => a.every((v, i) => Math.abs(v - b[i]) <= by);
const click = (p, text) => p.getByText(text, { exact: true }).first().click();
const text = (p) => p.inputValue("#message");

async function pictures(a, b) {
  const dir = dirs[0],
    file = (name, data) => {
      fs.writeFileSync(path.join(dir, name), data);
      return path.join(dir, name);
    };
  // Red, green and blue disks on a transparent background.
  const colors = [
    [230, 30, 30, 255],
    [30, 200, 60, 255],
    [40, 70, 230, 255],
  ];
  const disk = file(
    "Traffic Light.png",
    apng(200, 6, 150, (f, x, y) =>
      Math.hypot(x - 100, y - 100) < 80
        ? colors[Math.floor(f / 2)]
        : [0, 0, 0, 0],
    ),
  );
  let seed = 7;
  const noise = file(
    "noise.png",
    apng(160, 60, 40, () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return [seed >> 8, seed >> 12, seed >> 16, 255].map((v) => v & 255);
    }),
  );
  await a.click("#library");
  await click(a, "Manage");
  await a.setInputFiles("#newArt", disk);
  await a.waitForSelector(".artPreview img");
  assert.equal(
    await a.inputValue('[placeholder="Short name"]'),
    "traffic_light",
  );
  const info = await a.innerText(".artUpload small");
  assert.match(info, /KB · 112×112 · 3 frames/);
  await a.fill('[placeholder="Short name"]', "Bad name");
  await click(a, "Add to server");
  assert(await a.evaluate(() => !Object.keys(meta.assets).length));
  await a.fill('[placeholder="Short name"]', "disk");
  await shot(a, "manage.png");
  await click(a, "Add to server");
  await b.waitForFunction(() => meta.assets.disk);
  const made = await decoded(b, "disk");
  assert.equal(made.count, 3, "equal frames are merged");
  assert.deepEqual(made.ms, [300, 300, 300]);
  assert(made.loops);
  assert.deepEqual(made.size, [112, 112]);
  made.colors.forEach(([middle, corner], i) => {
    assert(near(middle, colors[i]), "frame " + i + " " + middle);
    assert.equal(corner[3], 0, "transparency survives");
  });
  // Too much for one emoji: fewer frames or a smaller size, never too large.
  await a.fill('[placeholder="Short name"]', "noise");
  await a.setInputFiles("#newArt", noise);
  await a.waitForSelector(".artPreview img");
  assert.match(await a.innerText(".artUpload small"), /reduced to fit/);
  await click(a, "Add to server");
  await b.waitForFunction(() => meta.assets.noise);
  const small = await decoded(b, "noise");
  assert(small.length <= 45000 && small.count > 5, JSON.stringify(small.count));
  assert(Math.abs(small.ms.reduce((x, y) => x + y) - 2400) < 60);
  // Animated WebP and GIF as sources.
  const again = file(
    "again.webp",
    Buffer.from(
      (await b.evaluate(() => meta.assets.disk.src)).split(",")[1],
      "base64",
    ),
  );
  for (const [name, kind, from] of [
    ["again", "sticker", again],
    ["dance", "gif", "app/gifs/hello.gif"],
    ["still", "emoji", "app/sugar.png"],
  ]) {
    await a.fill('[placeholder="Short name"]', name);
    await a.selectOption("#content select", kind);
    await a.setInputFiles("#newArt", from);
    await a.waitForFunction(
      () => !document.querySelector(".artUpload .primary").disabled,
    );
    await click(a, "Add to server");
    await b.waitForFunction((n) => meta.assets[n], name);
  }
  assert.equal((await decoded(b, "again")).count, 3);
  assert((await decoded(b, "dance")).count > 5);
  assert.equal((await decoded(b, "still")).count, 1);
  assert((await decoded(b, "dance")).length < 87000);
  await a.setInputFiles("#newArt", file("fake.gif", "not a picture"));
  await a.waitForFunction(() =>
    document
      .querySelector(".artUpload small")
      .textContent.includes("could not be read"),
  );
  await a.click("#close");
  console.log(
    "Animated PNG, WebP and GIF, timing, transparency and size limits passed",
    info,
    small.size,
    small.count,
  );
}

async function picker(a, b) {
  await a.click("#smile");
  await a.waitForFunction(
    () => document.querySelectorAll(".cell").length > 1800,
  );
  assert(await a.isVisible(".emojiList section [aria-label=':disk:']"));
  await shot(a, "picker.png");
  // Arrow keys, then typing goes back to the search.
  await a.keyboard.press("ArrowDown");
  const label = () =>
    a.evaluate(() => document.activeElement.emoji?.value || "");
  const first = await label();
  await a.keyboard.press("ArrowRight");
  assert.notEqual(await label(), first);
  await a.keyboard.press("ArrowLeft");
  assert.equal(await label(), first);
  await a.keyboard.press("ArrowDown");
  assert(await label());
  await a.keyboard.press("ArrowUp");
  assert.equal(await label(), first);
  await a.keyboard.type("dis");
  assert.equal(await a.inputValue("#emojiSearch"), "dis");
  await a.keyboard.press("Enter");
  assert.equal(await text(a), ":disk:");
  assert(!(await a.evaluate(() => $("modal").open)));
  await a.click("#smile");
  await a.fill("#emojiSearch", "rocket");
  await a
    .locator(".cell")
    .first()
    .click({ modifiers: ["Shift"] });
  await a.fill("#emojiSearch", "crying laugh");
  await a.keyboard.press("Enter");
  assert.equal(await text(a), ":disk:🚀😂");
  await a.click("#smile");
  assert.deepEqual(
    await a.evaluate(() =>
      [...document.querySelector(".emojiGrid").children]
        .slice(0, 3)
        .map((c) => c.emoji.value),
    ),
    ["😂", "🚀", ":disk:"],
    "recently used first",
  );
  await a.keyboard.press("Escape");
  await a.press("#message", "Enter");
  await b.waitForSelector("p.jumbo img.art.emoji");
  assert(
    await b.evaluate(() => document.querySelector(".jumbo img").naturalWidth),
  );

  // Suggestions
  await a.focus("#message");
  await a.keyboard.type("look :dis");
  await a.waitForSelector("#emojiSuggest:popover-open");
  assert.equal(
    await a.getAttribute("#message", "aria-activedescendant"),
    "emojiSuggest0",
  );
  await a.keyboard.press("Enter");
  assert.equal(await text(a), "look :disk: ");
  await a.keyboard.type(":rock");
  await a.waitForSelector("#emojiSuggest:popover-open");
  await shot(a, "suggest.png");
  await a.keyboard.press("ArrowDown");
  await a.keyboard.press("ArrowUp");
  await a.keyboard.press("Tab");
  assert.match(await text(a), /^look :disk: \S+ $/u);
  await a.keyboard.type(":di");
  await a.waitForSelector("#emojiSuggest:popover-open");
  await a.keyboard.press("Escape");
  assert(!(await a.isVisible("#emojiSuggest")));
  await a.fill("#message", "");
  await a.keyboard.type("at 10:30 and :joy: http://di :nothinghere");
  assert.equal(await text(a), "at 10:30 and 😂 http://di :nothinghere");
  assert(!(await a.isVisible("#emojiSuggest")));
  await a.press("#message", "Enter");
  await b.waitForFunction(() =>
    $("posts").textContent.includes("10:30 and 😂"),
  );
  assert.equal(await text(a), "");
  console.log("Picker, keyboard, search, recent and suggestions passed");
}

async function reactions(a, b) {
  await a.fill("#message", "react here :disk: :gone:");
  await a.press("#message", "Enter");
  const row = (p) => p.locator("article").filter({ hasText: "react here" });
  await row(b).waitFor();
  assert((await row(b).innerText()).includes(":gone:"));
  assert(!(await row(b).locator("p.jumbo").count()));
  await row(b).hover();
  await row(b).locator('[title="React"]').click();
  assert(!(await b.isVisible(".tabs")), "only emojis can be reactions");
  await b.fill("#emojiSearch", "disk");
  await b.locator(".cell").first().click();
  await row(a).locator(".reaction img.chipArt").waitFor();
  await row(b).locator(".addReaction").click();
  await b.fill("#emojiSearch", "unicorn");
  await b.keyboard.press("Enter");
  await row(a).locator('[data-emoji="🦄"]').waitFor();
  await row(a).locator('[data-emoji=":disk:"]').click();
  await b.waitForFunction(
    () =>
      /disk/.test(document.querySelector(".reaction.mine")?.ariaLabel) &&
      document.querySelector('[data-emoji=":disk:"]').textContent.trim() ===
        "2",
  );
  await row(a).locator('[data-emoji=":disk:"]').hover();
  assert.match(
    await a.innerText("#reactionTip"),
    /You and Nova reacted with :disk:/,
  );
  await shot(a, "reactions.png");
  await a.mouse.move(5, 5);
  await a.waitForFunction(() => !$("reactionTip").matches(":popover-open"));
  // The keyboard stays on the chip after the list is drawn again.
  await row(a).locator('[data-emoji="🦄"]').focus();
  await a.keyboard.press("Enter");
  await a.waitForFunction(
    () =>
      document.activeElement.dataset.emoji === "🦄" &&
      document.activeElement.getAttribute("aria-pressed") === "true",
  );
  // Gaming mode shows a still picture until it is pointed at.
  const img = "article p:not(.jumbo) img.art";
  const moving = () =>
    a.evaluate(
      (s) => document.querySelector(s).src === meta.assets.disk.src,
      img,
    );
  assert(await moving());
  await a.evaluate(() => document.documentElement.classList.add("quiet"));
  await a.waitForFunction(
    (s) => document.querySelector(s).src !== meta.assets.disk.src,
    img,
  );
  const still = await a.evaluate(async (s) => {
    const i = document.querySelector(s);
    await i.decode();
    const c = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true });
    c.drawImage(i, 0, 0);
    return [...c.getImageData(56, 56, 1, 1).data];
  }, img);
  assert(near(still, [230, 30, 30, 255]), "first frame " + still);
  await a.hover(img);
  assert(await moving());
  await a.mouse.move(5, 5);
  await a.waitForFunction(
    (s) => document.querySelector(s).src !== meta.assets.disk.src,
    img,
  );
  await a.evaluate(() => document.documentElement.classList.remove("quiet"));
  await a.waitForFunction(
    (s) => document.querySelector(s).src === meta.assets.disk.src,
    img,
  );
  await a.evaluate(() => api.windowAction("hide"));
  await a.waitForFunction(() => hiddenPages.has(document));
  await apps[0].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].show(),
  );
  await a.waitForFunction(() => !hiddenPages.has(document));
  // An older host only takes the first six.
  assert.deepEqual(
    await b.evaluate(() => {
      const before = features;
      features = [];
      pickReaction(() => {});
      const n = document.querySelectorAll("#content .grid button").length;
      $("modal").close();
      features = before;
      return n;
    }),
    6,
  );
  // What a hostile host could send must not be shown.
  assert.deepEqual(
    await b.evaluate(() => {
      const before = meta.assets,
        huge = Uint8Array.from(
          "GIF89a" + "\xff\x7f\xff\x7f" + "\0".repeat(40),
          (c) => c.charCodeAt(0),
        );
      meta.assets = {
        remote: { kind: "emoji", src: "https://example.org/x.gif" },
        kind: { kind: "constructor", src: before.disk.src },
        huge: {
          kind: "emoji",
          src: "data:image/gif;base64," + huge.toBase64(),
        },
        text: "x",
        none: null,
        cut: { kind: "emoji", src: "data:image/webp;base64,UklGRg==" },
      };
      const names = artNames().filter((n) => !artOf(n).builtin),
        p = emojiText(el("p"), ":remote::huge::__proto__::constructor:<b>"),
        d = el("div");
      drawReactions(
        d,
        "x",
        { "<img src=x>": { a: true }, y: 5, z: null },
        () => {},
      );
      drawReactions(d, "x", "text", () => {});
      meta.assets = before;
      return [names, p.innerHTML, d.querySelectorAll("img[src=x]").length];
    }),
    [[], ":remote::huge::__proto__::constructor:&lt;b&gt;", 0],
  );
  console.log("Reactions, names, still pictures and hostile data passed");
}

async function managing(a, b) {
  await b.click("#library");
  await click(b, "Manage");
  await b.waitForSelector(".artRow");
  assert.equal(await b.locator(".artRow button").count(), 0);
  assert.match(await b.innerText(".artRow"), /Added by Mira/);
  await b.setInputFiles("#newArt", "app/sugar.png");
  await b.fill('[placeholder="Short name"]', "mine");
  await click(b, "Add to server");
  const row = (p, name) =>
    p.locator(".artRow").filter({ hasText: ":" + name + ":" });
  await row(b, "mine").waitFor();
  await row(b, "mine").locator('[title="Rename"]').click();
  await b.fill(".artRow input", "disk");
  await b.keyboard.press("Enter");
  assert(await b.isVisible(".artRow input"), "the name is taken");
  await b.fill(".artRow input", "ours");
  await b.keyboard.press("Enter");
  await row(b, "ours").waitFor();
  await b.click("#close");
  await a.click("#library");
  await click(a, "Manage");
  const used = await a.evaluate(() => artUsed());
  await shot(a, "list.png");
  await row(a, "noise").locator('[title="Delete"]').click();
  assert(await a.evaluate(() => !!meta.assets.noise), "asks first");
  await click(a, "Delete for everyone?");
  await row(a, "noise").waitFor({ state: "detached" });
  await row(a, "ours").locator('[title="Delete"]').click();
  await click(a, "Delete for everyone?");
  await row(a, "ours").waitFor({ state: "detached" });
  assert((await a.evaluate(() => artUsed())) < used - 20000);
  await row(a, "disk").locator('[title="Delete"]').click();
  await click(a, "Delete for everyone?");
  await b.waitForFunction(() =>
    $("posts").textContent.includes("react here :disk: :gone:"),
  );
  await a.click("#close");
  await a.click("#manage");
  await a.click("#adminTab-activity");
  await a.waitForFunction(() =>
    $("content").textContent.includes("deleted :ours: added by Nova."),
  );
  await a.click("#close");
  // Private chats show them too.
  await a.evaluate(() => directChat([...peers.keys()][0]));
  await a.waitForFunction(() => !$("dmSend").disabled);
  await a.fill("#dmText", ":dance:");
  await a.press("#dmText", "Enter");
  await a.waitForSelector("#dmList img.art");
  await a.click("#close");
  console.log("Uploader, rename, delete, freed space and activity log passed");
}

async function invites(a, b) {
  await apps[0].evaluate(async ({ BrowserWindow }, file) => {
    global.game = new BrowserWindow({
      width: 840,
      height: 500,
      x: 1000,
      y: 540,
      autoHideMenuBar: true,
    });
    await game.loadFile(file);
  }, process.cwd() + "/game-fixture.html");
  const start = async () => {
    await a.click("button:has-text('Games & windows')");
    await a.click("[title='Orbit Run']");
    await a.selectOption("#size", "720");
    await a.selectOption("#fps", "15");
    await a.click("#begin");
    await a.waitForFunction(() => display?.active);
  };
  const stop = async () => {
    await a.evaluate(() => stopShare());
    await b.waitForFunction(() => ![...peers.values()][0].sharing);
  };
  // Each part starts without the pauses between invites.
  const reset = async () => {
    for (const p of [a, b])
      await p.evaluate(() => {
        inviteHistory.clear();
        sentInvites.clear();
      });
  };
  const nova = await b.evaluate(() => me);
  // Chosen in the source picker.
  await a.click("#share");
  await a.click(".inviteChooser summary");
  await a.check('.inviteChooser input[type="checkbox"]');
  await shot(a, "chooser.png");
  await start();
  await b.waitForSelector(".inviteCard");
  const card = await b.innerText(".inviteCard");
  // One card in Sugar, never a second one from the notifications.
  assert.equal(await b.locator('.alertCard[data-kind="invite"]').count(), 0);
  assert.match(card, /Mira invites you to watch/);
  assert.match(card, /Orbit Run/);
  await b.waitForFunction(
    () =>
      document.querySelector(".inviteCard .thumb img:not(.noPreview)")
        .naturalWidth,
  );
  await shot(b, "invite.png");
  await a.click("#inviteWatch");
  await a.waitForFunction(
    () => document.querySelector(".inviteRow small").textContent === "Invited",
  );
  assert(await a.isDisabled(".inviteRow button"));
  await shot(a, "invite-list.png");
  await b.locator(".inviteCard").getByText("Watch", { exact: true }).click();
  await b.waitForFunction(() => [...peers.values()][0].watching);
  await b.waitForSelector("#streams video");
  await a.waitForFunction(
    () => document.querySelector(".inviteRow small").textContent === "Watching",
  );
  await a.click("#close");
  assert(!(await b.isVisible("#inviteCards")));
  await stop();
  // The card goes away with the stream. It also works above an open dialog.
  await reset();
  await a.evaluate((id) => openPerson(id), nova);
  await click(a, "Invite to watch");
  assert(await a.isChecked('.inviteChooser input[type="checkbox"]'));
  await b.click("#smile");
  await start();
  await b.waitForSelector("#modal .inviteCard");
  await stop();
  await b.waitForFunction(() => !document.querySelector(".inviteCard"));
  await b.click("#close");
  // Asking. Share opens the picker and nothing is captured on its own.
  await reset();
  await b.evaluate(() => openPerson([...peers.keys()][0]));
  await click(b, "Ask to share their screen");
  await b.click("#close");
  await a.waitForSelector(".inviteCard");
  assert.match(
    await a.innerText(".inviteCard"),
    /Nova asks you to share your screen/,
  );
  await shot(a, "ask.png");
  await a.locator(".inviteCard .primary").click();
  await b.waitForFunction(() =>
    $("toast").textContent.includes("Mira is choosing what to share"),
  );
  assert(
    await a.evaluate(
      () => !display && $("heading").textContent === "Share your screen",
    ),
  );
  assert(await a.isChecked('.inviteChooser input[type="checkbox"]'));
  await start();
  await b.waitForSelector(".inviteCard");
  assert.match(await b.innerText(".inviteCard"), /Mira started sharing/);
  await b.locator(".inviteCard .primary").click();
  await b.waitForFunction(() => [...peers.values()][0].watching);
  await stop();
  // Not now, and an answer to something never asked.
  await reset();
  await b.evaluate(() => askToShare([...peers.keys()][0]));
  await a.waitForSelector(".inviteCard");
  await click(a, "Not now");
  await b.waitForFunction(() =>
    $("toast").textContent.includes("Mira can't share right now"),
  );
  console.log("Invite, watch, ask, share and decline passed");

  // Watch pressed before the stream is announced here.
  await reset();
  await b.evaluate(() => {
    const p = [...peers.values()][0];
    const id = crypto.randomUUID(),
      stream = "later";
    streamInvite(p, { type: "invite", action: "watch", id, stream, game: "" });
    document.querySelector(".inviteCard .primary").click();
    p.watch = function (v) {
      window.watched = [v, this.remoteStream];
    };
    setTimeout(() => {
      p.remoteStream = stream;
      p.sharing = true;
      streamPanel();
    }, 300);
  });
  await b.waitForFunction(() => window.watched?.[1] === "later");
  await b.evaluate(() => {
    const p = [...peers.values()][0];
    delete p.watch;
    p.sharing = false;
    streamPanel();
  });
  // Broken and repeated packets, then mute.
  const hostile = await b.evaluate(() => {
    const p = [...peers.values()][0],
      id = () => crypto.randomUUID(),
      count = () => inviteCards.size;
    inviteHistory.clear();
    for (const m of [
      { action: "watch", id: "x", stream: "s", game: "" },
      { action: "watch", id: id(), stream: "s".repeat(65), game: "" },
      { action: "watch", id: id(), stream: 5, game: "" },
      { action: "watch", id: id(), stream: "s", game: "g".repeat(61) },
      { action: "watch", id: id(), stream: "s", game: {} },
      { action: "record", id: id() },
      { action: "answer", id: id(), value: "yes" },
      { action: ["watch"], id: id() },
    ])
      streamInvite(p, { type: "invite", ...m });
    const broken = count();
    for (let i = 0; i < 50; i++)
      streamInvite(p, { type: "invite", action: "ask", id: id() });
    const flooded = [count(), inviteHistory.get(p.user.id).length];
    document.querySelector(".inviteMute").click();
    inviteHistory.clear();
    streamInvite(p, { type: "invite", action: "ask", id: id() });
    const muted = count();
    openPerson(p.user.id);
    [...$("content").querySelectorAll("button")]
      .find((x) => x.textContent === "Allow invites again")
      .click();
    $("modal").close();
    inviteHistory.clear();
    streamInvite(p, { type: "invite", action: "ask", id: id() });
    const allowed = count();
    inviteCards.values().next().value.until = 0;
    return { broken, flooded, muted, allowed };
  });
  assert.deepEqual(hostile, {
    broken: 0,
    flooded: [1, 1],
    muted: 0,
    allowed: 1,
  });
  await b.waitForFunction(() => !inviteCards.size && !inviteTimer);
  // Waits for the direct connection, and gives up on someone who left.
  await reset();
  await a.click("#share");
  await start();
  await a.evaluate((id) => {
    const p = peers.get(id);
    window.real = p.dc;
    p.dc = { readyState: "connecting" };
    inviteToWatch(id);
  }, nova);
  assert.equal(await a.evaluate((id) => inviteState(id), nova), "Connecting…");
  assert(!(await b.isVisible(".inviteCard")));
  await a.evaluate((id) => (peers.get(id).dc = window.real), nova);
  await b.waitForSelector(".inviteCard");
  await a.evaluate(() => leave());
  await b.waitForFunction(() => !document.querySelector(".inviteCard"));
  console.log("Late streams, broken packets, flood, mute and expiry passed");
}

(async () => {
  const a = await open(1),
    b = await open(2);
  await a.fill("#title", "Emoji room");
  await a.fill("#port", process.env.PORT || "47971");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForSelector("#room");
  for (const p of [a, b])
    await p.waitForFunction(
      () => [...peers.values()][0]?.dc?.readyState === "open",
    );
  for (const part of [pictures, picker, reactions, managing, invites])
    await part(a, b);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close().catch(() => {});
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  });
