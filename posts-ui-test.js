"use strict";
// Voice messages, polls and events in two real clients.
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
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => {
    console.log(i, e.stack);
    process.exitCode = 1;
  });
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  return p;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function shot(p, name) {
  if (process.env.SHOTS) {
    await wait(400);
    await p.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
  }
}
(async () => {
  const a = await open(1),
    b = await open(2);
  await a.fill("#port", "47889");
  await a.fill("#title", "Night Shift");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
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

  /* Voice messages */
  // The fake microphone beeps, which noise removal would take out.
  for (const p of [a, b])
    await p.evaluate(() => Object.assign(prefs, { denoise: false, gate: 0 }));
  await a.click('[data-room="Lounge"]');
  await b.click('[data-room="Lounge"]');
  for (const p of [a, b]) await p.waitForFunction(() => !!mic);
  await b.click("#mic");
  await b.evaluate(() => (window.callMic = mic));
  await b.click("#record");
  await b.waitForSelector("#noteStop");
  // The level moves, and the call keeps its microphone and mute button.
  await b.waitForFunction(() =>
    [...document.querySelectorAll(".noteLive i")].some(
      (i) => parseFloat(i.style.height) > 20,
    ),
  );
  await b.keyboard.press("Escape");
  await b.waitForSelector("#voiceNote", { state: "hidden" });
  assert(await b.isVisible("#message"));
  assert(
    await b.evaluate(
      () =>
        mic === callMic &&
        muted &&
        mic.getAudioTracks()[0].readyState === "live",
    ),
  );
  await b.click("#record");
  await b.waitForSelector("#noteStop");
  await wait(4200);
  await shot(b, "recording");
  await b.click("#noteStop");
  await b.waitForSelector("#noteSend");
  // Preview, with the send button focused for quick sending
  assert.equal(await b.evaluate(() => document.activeElement.id), "noteSend");
  assert.match(await b.innerText("#voiceNote .noteStatus"), /Ready/);
  await b.click("#voiceNote .voicePlay");
  await b.waitForFunction(
    () =>
      notePlayer.current()?.state === "playing" &&
      notePlayer.audio.currentTime > 0.5,
  );
  await shot(b, "preview");
  await b.click("#noteSend");
  await b.waitForSelector("#voiceNote", { state: "hidden" });
  await a.waitForSelector("#posts .voicePost");
  const note = await a.evaluate(() => posts.at(-1));
  // A busy computer records longer than the test waited.
  const { seconds, bytes } = note.voice;
  assert(seconds > 3.5 && bytes > 3000 && bytes < seconds * 6000, bytes);
  assert.equal(
    note.text,
    "Voice message (0:" + String(Math.round(seconds)).padStart(2, "0") + ")",
  );
  assert(note.voice.peaks.some((n) => n > 50));
  assert(
    await b.evaluate(
      () =>
        mic === callMic &&
        muted &&
        !document.querySelector('#posts [title="Edit"]'),
    ),
  );
  assert(
    await a.evaluate(() => users.every((u) => u.voice)),
    "Both should still be in the call",
  );
  console.log("Recording beside a call, cancel, preview and sending passed");

  await a.click("#posts .voicePlay");
  await a.waitForFunction(
    () =>
      notePlayer.current()?.state === "playing" &&
      notePlayer.audio.currentTime > 0.6,
  );
  assert.equal(await a.getAttribute("#posts .voicePlay", "title"), "Pause");
  // A redraw of the channel must not interrupt it.
  await a.evaluate(() => render(true));
  assert.equal(await a.getAttribute("#posts .voicePlay", "title"), "Pause");
  await a.click("#posts .voicePlay");
  const stopped = await a.evaluate(() => notePlayer.audio.currentTime);
  assert(await a.evaluate(() => notePlayer.audio.paused));
  await a.focus("#posts .voiceWave");
  await a.keyboard.press("Home");
  assert.equal(await a.getAttribute("#posts .voiceWave", "aria-valuenow"), "0");
  assert(stopped > 0.5);
  // Seeking by mouse lands in the right place.
  const box = await a.locator("#posts .voiceWave").boundingBox();
  await a.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await a.waitForFunction(
    () =>
      Math.abs(
        notePlayer.audio.currentTime - notePlayer.current().seconds / 2,
      ) < 0.3,
  );
  for (const speed of ["1.5×", "2×"]) {
    await a.click("#posts .voiceRate");
    assert.equal(await a.innerText("#posts .voiceRate"), speed);
  }
  await a.focus("#posts .voiceWave");
  await a.keyboard.press("Space");
  await a.waitForFunction(
    () => notePlayer.audio.playbackRate === 2 && !notePlayer.audio.paused,
  );
  await a.waitForFunction(() => !notePlayer.current());
  assert.equal(await a.getAttribute("#posts .voicePlay", "title"), "Play");
  assert.equal(await a.getAttribute("#posts .voiceWave", "aria-valuenow"), "0");
  console.log("Playback, redraw, seeking, speed and ending passed");

  // Only one plays at a time, and a reply keeps its target.
  await a.hover("#posts article");
  await a.click('#posts [title="Reply"]');
  await a.click("#record");
  await a.waitForSelector("#noteStop");
  await wait(1500);
  await a.keyboard.press("Enter");
  await a.waitForSelector("#noteSend");
  await a.keyboard.press("Enter");
  await b.waitForFunction(
    () => document.querySelectorAll("#posts .voicePost").length === 2,
  );
  await b.waitForSelector("#posts .quote");
  assert(await a.isHidden("#replying"));
  await b.locator("#posts .voicePlay").nth(0).click();
  await b.waitForFunction(() => notePlayer.current()?.state === "playing");
  await b.locator("#posts .voicePlay").nth(1).click();
  await b.waitForFunction(
    () => notePlayer.current()?.id === posts.at(-1).voice.id,
  );
  assert.equal(
    await b.locator("#posts .voicePlay").nth(0).getAttribute("title"),
    "Play",
  );
  // A direct copy from a peer is only ever text.
  await b.evaluate((note) => {
    const id = crypto.randomUUID();
    [...peers.values()][0].dc.send(
      JSON.stringify({
        type: "chat",
        channel: "general",
        id,
        text: "forged",
        voice: note.voice,
        poll: { question: "?", options: ["a", "b"] },
      }),
    );
    [...peers.values()][0].dc.send(
      JSON.stringify({
        ...note,
        type: "chat",
        id: crypto.randomUUID(),
        text: "forged too",
      }),
    );
  }, note);
  await a.waitForFunction(() => posts.at(-1).text === "forged too");
  assert.equal(await a.locator("#posts .voicePost, #posts .poll").count(), 2);
  assert(await a.evaluate(() => !posts.at(-2).voice && !posts.at(-1).voice));
  // Nonsense from a host draws as text.
  assert(
    await a.evaluate(() =>
      [
        { voice: { id: "x", seconds: 1, peaks: [1] } },
        { voice: { id: crypto.randomUUID(), seconds: -1, peaks: [1] } },
        { voice: { id: crypto.randomUUID(), seconds: 1, peaks: ["<b>"] } },
        { poll: { question: "q", options: ["a"] } },
        { poll: { question: {}, options: ["a", "b"] } },
      ].every(
        (x) => !postExtras(el("p"), { type: "post", from: "x", id: "y", ...x }),
      ),
    ),
  );
  console.log("Replies, single playback and forged content passed");

  // Someone who was away hears it later. Deleting stops it at once.
  await b.click("#exit");
  await b.waitForSelector("#home");
  await join();
  await b.locator("#posts .voicePlay").first().click();
  await b.waitForFunction(
    () =>
      notePlayer.current()?.state === "playing" &&
      notePlayer.audio.currentTime > 0.3,
  );
  await a.locator("#posts article").first().hover();
  await a.locator('[aria-label="Delete message"]').first().click();
  await a.click("#content .danger");
  await b.waitForFunction(() => !notePlayer.current());
  await b.evaluate(
    (id) => api.send({ type: "note", op: "get", id, part: 0 }),
    note.voice.id,
  );
  await b.waitForFunction((id) => noteAudio.gone.has(id), note.voice.id);
  console.log("Listening later and deletion passed");

  /* Polls */
  await b.click("#more");
  assert.equal(
    await b.evaluate(() => document.activeElement.textContent),
    "Create a poll",
  );
  await shot(b, "menu");
  await b.keyboard.press("Enter");
  await b.fill("#pollQuestion", "What do we play <b>tonight</b>?");
  await b.click("#pollCreate");
  assert.match(await b.innerText(".problem"), /two answers/);
  await b.fill('[aria-label="Answer 1"]', "Deep Rock Galactic");
  await b.press('[aria-label="Answer 1"]', "Enter");
  await b.keyboard.type("Helldivers 2");
  await b.keyboard.press("Enter");
  await b.keyboard.type("Something new");
  await shot(b, "poll-form");
  await b.click("#pollCreate");
  for (const p of [a, b]) await p.waitForSelector("#posts .pollOption:enabled");
  assert.equal(await a.locator("#posts .poll b b").count(), 0);
  await a.locator("#posts .pollOption").nth(1).click();
  await b.waitForFunction(() =>
    document
      .querySelectorAll("#posts .pollShare")[1]
      .textContent.startsWith("1 "),
  );
  await b.locator("#posts .pollOption").nth(0).click();
  await a.waitForFunction(() =>
    document
      .querySelector(".pollFoot small")
      .textContent.startsWith("2 voters"),
  );
  await a.click('.pollFoot button:has-text("Show votes")');
  const votes = await a.innerText("#content");
  assert(votes.includes("Mira") && votes.includes("Nova"));
  await a.click("#close");
  await shot(a, "poll");
  // Click again to withdraw
  await a.locator("#posts .pollOption").nth(1).click();
  await b.waitForFunction(() =>
    document
      .querySelector(".pollFoot small")
      .textContent.startsWith("1 voter "),
  );

  await a.click("#more");
  await a.keyboard.press("Enter");
  await a.fill("#pollQuestion", "Which evenings work?");
  await a.fill('[aria-label="Answer 1"]', "Friday");
  await a.fill('[aria-label="Answer 2"]', "Sunday");
  await a.check("#many");
  await a.check("#anonymous");
  await a.selectOption("#pollEnds", "86400");
  await a.click("#pollCreate");
  // Until the new poll arrives, the last one is the poll before it.
  const last = b.locator("#posts .poll", { hasText: "Which evenings work?" });
  await last.locator(".pollOption:enabled").nth(0).click();
  await last.locator('.pollOption[aria-pressed="true"]').waitFor();
  await last.locator(".pollOption").nth(1).click();
  await a.waitForFunction(() => {
    const s = pollStates.get(keyOf(posts.at(-1)));
    return (
      s?.counts.join() === "1,1" && s.voters === 1 && !s.who && !s.mine.length
    );
  });
  await a.locator("#posts .poll").last().getByText("Close poll").click();
  await a.click('#content button:has-text("Close poll")');
  await b.waitForFunction(() =>
    [...document.querySelectorAll(".poll")]
      .at(-1)
      .textContent.includes("Closed"),
  );
  assert(await last.locator(".pollOption").first().isDisabled());
  console.log(
    "Polls, withdrawal, several answers, anonymity and closing passed",
  );

  /* Events */
  await b.click("#more");
  await b.keyboard.press("ArrowDown");
  await b.keyboard.press("Enter");
  await b.fill("#eventTitle", "Raid <i>night</i>");
  await b.fill("#eventText", "Bring snacks.\nNew players welcome.");
  await b.selectOption("#eventMinutes", "120");
  await b.selectOption("#eventRepeat", "weekly");
  await b.selectOption("#eventVoice", "Lounge");
  await b.evaluate(() => ($("eventStart").value = "2020-01-01T10:00"));
  await b.click("#eventSave");
  assert.match(await b.innerText(".problem"), /future/);
  const startsAt = await b.evaluate(() => {
    const d = new Date(Date.now() + 3 * 86400000);
    d.setHours(20, 0, 0, 0);
    $("eventStart").value = fieldTime(d);
    return d.getTime();
  });
  await shot(b, "event-form");
  await a.evaluate(() => {
    window.alerts = [];
    const show = alertUser;
    window.alertUser = (o) => (alerts.push(o), show(o));
  });
  await b.click("#eventSave");
  await b.waitForSelector(".eventCard");
  // Shown as a card or a desktop notification, depending on the window's focus.
  await a.waitForFunction(() =>
    alerts.some((x) => x.kind === "event" && /^New event: Raid/.test(x.title)),
  );
  assert.match(await a.innerText("#eventsNext"), /20:00|8:00/);
  await a.click("#events");
  assert.equal(await a.locator(".eventTitle i").count(), 0);
  assert.equal(await a.evaluate(() => planned[0].start), startsAt);
  await a.click('.eventCard [data-do="maybe"]');
  await b.waitForFunction(() =>
    document.querySelector(".eventBody").textContent.includes("Maybe: Mira"),
  );
  // Focus stays on the answer while the list redraws.
  await a.waitForFunction(() => document.activeElement.dataset.do === "maybe");
  await a.click('[data-do="edit"]');
  await a.fill("#eventTitle", "Raid night");
  await a.click("#eventSave");
  await b.waitForFunction(
    () => document.querySelector(".eventTitle").textContent === "Raid night",
  );
  await a.waitForSelector(".eventCard");
  await a.click("#close");
  await b.click("#close");

  // Reminder at the start with a way into the voice channel
  await a.click("#voice");
  const soon = await b.evaluate(() => {
    const id = crypto.randomUUID();
    api.send({
      type: "schedule",
      op: "create",
      id,
      title: "Quick match",
      text: "",
      start: hostNow() + 6000,
      minutes: 30,
      repeat: "none",
      voice: "Lounge",
      shifts: clockShifts(),
      zone: "UTC",
    });
    return id;
  });
  await a.waitForFunction((id) => planned.some((e) => e.id === id), soon);
  await a.evaluate((id) => {
    window.alerts = [];
    window.alertUser = (o) => (alerts.push(o), true);
    api.send({ type: "schedule", op: "answer", id, value: "going" });
  }, soon);
  await a.waitForSelector("#eventAlert");
  await shot(a, "event-start");
  assert.deepEqual(
    await a.evaluate(() => alerts.map((x) => x.kind + ": " + x.title)),
    ["event: Quick match starts in 1 minute", "event: Quick match is starting"],
  );
  // It has a card of its own, so the alert must not add a second one.
  assert.equal(await a.evaluate(() => alerts.at(-1).card), true);
  assert.equal(
    await a.locator("#inviteCards:popover-open #eventAlert").count(),
    1,
  );
  await a.click("#eventAlert .primary");
  await a.waitForFunction(() => !!mic && $("zone").value === "Lounge");
  assert.equal(await a.locator("#eventAlert").count(), 0);
  // Not twice, also after everything is drawn again
  await a.evaluate(() => scheduleReminders());
  assert.equal(await a.evaluate(() => alerts.length), 2);
  await a.click("#events");
  await shot(a, "events");
  await a.locator('[data-do="cancel"]').first().click();
  await a.click("#content .danger");
  await b.waitForFunction(() => planned.length === 1);
  await a.click("#close");

  // Clock changes of the creator's zone, ten years ahead at most
  const shifts = await a.evaluate(() => clockShifts());
  assert(shifts.length >= 1 && shifts.length <= 64);
  // Nothing is offered on an older host or to readers.
  await a.evaluate(
    (id) => api.send({ type: "role", key: id, value: "Reader" }),
    await b.evaluate(() => me),
  );
  await b.waitForFunction(() => $("record").disabled && $("more").disabled);
  await b.waitForFunction(() => document.querySelector(".pollOption").disabled);
  await b.click("#events");
  assert.equal(await b.locator("#eventNew").count(), 0);
  await b.click('.eventCard [data-do="maybe"]');
  await a.waitForFunction(() =>
    planned[0].answers.some((x) => x.id !== me && x.answer === "maybe"),
  );
  await b.click("#close");
  await b.evaluate(() => {
    features = [];
    resetPosts();
  });
  for (const id of ["#record", "#more", "#events"])
    assert(await b.isHidden(id));
  console.log(
    "Events, answers, reminders, joining voice, readers and older hosts passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });
