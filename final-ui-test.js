"use strict";
// What the last review before 1.0 found, with two real clients.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  root = fs.mkdtempSync(path.resolve("final-")),
  apps = new Set();
async function open(name, ...extra) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || path.resolve("linux/electron"),
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + path.join(root, name),
      ...extra,
    ],
    timeout: 40000,
  });
  apps.add(app);
  await app.firstWindow();
  // Playwright cannot follow a page through a crash, so ask the main process.
  const js = (code) =>
    app.evaluate(
      ({ BrowserWindow }, code) =>
        BrowserWindow.getAllWindows()
          .find((w) => w.webContents.getURL().endsWith("index.html"))
          .webContents.executeJavaScript(code),
      code,
    );
  async function until(code, ms = 15000) {
    const end = Date.now() + ms;
    let last;
    while (Date.now() < end) {
      last = await Promise.race([
        js(code).catch((e) => e.message),
        wait(3000).then(() => "no answer"),
      ]);
      if (last === true) return;
      await wait(100);
    }
    const toast = await js("$('toast').textContent").catch(() => "");
    throw Error([name, code, last, toast].join(" | "));
  }
  await until("!$('start').disabled");
  return {
    app,
    js,
    until,
    async crash() {
      await js("window.old = true");
      process.kill(
        await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()
            .find((w) => w.webContents.getURL().endsWith("index.html"))
            .webContents.getOSProcessId(),
        ),
        "SIGKILL",
      );
      await until("typeof api === 'object' && !window.old");
    },
    async close() {
      apps.delete(app);
      const gone = new Promise((r) => app.on("close", r));
      await app
        .evaluate(({ app }) => void setTimeout(() => app.quit()))
        .catch(() => {});
      await gone;
    },
  };
}
const inRoom = "!!me && !$('room').hidden && users.length > 0";

(async () => {
  // Messages that are shown once wait until the window is opened.
  const quiet = path.join(root, "quiet");
  fs.mkdirSync(quiet);
  fs.writeFileSync(
    path.join(quiet, "update-state.json"),
    JSON.stringify({
      notice: { kind: "restored", bad: "1.0.1", now: "1.0.0" },
    }),
  );
  fs.writeFileSync(
    path.join(quiet, "graphics.json"),
    JSON.stringify({ off: true, told: false }),
  );
  const c = await open("quiet", "--hidden");
  await wait(2500);
  assert.equal(await c.js("$('toast').textContent"), "");
  await c.js(
    "window.said = []; new MutationObserver(() => said.push($('toast').textContent)).observe($('toast'), { childList: true }); true",
  );
  await c.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].show(),
  );
  await c.until("said.length === 2");
  const said = await c.js("said");
  assert(said.some((t) => t.includes("1.0.1")));
  assert(said.some((t) => t.includes("Graphics")));
  await c.close();
  console.log("Messages after a hidden start passed");

  const a = await open("a"),
    b = await open("b");
  await a.js(
    "$('nickname').value = 'Mira'; $('title').value = 'Camp'; $('port').value = 47976; $('start').click(); true",
  );
  await a.until(inRoom);
  const link = await a.js("host.invite.replace(/\\/\\/[^:]+/, '//127.0.0.1')");
  await b.js(
    "relay = { server: { urls: 'turn:127.0.0.1:3478', username: 'u', credential: 'p' }, only: true }; api.keepRelay(relay)",
  );
  await b.js(
    `mode(true); $('nickname').value = 'İpek'; $('url').value = ${JSON.stringify(link)}; $('start').click(); true`,
  );
  await b.until(inRoom);
  await a.until("users.length === 2");

  // Every crash leads back to the room, with the relay and all unsent text.
  for (let i = 0; i < 6; i++) {
    await b.js(`$('message').value = 'main ${i}'; $('popChat').click(); true`);
    let chat;
    for (let n = 0; n < 50 && !chat; n++) {
      await wait(100);
      chat = b.app.windows().find((w) => w.url() === "about:blank");
    }
    await chat.fill("#message", "side " + i);
    await wait(500);
    // The session is limited to a few crashes in two minutes.
    await b.app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({ response: 0 });
    });
    await b.crash();
    await b.until(inRoom);
    await b.until(`$('message').value === 'main ${i}\\nside ${i}'`);
    assert.equal(await b.js("iceConfig().iceTransportPolicy"), "relay");
    await b.js("$('message').value = ''; true");
  }
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(root, "b", "session.json"))).room
      .relay,
    true,
  );
  assert(
    !fs
      .readFileSync(path.join(root, "b", "session.json"), "utf8")
      .includes("3478"),
  );
  console.log("Six window crashes passed");

  // Names in every alphabet can be mentioned.
  await b.js("select('gaming'); alertSettings().level = 'all'; true");
  await a.js("sendPost('general', '@İpek look', null); true");
  await b.until("posts.some((m) => m.text.includes('look') && mentionsMe(m))");
  // Alerts of a burst are not shown after the messages were read.
  await b.js(
    "windowFocused = true; select('general'); dropBursts(); select('gaming'); true",
  );
  for (const t of ["one", "two", "three"])
    await a.js(`sendPost('general', '${t}', null); true`);
  await b.until("[...bursts.values()].some((x) => x.count === 2)");
  await b.js("alertCards.replaceChildren(); select('general'); true");
  await wait(7000);
  assert.equal(await b.js("alertCards.children.length"), 0);

  // A switch in the same dialog does not disconnect the mute buttons.
  await b.js(
    "$('notifications').click(); saveAlertSettings(); $('muteHour').click(); true",
  );
  assert.equal(await b.js("channelMuted('general')"), true);
  await b.js("$('unmute').click(); $('modal').close(); true");

  // The time beside Do Not Disturb is the one that counts.
  await b.js(
    "$('me').click(); $('dndTime').value = '60'; $('dndTime').onchange(); true",
  );
  assert(await b.js("presenceUntil > 0"));
  await b.js(
    `for (const s of ["online", "dnd"]) document.querySelector('[data-presence="' + s + '"]').click(); true`,
  );
  await b.until("presenceMode === 'dnd'");
  assert.equal(await b.js("$('dndTime').value + presenceUntil"), "00");
  await b.js(
    `document.querySelector('[data-presence="online"]').click(); $('modal').close(); true`,
  );

  // Two quick votes count both.
  await a.js(
    "api.send({ type: 'poll', op: 'create', id: crypto.randomUUID(), channel: 'general', question: 'Q', options: ['A', 'B', 'C'], many: true, seconds: 0 }); true",
  );
  await b.until("!!document.querySelector('.pollOption:not([disabled])')");
  await b.js(
    "for (const o of [...document.querySelectorAll('.pollOption')].slice(0, 2)) o.click(); true",
  );
  await b.until(
    "[...document.querySelectorAll('.pollOption')].map((o) => o.getAttribute('aria-pressed')).join() === 'true,true,false'",
  );

  // A poll that is being written follows its channel to a new name.
  await b.js(
    "select('gaming'); createPoll(); $('pollQuestion').value = 'Where?'; true",
  );
  await a.js(
    "api.send({ type: 'renameChannel', kind: 'text', key: 'gaming', value: 'games' }); true",
  );
  await b.until("$('heading').textContent === 'New poll in #games'");
  await b.js(
    "[...document.querySelectorAll('.postForm input:not([type=checkbox])')].slice(1, 3).forEach((x, i) => (x.value = 'x' + i)); $('pollCreate').click(); true",
  );
  await b.until("posts.some((m) => m.poll?.question === 'Where?')");

  // Half an emoji at the end of a long word.
  await b.js("openInbox({ inboxQuery: 'a'.repeat(99) + '😂x' }); true");
  await wait(1500);
  assert(await b.js("!!me && !$('room').hidden"));
  await b.js("$('modal').close(); true");

  // An edited message keeps its new text after the host forgot about the edit.
  await b.js("select('general'); sendPost('general', 'before', null); true");
  await b.until("posts.some((m) => m.text === 'before')");
  await b.js(
    "{ const m = posts.find((m) => m.text === 'before'); api.send({ type: 'edit', id: m.id, from: m.from, value: 'after' }); } true",
  );
  await b.until("$('posts').textContent.includes('after')");
  await b.js("applyMeta({ ...meta, changes: {} }); render(); true");
  assert.equal(
    await b.js(
      "[$('posts').textContent.includes('after'), $('posts').textContent.includes('before')].join()",
    ),
    "true,false",
  );

  // Text that only looks like a picture.
  assert.equal(
    await b.js("safeImg('data:image/png;base64,' + btoa('x'.repeat(60)))"),
    false,
  );
  await b.close();
  await a.close();
  console.log("Alerts, polls, status, search and edits passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps)
      await Promise.race([app.close().catch(() => {}), wait(5000)]);
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 10 });
    process.exit();
  });
