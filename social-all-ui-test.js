"use strict";
// The social features together: where voice messages, polls, events, search,
// status, emojis and stream invitations meet.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const apps = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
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
  p.setDefaultTimeout(20000);
  p.main = app;
  p.on("pageerror", (e) => {
    console.log(i, e.stack);
    process.exitCode = 1;
  });
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  // Counts desktop notifications instead of showing them.
  await app.evaluate(({ Notification, Tray }) => {
    globalThis.sent = [];
    // Windows shows them at the tray icon instead.
    Tray.prototype.displayBalloon = (o) => globalThis.sent.push(o.title);
    Notification.isSupported = () => true;
    Notification.prototype.show = function () {
      globalThis.sent.push(this.title);
    };
  });
  return p;
}
const windowDo = (p, what) =>
  p.main.evaluate(({ BrowserWindow }, what) => {
    // The chat window may be open too.
    const [w] = BrowserWindow.getAllWindows().sort((x, y) => x.id - y.id);
    if (what === "hide") return w.hide();
    w.show();
    w.focus();
  }, what);
const say = async (p, text) => {
  await p.fill("#message", text);
  await p.press("#message", "Enter");
};
const replyTo = async (p, selector, text) => {
  const post = p.locator("#posts article").filter({ has: p.locator(selector) });
  await post.last().hover();
  await post.last().locator('[title="Reply"]').click();
  await say(p, text);
};
// Members on whom the last alert showed twice would see two cards.
const cards = (p) =>
  p.evaluate(() => [
    document.querySelectorAll(".alertCard").length,
    document.querySelectorAll(".inviteCard").length,
    document.querySelectorAll("#eventAlert").length,
  ]);
const clear = (p) =>
  p.evaluate(() => {
    dropBursts();
    recentAlerts = [];
    alertCards.replaceChildren();
    closeEventAlert();
    for (const id of [...inviteCards.keys()]) closeCard(id);
  });
const invite = (p) =>
  p.evaluate(() => {
    inviteHistory.clear();
    streamInvite([...peers.values()][0], {
      type: "invite",
      action: "ask",
      id: crypto.randomUUID(),
    });
  });
const startNow = (p, voice = "Lounge") =>
  p.evaluate(
    (voice) =>
      startEvent({
        id: crypto.randomUUID(),
        from: me,
        name: "Mira",
        title: "Raid",
        voice,
      }),
    voice,
  );

async function posting(a, b) {
  const data = fs.readFileSync("app/sugar.png").toString("base64");
  await a.evaluate(async (data) => {
    const file = new File(
      [Uint8Array.from(atob(data), (c) => c.charCodeAt(0))],
      "sugar.png",
    );
    const { side, limit } = artKinds.emoji,
      source = await readFrames(file, side, () => false),
      { src } = await encodeArt(source, limit, () => false);
    api.send({ type: "asset", key: "sugar", kind: "emoji", value: src });
  }, data);
  await b.waitForFunction(() => meta.assets.sugar);
  for (const p of [a, b])
    await p.evaluate(() => Object.assign(prefs, { denoise: false, gate: 0 }));
  await say(a, "hello @Nova :sugar:");
  await b.waitForSelector("article.mentioned .mention.toMe");
  assert.equal(await b.locator("article.mentioned img.art").count(), 1);
  await b.click("#record");
  await b.waitForSelector("#noteStop");
  await wait(3500);
  await b.click("#noteStop");
  await b.click("#noteSend");
  await a.waitForSelector("#posts .voicePost");
  await a.click("#more");
  await a.keyboard.press("Enter");
  await a.fill("#pollQuestion", "Tonight? :sugar:");
  await a.fill('[aria-label="Answer 1"]', "Yes :sugar:");
  await a.fill('[aria-label="Answer 2"]', "No");
  await a.click("#pollCreate");
  for (const p of [a, b]) await p.waitForSelector("#posts .pollOption:enabled");
  assert.equal(await b.locator("#posts .poll img.lineArt").count(), 2);
  // Replies to all kinds of posts
  await replyTo(b, ".poll", "@Mira yes");
  await a.waitForFunction(() =>
    /Poll: Tonight/.test(document.querySelector(".quote")?.textContent),
  );
  assert.equal(await a.locator(".quote img.lineArt").count(), 2);
  await replyTo(a, ".voicePost", ":sugar:");
  await b.waitForFunction(() =>
    /Voice message/.test(
      [...document.querySelectorAll(".quote")].at(-1)?.textContent,
    ),
  );
  assert.equal(
    await b.locator("#posts article").last().locator("p.jumbo").count(),
    1,
  );
  console.log("Replies, mentions and emojis across all kinds of posts passed");
}

async function redraws(a, b) {
  // Someone else's reaction redraws every post. Focus and playback stay.
  const react = (value) =>
    b.evaluate((value) => {
      const { from, id } = posts[0];
      api.send({ type: "react", from, id, value });
    }, value);
  const drawn = () =>
    a.evaluate(
      () => (window.oldPost = document.querySelector("#posts article")),
    );
  const redrawn = () => a.waitForFunction(() => !oldPost.isConnected);
  await a.click("#posts .voicePlay");
  await a.waitForFunction(() => notePlayer.current()?.state === "playing");
  await a.focus("#posts .voiceWave");
  await drawn();
  await react("🔥");
  await redrawn();
  assert.equal(
    await a.evaluate(() => document.activeElement.className),
    "voiceWave",
  );
  assert(await a.evaluate(() => notePlayer.current()?.state === "playing"));
  await a.locator("#posts .pollOption").nth(1).focus();
  await drawn();
  await react(":sugar:");
  await redrawn();
  assert.match(
    await a.evaluate(() => document.activeElement.getAttribute("aria-label")),
    /^No, /,
  );
  await a.keyboard.press("Space");
  await b.waitForFunction(
    () => Object.values(Object.fromEntries(pollStates))[0]?.counts[1] === 1,
  );
  console.log("Focus and playback through redraws passed");
}

async function copies(a, b) {
  for (const p of [".poll", ".voicePost"]) {
    const post = a.locator("#posts article").filter({ has: a.locator(p) });
    await post.first().hover();
    await post.first().locator('[title="Pin"]').click();
    await a.waitForSelector(`#posts article:has(${p}) time:has-text("pinned")`);
  }
  await b.click("#pins");
  await b.waitForSelector("#content .poll");
  assert.equal(await b.locator("#content .voicePost").count(), 1);
  await b.locator("#content .pollOption").first().click();
  await a.waitForFunction(() =>
    document
      .querySelector("#posts .pollFoot small")
      .textContent.startsWith("2 voters"),
  );
  await b.click("#close");
  await b.keyboard.press("ControlOrMeta+k");
  await b.fill("#inboxQuery", "tonight");
  await b.waitForSelector(".inboxResult img.lineArt");
  // The history view, with content that is more than text
  await b.evaluate(() => {
    const { from, id } = posts[0];
    pastPosts.open({ from, id });
  });
  await b.waitForSelector("#contextPosts .poll");
  assert.equal(await b.locator("#contextPosts .voicePost").count(), 1);
  assert.equal(await b.locator("#contextPosts .addReaction").count(), 0);
  const wide = await b.evaluate(() =>
    [...document.querySelectorAll("#contextPosts .reaction")].map(
      (r) => r.offsetWidth,
    ),
  );
  assert(wide.length === 2 && wide.every((w) => w < 90), wide.join());
  await b.click("#close");
  // A note that is being typed survives a change of the list.
  await b.evaluate(() => {
    toggleBookmark(posts[0]);
    toggleBookmark(posts.at(-1));
  });
  await b.click("#bookmarks");
  await b.locator("#bookmarkList input").last().focus();
  await b.keyboard.type("my no");
  await b.evaluate(() => drawBookmarks());
  await b.keyboard.type("te");
  assert.equal(
    await b.locator("#bookmarkList input").last().inputValue(),
    "my note",
  );
  await b.click("#close");
  console.log("Pins, search, history view and bookmarks passed");
}

async function composer(b) {
  await b.focus("#message");
  await b.keyboard.type("hi @mi");
  await b.waitForSelector("#mentionList:not([hidden])");
  await b.keyboard.press("Enter");
  await b.keyboard.type(":sug");
  await b.waitForSelector("#emojiSuggest:popover-open");
  assert(await b.isHidden("#mentionList"));
  await b.keyboard.press("Tab");
  assert.equal(await b.inputValue("#message"), "hi @Mira :sugar: ");
  await b.keyboard.type("@mi");
  await b.waitForSelector("#mentionList:not([hidden])");
  await b.keyboard.press("Escape");
  assert(await b.isHidden("#mentionList"));
  assert.equal(await b.evaluate(() => document.activeElement.id), "message");
  await b.fill("#message", "");
  // Recording goes on beside a party. Escape first closes the suggestions.
  await b.click("#startParty");
  await b.fill("#partyTitle", "Raid");
  await b.uncheck("#partyVoice");
  await b.click("#partyCreate");
  await b.waitForSelector(".partyOpen");
  await b.locator("#channels button").first().click();
  await b.click("#record");
  await b.waitForSelector("#noteStop");
  await b.locator(".partyRow").first().click();
  assert(await b.isVisible("#voiceNote"), "a live microphone is never hidden");
  await b.focus("#partyText");
  await b.keyboard.type(":sug");
  await b.waitForSelector("#emojiSuggest:popover-open");
  await b.keyboard.press("Escape");
  assert(await b.evaluate(() => !!noteRecorder.state()));
  await b.keyboard.press("Escape");
  assert(await b.isHidden("#voiceNote"));
  await b.locator("#channels button").first().click();
  console.log("Both kinds of suggestions and recording in a party passed");
}

async function alerts(a, b) {
  await windowDo(b, "show");
  await b.waitForFunction(() => windowFocused);
  await clear(b);
  await b.main.evaluate(() => void (globalThis.sent = []));
  await invite(b);
  assert.deepEqual(await cards(b), [0, 1, 0]);
  await startNow(b);
  assert.deepEqual(await cards(b), [0, 1, 1]);
  await b.evaluate(() =>
    alertUser({ kind: "event", title: "New event", body: "Tomorrow" }),
  );
  assert.deepEqual(await cards(b), [1, 1, 1]);
  // Nothing covers anything else.
  const boxes = await b.evaluate(() =>
    [...document.querySelectorAll(".alertCard, .inviteCard, #eventAlert")].map(
      (n) => {
        const r = n.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom];
      },
    ),
  );
  for (const [i, x] of boxes.entries())
    for (const y of boxes.slice(i + 1))
      assert(
        x[2] <= y[0] || y[2] <= x[0] || x[3] <= y[1] || y[3] <= x[1],
        JSON.stringify(boxes),
      );
  // The start of an event can be answered while a dialog is open.
  await b.click("#events");
  await b.click("#modal #eventAlert button:has-text('Dismiss')");
  await b.click("#close");
  assert.deepEqual(await b.main.evaluate(() => globalThis.sent), []);
  await clear(b);
  // In the background: one desktop alert each, and the card waits inside.
  await windowDo(b, "hide");
  await b.waitForFunction(() => !windowFocused);
  await invite(b);
  await startNow(b);
  await wait(500);
  assert.deepEqual(await b.main.evaluate(() => globalThis.sent), [
    "Mira asks you to share your screen",
    "Raid is starting",
  ]);
  assert.deepEqual(await cards(b), [0, 1, 1]);
  await windowDo(b, "show");
  await b.waitForFunction(() => windowFocused);
  await clear(b);
  // Do Not Disturb keeps everything inside.
  await b.evaluate(() => presenceSet("dnd"));
  await windowDo(b, "hide");
  await b.waitForFunction(() => !windowFocused);
  await b.main.evaluate(() => void (globalThis.sent = []));
  await startNow(b);
  await invite(b);
  await wait(400);
  assert.deepEqual(await b.main.evaluate(() => globalThis.sent), []);
  assert.deepEqual(await cards(b), [0, 1, 1]);
  await windowDo(b, "show");
  await b.waitForFunction(() => windowFocused);
  await clear(b);
  console.log("One alert for each event and invitation passed");
}

async function openChat(b) {
  const [chat] = await Promise.all([
    b.main.waitForEvent("window"),
    b.click("#popChat"),
  ]);
  chat.setDefaultTimeout(20000);
  await chat.waitForSelector("article .poll");
  return chat;
}
const mainStays = async (b) =>
  assert(await b.evaluate(() => !$("modal").open && !$("message").value));
async function chatWindow(a, b) {
  await b.locator("#channels button").first().click();
  const chat = await openChat(b),
    row = (s) => chat.locator("article").filter({ has: chat.locator(s) });
  await chat.waitForSelector("article .voicePost");
  // Emoji: into this window's message, from the picker and while typing
  await chat.click('[aria-label="Emoji"]');
  await chat.fill("#emojiSearch", "sugar");
  await chat.locator(".cell").first().click();
  assert.equal(await chat.inputValue("#message"), ":sugar:");
  assert.equal(await chat.evaluate(() => document.activeElement.id), "message");
  await mainStays(b);
  await chat.fill("#message", "");
  await chat.focus("#message");
  await chat.keyboard.type("hey @mi");
  await chat.waitForSelector("#mentionList:not([hidden])");
  await chat.keyboard.press("Enter");
  await chat.keyboard.type(":sug");
  await chat.waitForSelector("#emojiSuggest:popover-open");
  await chat.keyboard.press("Enter");
  assert.equal(await chat.inputValue("#message"), "hey @Mira :sugar: ");
  await chat.keyboard.press("Enter");
  await a.waitForSelector("article.mentioned:has-text('hey') img.art");
  await chat.waitForSelector("article:has-text('hey') img.art");
  // A name that is typed in full needs no choice.
  await chat.keyboard.type("bye @mira");
  await chat.waitForSelector("#mentionList:not([hidden])");
  await chat.keyboard.press("Enter");
  await a.waitForSelector("article.mentioned:has-text('bye')");
  // Reactions, with names and focus
  const said = row(':text("hey")').first();
  await said.hover();
  await said.locator('[title="React"]').click();
  await chat.fill("#emojiSearch", "sugar");
  await chat.keyboard.press("Enter");
  const chip = said.locator('[data-emoji=":sugar:"]');
  await chip.waitFor();
  await mainStays(b);
  await chip.hover();
  await chat.waitForSelector("#reactionTip:popover-open");
  assert.match(
    await chat.innerText("#reactionTip"),
    /You reacted with :sugar:/,
  );
  await chat.mouse.move(2, 2);
  await chat.waitForSelector("#reactionTip:popover-open", {
    state: "detached",
  });
  await chip.focus();
  await chat.keyboard.press("Enter");
  await chip.waitFor({ state: "detached" });
  await said.hover();
  await said.locator('[title="React"]').click();
  await chat.locator(".cell", { hasText: "🔥" }).first().click();
  const fire = said.locator('[data-emoji="🔥"]');
  await a.locator('article:has-text("hey") [data-emoji="🔥"]').click();
  await chat.waitForSelector('[data-emoji="🔥"]:has-text("2")');
  await fire.focus();
  await chat.keyboard.press("Space");
  await chat.waitForSelector('[data-emoji="🔥"]:has-text("1")');
  assert.equal(
    await chat.evaluate(() => document.activeElement.dataset.emoji),
    "🔥",
  );
  assert.equal(
    await b.evaluate(() => !!document.activeElement.dataset.emoji),
    false,
  );
  // Polls count in both windows. The list of voters opens here.
  await chat.locator(".pollOption").nth(1).click();
  for (const p of [chat, b])
    await p.waitForSelector('.pollOption[aria-pressed="true"]:has-text("No")');
  await chat.click(".poll button:has-text('Show votes')");
  await chat.waitForSelector("#modal[open] #content p:has-text('Nova')");
  await mainStays(b);
  await chat.click("#close");
  // Voice messages: one player, shown in both, and it survives redraws.
  await chat.locator(".voicePlay").first().click();
  for (const p of [chat, b])
    await p.waitForSelector('.voicePlay[data-icon="pause"]');
  await chat.focus(".voiceWave");
  await chat.evaluate(
    () => (window.oldPost = document.querySelector("article")),
  );
  await a.locator('article:has-text("hey") [data-emoji="🔥"]').click();
  await chat.waitForFunction(() => !oldPost.isConnected);
  assert.equal(
    await chat.evaluate(() => document.activeElement.className),
    "voiceWave",
  );
  await b.locator(".voicePlay").first().click();
  await chat.waitForSelector('.voicePlay[data-icon="play"]');
  // Bookmarks agree in both windows.
  await said.hover();
  await said.locator('[title="Bookmark"]').click();
  await b.waitForSelector('article:has-text("hey") .bookmarkTool.on');
  await said.locator('[title="Remove bookmark"]').click();
  await b.waitForSelector('article:has-text("hey") .bookmarkTool:not(.on)', {
    state: "attached",
  });
  console.log("Everything on a message works in the chat window passed");
  return chat;
}

// Every message makes at most one sound and one alert, wherever it is read.
async function oneEach(a, b, chat) {
  await b.evaluate(() => {
    presenceSet("online");
    window.played = [];
    window.shown = [];
    const play = playNotify,
      card = alertCard;
    window.playNotify = (kind) => (played.push(kind), play(kind));
    window.alertCard = (item) => (shown.push(item.kind), card(item));
  });
  const mira = await a.evaluate(() => me),
    post = (channel, text) => () =>
      a.evaluate(([c, t]) => sendPost(c, t), [channel, text]);
  const whisper = () =>
    a.evaluate(async () => {
      const [p] = [...peers.values()];
      if (!(await privateChat.send(p, "psst"))) throw Error("not sent");
    });
  const is = async (what, act, sounds, cards, desktop = []) => {
    await clear(b);
    await b.main.evaluate(() => void (globalThis.sent = []));
    await b.evaluate(() => {
      played.length = shown.length = 0;
      latestSound = null;
      for (const o of [lastHeard, lastPlayed]) for (const k in o) delete o[k];
    });
    await act();
    await wait(900);
    const got = await b.evaluate(() => [played, shown]),
      sent = await b.main.evaluate(() => globalThis.sent);
    assert.deepEqual([...got, sent], [sounds, cards, desktop], what);
  };
  await windowDo(b, "show");
  await b.waitForFunction(() => windowFocused);
  await chat.selectOption("#popChannel", "gaming");
  await is("main window", post("general", "@Nova"), [], []);
  await is("chat window", post("gaming", "@Nova"), [], []);
  await is("elsewhere", post("off-topic", "hi"), ["message"], []);
  await is("mention", post("off-topic", "@Nova"), ["mention"], ["mention"]);
  await is("private", whisper, ["dm"], ["dm"]);
  assert(await b.isHidden("#toast"), "no third message about it");
  // The rules are in the settings too, and also silence sounds.
  await b.evaluate(() => settings());
  await b.click("#alertsTab");
  await b.selectOption("#serverLevel", "mentions");
  await b.click("#close");
  await is("only mentions", post("off-topic", "hi"), [], []);
  await b.evaluate(() => {
    alertSettings().level = "all";
    saveAlertSettings();
  });
  await is("all", post("off-topic", "hi"), ["message"], ["message"]);
  await b.evaluate(() => {
    alertSettings().channels["off-topic"] = { level: "", mute: -1 };
    saveAlertSettings();
  });
  await is("muted", post("off-topic", "@Nova"), [], []);
  await b.evaluate(() => {
    alertSettings().channels["off-topic"].mute = 0;
    saveAlertSettings();
    presenceSet("dnd");
  });
  await is("do not disturb", post("off-topic", "@Nova"), [], []);
  await is("private, do not disturb", whisper, [], []);
  await b.evaluate(() => presenceSet("online"));
  // Reading in the chat window while the main one is in the tray
  await windowDo(b, "hide");
  await b.waitForFunction(() => !windowFocused);
  await is("chat window alone", post("gaming", "@Nova"), [], []);
  await is(
    "in the tray",
    post("general", "@Nova"),
    ["mention"],
    [],
    ["Mira in #general"],
  );
  await is(
    "private in the tray",
    whisper,
    ["dm"],
    [],
    ["Private message from Mira"],
  );
  // Pictures keep moving in the window that can be seen.
  await b.waitForFunction(() => hiddenPages.has(document));
  assert(await b.evaluate(() => hiddenPages.size === 1));
  await windowDo(b, "show");
  await b.waitForFunction(() => windowFocused);
  await b.evaluate((id) => (delete book[id].unread, saveBook()), mira);
  await clear(b);
  console.log("One sound and one alert for each message passed");
}

async function invisible(a, b) {
  await b.evaluate(() => {
    presenceSet("online");
    choosePresence("invisible");
  });
  await b.click("#content button:has-text('Go invisible')");
  await a.waitForFunction(() => users.length === 1);
  await b.click("#close");
  // Joining from the reminder asks first.
  await startNow(b);
  await b.click("#eventAlert .primary");
  await b.waitForSelector("#content button:has-text('Stay invisible')");
  await b.click("#content button:has-text('Stay invisible')");
  assert.equal(await b.evaluate(() => !!mic), false);
  assert.equal(await a.evaluate(() => users.length), 1);
  // A profile offers nothing that cannot work, and keeps the chosen member.
  const mira = await a.evaluate(() => me);
  await b.evaluate((id) => openPerson(id), mira);
  assert(await b.isDisabled("#content button:has-text('Ask to share')"));
  await b.click("#content button:has-text('Invite to watch')");
  await b.click("#content button:has-text('Appear online')");
  await b.waitForFunction(() =>
    /Invite to watch · Mira/.test(
      document.querySelector(".inviteChooser summary")?.textContent,
    ),
  );
  await b.click("#close");
  await a.waitForFunction(() => users.length === 2);
  console.log("Reminders and invitations while invisible passed");
}

async function leaving(b, chat) {
  await startNow(b);
  // The chat window goes too, with whatever is open in it.
  await chat.selectOption("#popChannel", "general");
  const chip = chat.locator(".reaction[data-emoji]").first();
  await chip.scrollIntoViewIfNeeded();
  await wait(200);
  await chip.hover();
  await chat.waitForSelector("#reactionTip:popover-open");
  await chat.focus("#message");
  await chat.keyboard.type(":sug");
  await chat.waitForSelector("#emojiSuggest:popover-open");
  const closed = chat.waitForEvent("close");
  await b.click("#record");
  await b.waitForSelector("#noteStop");
  await b.evaluate(() => leave());
  await b.waitForSelector("#home");
  await closed;
  assert(
    await b.evaluate(
      () =>
        pages.size === 1 &&
        !emojiTyping &&
        [reactionTip, emojiMenu].every((n) => n.ownerDocument === document),
    ),
  );
  assert.deepEqual(await cards(b), [0, 0, 0]);
  assert(
    await b.evaluate(
      () =>
        !noteRecorder.state() &&
        !notePlayer.current() &&
        !cardRoot.matches(":popover-open") &&
        !planned &&
        !gameTick &&
        !activityMinute,
    ),
  );
  console.log("Leaving cleans up every feature passed");
}

(async () => {
  const a = await open(1),
    b = await open(2);
  await a.fill("#port", "47897");
  await a.fill("#title", "Night Shift");
  await a.click("#start");
  await a.waitForSelector("#room");
  const link = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  await b.click("#join");
  await b.fill("#url", link);
  await b.click("#start");
  await b.waitForSelector("#room");
  for (const p of [a, b])
    await p.waitForFunction(
      () => [...peers.values()][0]?.dc?.readyState === "open",
    );
  await posting(a, b);
  await redraws(a, b);
  await copies(a, b);
  await composer(b);
  await alerts(a, b);
  const chat = await chatWindow(a, b);
  await oneEach(a, b, chat);
  await invisible(a, b);
  await leaving(b, chat);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });
