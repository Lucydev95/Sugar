"use strict";
// Two desktop clients through dropped connections, forced channel changes and dialogs.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  net = require("node:net"),
  path = require("node:path");
const apps = [],
  held = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(name) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || path.resolve("linux/electron"),
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + path.resolve("tmp" + process.pid + apps.length),
    ],
    timeout: 40000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(25000);
  p.on("pageerror", (e) => {
    console.log(name, e.message);
    process.exitCode = 1;
  });
  await p.waitForFunction(() => document.readyState === "complete");
  await p.fill("#nickname", name);
  return p;
}
const linked = (p) =>
  p.waitForFunction(() => [...peers.values()][0]?.secure === true);
const send = (p, m) => p.evaluate((m) => api.send(m), m);
(async () => {
  const a = await open("Mira"),
    b = await open("Nova");
  await a.fill("#port", "47961");
  await a.fill("#title", "Recovery");
  await a.click("#start");
  await a.waitForSelector("#room");
  // The proxy can end only the guest's side, as a lost network does.
  let line;
  const proxy = net.createServer((s) => {
    const up = net.connect(47961, "127.0.0.1");
    held.push(up);
    line = s;
    s.on("data", (d) => up.write(d));
    up.on("data", (d) => s.destroyed || s.write(d));
    for (const x of [s, up]) x.on("error", () => {});
    up.on("close", () => s.destroy());
  });
  await new Promise((ok) => proxy.listen(47962, "127.0.0.1", ok));
  const link = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+:\d+/, "//127.0.0.1:47962"),
  );

  const wrong = link.replace("47962", "47963");
  await b.click("#join");
  await b.fill("#url", wrong);
  await b.click("#start");
  await b.waitForFunction(() => /Disconnected/.test($("toast").textContent));
  assert.equal(await b.inputValue("#url"), wrong);
  console.log("A failed join keeps the invite passed");

  await b.fill("#url", link);
  await b.click("#start");
  await b.waitForSelector("#room");
  for (const p of [a, b]) await linked(p);
  const [idA, idB] = [await a.evaluate(() => me), await b.evaluate(() => me)];
  await a.evaluate(() => (window.before = [...peers.values()][0]));
  line.destroy();
  await b.waitForFunction(() => !me);
  await b.waitForFunction(() => !!me);
  await a.waitForFunction(() => {
    const p = [...peers.values()][0];
    return p && p !== before && p.secure;
  });
  await linked(b);
  for (const [from, to, id] of [
    [a, b, idB],
    [b, a, idA],
  ]) {
    assert(
      await from.evaluate((id) => privateChat.send(peers.get(id), "back"), id),
    );
    await to.waitForFunction(() =>
      Object.values(book).some((c) =>
        c.messages.some((m) => m.text === "back"),
      ),
    );
  }
  console.log("Direct connections after an unnoticed drop passed");

  // The latest item in the top layer is in front, so notices open after dialogs.
  await a.evaluate(() => {
    window.order = [];
    for (const [name, type, method] of [
      ["dialog", HTMLDialogElement, "showModal"],
      ["notice", HTMLElement, "showPopover"],
    ]) {
      const run = type.prototype[method];
      type.prototype[method] = function () {
        order.push(name);
        return run.call(this);
      };
    }
  });
  await a.evaluate((id) => {
    notice("Above");
    directChat(id);
  }, idB);
  assert(
    await a.evaluate(
      () => order.at(-1) === "notice" && $("toast").matches(":popover-open"),
    ),
  );
  if (process.env.SHOT)
    await a.screenshot({ path: process.env.SHOT + "1.png" });
  // A code that is being typed survives roster updates.
  await a.evaluate((id) => {
    peers.get(id).changed = true;
    syncConversation();
  }, idB);
  await a.fill("#verifyChange input", "abcd");
  await send(b, { type: "voice", active: false });
  await a.evaluate(() => socialRoster());
  assert.equal(await a.inputValue("#verifyChange input"), "abcd");
  await a.evaluate((id) => {
    peers.get(id).changed = false;
    $("modal").close();
  }, idB);
  console.log("Notices and verification codes in dialogs passed");

  // Switching parties keeps the mic muted.
  for (const [p, title] of [
    [a, "One"],
    [b, "Two"],
  ]) {
    await p.click("#startParty");
    await p.fill("#partyTitle", title);
    await p.click("#partyCreate");
    await p.waitForFunction(() => !!mic);
  }
  await a.click("#mic");
  await a.locator(".partyRow", { hasText: "Two" }).click();
  await a.click("#partySwitch");
  await a.waitForFunction(() => $("zone").value === "Party: Two" && !!mic);
  assert(
    await a.evaluate(() => muted && !mic.getAudioTracks()[0].enabled),
    "The mic came back unmuted",
  );
  // The global talk key works with a dialog open and after losing focus.
  await a.click("#mic");
  await a.evaluate(() => {
    Object.assign(prefs, { mode: "Hold", globalTalk: "F8" });
    applyVoice();
    $("friends").click();
  });
  const talking = () => a.evaluate(() => mic.getAudioTracks()[0].enabled);
  const key = (down) =>
    apps[0].evaluate(
      ({ BrowserWindow }, down) =>
        BrowserWindow.getAllWindows().at(-1).webContents.send("talkKey", down),
      down,
    );
  await key(true);
  await a.waitForFunction(() => mic.getAudioTracks()[0].enabled);
  await a.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert(await talking());
  await key(false);
  await a.waitForFunction(() => !mic.getAudioTracks()[0].enabled);
  await a.evaluate(() => $("modal").close());
  console.log("Muted party switch and global talk key passed");

  // A channel that disappears must not take over from the party in front of it.
  await send(a, { type: "channel", key: "text", value: "temp" });
  await b.waitForFunction(() => channels.includes("temp"));
  await b.evaluate(() => select("temp"));
  await b.locator(".partyRow", { hasText: "Two" }).click();
  await b.fill("#partyText", "half a line");
  await send(a, { type: "deleteChannel", kind: "text", key: "temp" });
  await b.waitForFunction(() => channel === "general");
  assert.deepEqual(
    await b.evaluate(() => [
      $("partyView").hidden,
      document.activeElement.id,
      $("partyText").value,
      $("message").value,
    ]),
    [false, "partyText", "half a line", ""],
  );
  console.log("Party in front of a deleted channel passed");

  // The inbox keeps its length and focus.
  for (let i = 0; i < 45; i++)
    await send(b, {
      type: "chat",
      channel: "gaming",
      id: await b.evaluate(() => crypto.randomUUID()),
      text: "line " + i,
    });
  await a.waitForFunction(() => posts.length >= 45);
  await a.click("#inbox");
  await a.click("#inboxMore");
  await a.locator(".inboxResult").nth(42).focus();
  const kept = await a.evaluate(() => document.activeElement.dataset.post);
  await send(b, {
    type: "chat",
    channel: "general",
    id: await b.evaluate(() => crypto.randomUUID()),
    text: "one more",
  });
  await a.waitForFunction(() => $("inboxResults").children.length === 46);
  assert.equal(
    await a.evaluate(() => document.activeElement.dataset.post),
    kept,
  );
  await a.click("#close");
  await send(a, { type: "channel", key: "text", value: "constructor" });
  await a.waitForFunction(() => channels.includes("constructor"));
  await a.evaluate(() => select("constructor"));
  assert.match(await a.textContent("#sub"), /custom channel/);
  console.log("Inbox and channel names passed");

  // Friends can be removed while they are offline, and find out later.
  await b.evaluate((id) => {
    openPerson(id);
  }, idA);
  await b.click('#content button:has-text("Add friend")');
  await a.waitForFunction((id) => book[id]?.state === "incoming", idB);
  await b.evaluate(() => {
    $("modal").close();
    leave();
  });
  for (const x of held) x.destroy();
  await a.waitForFunction(() => peers.size === 0);
  await a.evaluate((id) => openPerson(id), idB);
  await a.click('#content button:has-text("Decline")');
  assert.equal(await a.evaluate((id) => book[id].state, idB), null);
  await a.click("#close");
  await b.click("#join");
  await b.fill("#url", link);
  await b.click("#start");
  await b.waitForFunction((id) => !!me && book?.[id]?.state === null, idA);
  assert.equal(await a.evaluate((id) => book[id].removed, idB), undefined);
  console.log("Removing an offline friend passed");
  await wait(200);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const x of held) x.destroy();
    for (const x of apps.reverse()) await x.close().catch(() => {});
    process.exit();
  });
