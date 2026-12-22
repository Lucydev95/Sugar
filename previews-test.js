const { _electron } = require("playwright"),
  assert = require("node:assert"),
  fs = require("node:fs");
const port = process.env.PORT || "47911";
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
    console.log(i, e.message);
    process.exitCode = 1;
  });
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  return p;
}
const shot = (p, name) =>
  process.env.SHOTS && p.screenshot({ path: process.env.SHOTS + "/" + name });
// Average color of the middle of the received preview, plus its size.
const look = (p) =>
  p.evaluate(async () => {
    const { image, game } = liveStreams()[0];
    const img = await createImageBitmap(await (await fetchImage(image)).blob());
    const c = new OffscreenCanvas(img.width, img.height).getContext("2d");
    c.drawImage(img, 0, 0);
    const d = c.getImageData(
      img.width * 0.35,
      img.height * 0.85,
      img.width * 0.3,
      8,
    ).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i++) if (i % 4 < 3) sum[i % 4] += d[i];
    return {
      game,
      size: [img.width, img.height],
      length: image.length,
      rgb: sum.map((n) => n / (d.length / 4)),
    };
    async function fetchImage(url) {
      const bytes = Uint8Array.from(atob(url.split(",")[1]), (x) =>
        x.charCodeAt(0),
      );
      return new Response(bytes);
    }
  });
(async () => {
  const a = await open(1),
    b = await open(2);
  await a.fill("#title", "Preview room");
  await a.fill("#port", port);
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
  await b.evaluate(() => {
    window.changes = 0;
    window.addEventListener("sugar:streams", () => changes++);
  });
  await a.evaluate(() => {
    if (typeof gameName === "undefined")
      window.gameName = (t) => (t === "Orbit Run" ? "Orbit Run" : "");
    window.sent = [];
    const p = [...peers.values()][0],
      send = p.control;
    p.control = function (m) {
      if (m.type === "preview") sent.push({ ...m, at: performance.now() });
      return send.call(this, m);
    };
  });
  await apps[0].evaluate(async ({ BrowserWindow }, file) => {
    global.game = new BrowserWindow({
      width: 840,
      height: 500,
      x: 1000,
      y: 540,
      autoHideMenuBar: true,
    });
    await game.loadFile(file);
    await game.webContents.insertCSS("body{background:#0a30e0!important}");
  }, process.cwd() + "/game-fixture.html");
  // Shows Mira in the voice room without needing a microphone.
  await a.evaluate(() =>
    api.send({ type: "voice", active: true, zone: $("zone").value }),
  );
  async function share() {
    await a.evaluate(() => $("share").onclick());
    await a.click("button:has-text('Games & windows')");
    await a.click("[title='Orbit Run']");
    await a.selectOption("#size", "720");
    await a.selectOption("#fps", "15");
    assert((await a.innerText("#content")).includes("see a small preview"));
    await a.click("#begin");
    await a.waitForFunction(() => display?.active);
  }
  const arrived = () => b.waitForFunction(() => liveStreams()[0]?.image);
  await share();
  await arrived();
  const first = await look(b);
  console.log("preview", JSON.stringify(first));
  assert.equal(first.game, "Orbit Run");
  assert(first.size[0] <= 320 && first.size[1] <= 180 && first.length < 24100);
  assert(first.rgb[2] > 170 && first.rgb[0] < 70, "blue game visible");
  assert(await b.evaluate(() => changes > 0 && !liveStreams()[0].watching));
  assert(
    await b.evaluate(() => {
      const c = document.querySelector("#live button");
      window.firstCard = c;
      return (
        c.textContent.includes("Mira") &&
        c.textContent.includes("Orbit Run") &&
        c.querySelector(".thumb img:not(.noPreview)").naturalWidth > 0
      );
    }),
  );
  assert.equal(await b.locator("#people .liveBadge").count(), 1);
  assert.equal(await b.locator("#members .liveBadge").count(), 1);
  assert.equal(await a.locator("#members .liveBadge").count(), 1);
  await b.hover("#members .person:has(.liveBadge)");
  assert(await b.isVisible("#streamPeek"));
  await shot(b, "peek.png");
  await b.hover("#feed");
  assert(!(await b.isVisible("#streamPeek")));
  // Panel refreshes keep the card and the keyboard focus.
  assert(
    await b.evaluate(() => {
      firstCard.focus();
      streamPanel();
      updateMedia();
      return document.activeElement === firstCard && firstCard.isConnected;
    }),
  );
  console.log("Preview, card, badges and hover preview passed");

  assert(
    await b.evaluate(async () => {
      const p = [...peers.values()][0],
        good = p.preview;
      const big = new OffscreenCanvas(2000, 50);
      big.getContext("2d").fillRect(0, 0, 9, 9);
      const large = await blobUrl(await big.convertToBlob());
      const base = { stream: p.remoteStream, image: good.image, game: "x" };
      for (const bad of [
        { stream: "other" },
        { stream: undefined },
        { image: undefined },
        { image: "https://example.com/a.png" },
        { image: "data:image/svg+xml;base64,PHN2Zz4=" },
        { image: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" },
        { image: "data:image/webp;base64,AAAA" },
        { image: "data:image/png;base64," + "A".repeat(30000) },
        { image: large },
        { game: "x".repeat(61) },
        { game: 5 },
        { game: undefined },
      ]) {
        await receivePreview(p, { ...base, ...bad });
        if (p.preview !== good) throw Error(JSON.stringify(bad).slice(0, 90));
      }
      p.dc.onmessage({ data: '{"type":"preview"}' });
      p.sharing = false;
      await receivePreview(p, base);
      p.sharing = true;
      // An older message still being checked must not replace a cleared one.
      const late = receivePreview(p, base);
      clearPreview(p);
      await late;
      const cleared = p.preview === null;
      p.preview = good;
      return cleared;
    }),
  );
  console.log("Malformed previews rejected");

  await b.click("#live button");
  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  assert(await b.evaluate(() => liveStreams()[0].watching));
  assert(!(await b.isVisible("#live")));
  await a.waitForFunction(() => [...peers.values()][0].requested);
  const count = await a.evaluate(() => sent.length);
  // Without stream audio there is no volume control.
  assert(await b.evaluate(() => document.querySelector(".tileVolume").hidden));
  await a.evaluate(() => {
    window.tone = new AudioContext().createMediaStreamDestination();
    display.addTrack(tone.stream.getAudioTracks()[0]);
    updateMedia();
  });
  await b.waitForFunction(() => !document.querySelector(".tileVolume").hidden);
  await b.hover("#feed");
  assert.equal(
    await b.evaluate(
      () => getComputedStyle(document.querySelector(".tileVolume")).opacity,
    ),
    "0",
  );
  await b.hover("figure");
  await b.waitForSelector(".tileVolume input");
  await b.fill(".tileVolume input", "50");
  const levels = () =>
    b.evaluate(() => {
      const p = [...peers.values()][0];
      return [p.game.volume, p.audio.volume, p.streamLevel];
    });
  assert.deepEqual(await levels(), [0.4, 0.9, 50]);
  await shot(b, "watching.png");
  await b.click(".tileMute");
  assert.deepEqual(await levels(), [0, 0.9, 0]);
  await b.click(".tileMute");
  assert.deepEqual(await levels(), [0.4, 0.9, 50]);
  await b.evaluate(() => {
    const p = [...peers.values()][0];
    openPerson(p.user.id);
    $("streamLevel").value = 25;
    $("streamLevel").oninput();
    $("modal").close();
  });
  await b.hover("#feed");
  await b.hover("figure");
  assert.equal(await b.inputValue(".tileVolume input"), "25");
  await a.evaluate(() => {
    display.removeTrack(display.getAudioTracks()[0]);
    updateMedia();
  });
  await b.waitForFunction(() => document.querySelector(".tileVolume").hidden);
  console.log("Tile volume, mute and member dialog passed");

  await apps[0].evaluate(() =>
    game.webContents.insertCSS("body{background:#e01010!important}"),
  );
  await b.waitForTimeout(11000);
  assert.equal(
    await a.evaluate(() => sent.length),
    count,
    "no previews while watching",
  );
  assert.equal(await a.evaluate(() => previewTimer), 0);
  await b.click("figure button");
  await b.waitForSelector("#live button");
  await a.waitForFunction((n) => sent.length > n, count);
  await b.waitForFunction(
    (n) => [...peers.values()][0].preview.time > Date.now() - n,
    1500,
  );
  const second = await look(b);
  console.log("refreshed", JSON.stringify(second));
  assert(second.rgb[0] > 170 && second.rgb[2] < 80, "red game visible");
  await a.evaluate(() => (sent.length = 0));
  await a.waitForFunction(() => sent.length === 1, null, { timeout: 12000 });
  console.log("Pause while watching, refresh and repeat passed");

  await a.click("#options");
  await a.click(".tabs button:has-text('Screen sharing')");
  await a.uncheck("#sharePreviews");
  await a.click("#save");
  await b.waitForFunction(() => liveStreams()[0].image === "");
  assert.equal(await b.evaluate(() => liveStreams()[0].game), "Orbit Run");
  assert(await b.isVisible("#live .noPreview"));
  assert.equal(await a.evaluate(() => sent.at(-1).image), "");
  await shot(b, "placeholder.png");
  await a.evaluate(() => {
    prefs.sharePreviews = true;
    previewSoon();
  });
  await arrived();
  await a.click("#share");
  await b.waitForFunction(
    () => !liveStreams().length && ![...peers.values()][0].preview,
  );
  assert(!(await b.isVisible("#live")));
  assert.equal(await b.locator("#room .liveBadge").count(), 0);
  assert.equal(await a.locator("#room .liveBadge").count(), 0);
  assert.equal(await a.evaluate(() => previewTimer), 0);
  console.log("Setting off and stop sharing passed");

  // The smallest window: tiles must fit without horizontal scrolling.
  await apps[1].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setSize(900, 625),
  );
  await b.waitForFunction(() => innerWidth === 900);
  for (const n of [1, 2, 3, 4, 6, 9]) {
    const r = await b.evaluate((n) => {
      const root = $("streams");
      while (root.childElementCount < n) {
        const fig = el("figure"),
          v = el("video");
        fig.append(v, el("figcaption", "Tile " + root.childElementCount));
        const fake = {
          player: v,
          streamLevel: 80,
          levels() {},
          user: { name: "x" },
        };
        button(fig, "", () => {}, "x").className = "tileClose";
        addPip(fig, v);
        tileControls(fig, fake);
        root.append(fig);
      }
      root.hidden = false;
      const t = [...root.children].map((x) => x.getBoundingClientRect());
      return {
        fits:
          root.scrollWidth <= root.clientWidth &&
          (n > 6 || root.scrollHeight <= root.clientHeight),
        columns: new Set(t.map((x) => Math.round(x.left))).size,
        smallest: Math.min(...t.map((x) => x.height)),
      };
    }, n);
    assert(r.fits && r.smallest > 85, n + " " + JSON.stringify(r));
    // The third of three tiles is centered below the other two.
    assert.equal(r.columns, { 1: 1, 2: 2, 3: 2, 4: 2, 6: 3, 9: 3 }[n]);
    if (n === 4 || n === 9) {
      await shot(b, "grid" + n + ".png");
      await b.hover("#streams > :nth-child(2)");
      await b.click("#streams > :nth-child(2) .tileLarge");
      const f = await b.evaluate(() => {
        const root = $("streams"),
          t = [...root.children].map((x) => x.getBoundingClientRect());
        return {
          fits:
            root.scrollWidth <= root.clientWidth &&
            root.scrollHeight <= root.clientHeight,
          large: t[1].width > 2 * t[0].width && t[1].height > 2 * t[0].height,
        };
      });
      assert.deepEqual(f, { fits: true, large: true });
      await shot(b, "large" + n + ".png");
      await b.click("#streams > :nth-child(2) .tileLarge");
    }
  }
  await b.click("#streams > :nth-child(2) .tileLarge");
  await b.evaluate(() => $("streams").children[1].remove());
  await b.waitForFunction(() => !$("streams").classList.contains("focused"));
  console.log("Grid and large tile passed");
  await b.evaluate(() => leave());
  await b.waitForFunction(() => !cards.size && !liveStreams().length);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps) await app.close();
    for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  });
