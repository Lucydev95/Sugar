"use strict";
// Follows headsets as they come and go. The first half only decides, so that it
// can be tested without hardware. The second half moves the call.
const notHeadset =
  /hdmi|display ?port|display audio|monitor|web ?cam|camera|\bcam\b|streamcam|facecam|brio|kiyo|virtual|vb-audio|voicemeeter|blackhole|loopback|soundflower|steam streaming|wave link|sonar|nvidia broadcast|krisp|null output|spdif|s\/pdif/i;
const standalone =
  /speakerphone|scarlett|focusrite|goxlr|audio interface|behringer|umc\d|yeti|quadcast|seiren|snowball|\brode\b|podmic|elgato|wave:\d|dock|line in|mixer/i;
const headsetWords =
  /head ?set|head ?phone|ear ?(phone|bud|pod|piece)s?|in-ear|hands[- ]?free|\b(hfp|hsp)\b|airpod|\bbuds\b|kopfh.rer|casque|auricular|cuffi[ae]|fone de|h.retelefon|hodetelefon|h.rlurar|kuulok|s.uchawk|наушник|гарнитур/i;
const headsetModels =
  /arctis|hyperx cloud|\bcloud (ii|iii|alpha|flight|stinger|core|mix)|blackshark|kraken|barracuda|hammerhead|razer nari|g pro x|\bg(335|432|435|533|535|633|635|733|735|933|935)\b|astro a\d\d|\bvoid (elite|rgb|pro|wireless)|\bhs\d\d\b|virtuoso|turtle beach|\bstealth \d|\bw[hf]-\w*\d|linkbuds|inzone|jabra|plantronics|voyager|blackwire|backbeat|quietcomfort|\bqc ?\d\d|bose nc|beats|sennheiser|\bepos\b|\bgsp ?\d{3}|momentum|pulse (3d|elite|explore)|audeze|maxwell|jbl (quantum|tune|live)|rog (delta|theta|cetra|fusion)|soundcore|liberty \d|galaxy buds|nothing ear/i;
const plainLabel = (text) =>
  (text || "").replace(/_/g, " ").replace(/ \([\da-f]{4}:[\da-f]{4}\)$/i, "");
const looksHeadset = (d) => {
  const text = plainLabel(d.label);
  return (
    !notHeadset.test(text) &&
    !standalone.test(text) &&
    (headsetWords.test(text) || headsetModels.test(text))
  );
};
// "Headset Microphone (Arctis 7 Chat)" and "Headphones (Arctis 7 Game)" are
// both "Arctis 7". Jacks on a sound card keep their plain name.
function headsetName(label) {
  let text = plainLabel(label);
  const [, outside, inside] = text.match(/^([^()]+) \((.+)\)$/) || [];
  if (inside)
    text = /realtek|high definition|conexant|cirrus|^usb/i.test(inside)
      ? outside
      : inside;
  const short = text
    .replace(/^\d+- ?/, "")
    .replace(/hands[- ]?free( ag)?( audio)?/gi, "")
    .replace(
      /\b(head ?set|head ?phones?|ear ?phones?|micro ?phone|mic|speakers?|mono|(analog|digital)? ?stereo|analog|digital|chat|game|audio|input|output)\b/gi,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  return short || outside || text.trim() || "headset";
}
const deviceKey = (d) => d.kind + ":" + d.deviceId;
const kinds = { input: "audioinput", output: "audiooutput" };
const labelled = (list) =>
  Object.values(kinds).some((k) => audioInputs(list, k).some((d) => d.label));
function related(a, b) {
  return (
    (a.groupId && a.groupId === b.groupId) ||
    headsetName(a.label).toLowerCase() === headsetName(b.label).toLowerCase()
  );
}
// Finds the microphone and output of a headset that just appeared.
function findHeadset({ before, after, recent = new Set(), dismissed }) {
  if (!labelled(before)) return null;
  const known = new Set(before.map(deviceKey));
  const all = Object.values(kinds).flatMap((k) => audioInputs(after, k));
  const usable = all.filter(
    (d) =>
      d.label &&
      !notHeadset.test(plainLabel(d.label)) &&
      !standalone.test(plainLabel(d.label)),
  );
  const fresh = (d) => !known.has(deviceKey(d));
  const arrived = (d) => fresh(d) || recent.has(deviceKey(d));
  // A new mic and output on one device are a headset, whatever the name. So is
  // a new part of something already recognised.
  const counts = (d) =>
    looksHeadset(d) ||
    usable.some(
      (o) =>
        o !== d &&
        o.groupId &&
        o.groupId === d.groupId &&
        (looksHeadset(o) || (o.kind !== d.kind && arrived(o) && arrived(d))),
    );
  const found = usable.filter((d) => arrived(d) && counts(d));
  const lead =
    found.find((d) => fresh(d) && d.kind === kinds.input) || found.find(fresh);
  if (!lead) return null;
  const parts = found.filter(
    (d) =>
      related(d, lead) &&
      !dismissed?.has(deviceKey(d)) &&
      !dismissed?.has(d.kind + ":" + headsetName(d.label)),
  );
  const input = parts.find((d) => d.kind === kinds.input);
  // Bluetooth stereo goes quiet while its hands-free mic is open. Headsets with
  // separate game and chat outputs carry voice on the chat one.
  const handsFree = /hands[- ]?free/i;
  const rank = (d) =>
    (handsFree.test(d.label) === handsFree.test(input?.label || "") ? 2 : 0) +
    (/\bchat\b/i.test(d.label) ? 1 : 0);
  const output = parts
    .filter((d) => d.kind === kinds.output)
    .sort((a, b) => rank(b) - rank(a))[0];
  if (!input && !output) return null;
  return { name: headsetName((output || input).label), input, output };
}
// detours[kind] = { trail: [own choice, …earlier headsets], headset: name }.
// The trail leads back. No headset name means a stand-in for a missing device.
function planDevices(o) {
  const { before, after, current, detours, enabled } = o;
  const failed = o.failed || new Set();
  const plan = { moves: {}, headset: null, restored: false };
  const headset = enabled ? findHeadset(o) : null;
  for (const kind of ["input", "output"]) {
    const ids = new Set(audioInputs(after, kinds[kind]).map((d) => d.deviceId));
    const here = (id) => id === "" || (ids.has(id) && !failed.has(id));
    const now = current[kind],
      detour = detours[kind],
      own = detour ? detour.trail[0] : now;
    let to = now,
      next = detour,
      found = headset?.[kind];
    if (found && failed.has(found.deviceId)) found = null;
    if (found) {
      const system = after.find(
        (d) => d.kind === kinds[kind] && d.deviceId === "default",
      );
      plan.headset = headset.name;
      // The system default may have moved there by itself.
      if (now === "" && system?.label.endsWith(" - " + found.label)) {
        plan.moves[kind] = { to: "", detour, reopen: true };
        continue;
      }
      to = found.deviceId;
      if (to !== now) {
        const trail = [...(detour?.trail || []), now].filter((id) => id !== to);
        next = own === to ? null : { trail, headset: headset.name };
        // A stand-in is not somewhere to return to.
        if (detour && !detour.headset && next) next.trail = [own];
      }
    } else if (!here(now)) {
      const lost = kind === "input" && o.inCall;
      // Before the device list is readable, nothing is really missing.
      if (
        !(detour || enabled || lost) ||
        (!labelled(after) && !failed.has(now) && !lost)
      )
        continue;
      const trail = detour?.trail || [now];
      let i = trail.length - 1;
      while (i >= 0 && !here(trail[i])) i--;
      to = i < 0 ? "" : trail[i];
      next =
        i < 0
          ? { trail: [own], headset: "" }
          : i
            ? { trail: trail.slice(0, i), headset: o.names?.[to] || "headset" }
            : null;
      plan.restored = true;
    } else if (detour && !detour.headset && here(own)) {
      // The chosen device is back. With switching off, wait for the call to end.
      if (!enabled && o.inCall) continue;
      to = own;
      next = null;
      plan.restored = true;
    } else if (kind === "input" && now === "" && o.inCall) {
      // The default mic may be the one that left.
      if (
        audioInputs(before, kinds.input).some((d) => !ids.has(d.deviceId)) ||
        failed.has("")
      )
        plan.moves.input = { to, detour, reopen: true };
      continue;
    }
    if (to !== now) plan.moves[kind] = { to, detour: next };
  }
  return plan;
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
let deviceTurn = Promise.resolve();
// Settings and headset changes take turns, so they never cross.
function takeTurn(task) {
  const run = deviceTurn.then(task);
  deviceTurn = run.catch((e) => console.warn("Audio devices", e.message));
  return run;
}
let devicesMoved = () => {};
let knownDevices, announced, scanTimer;
const arrivals = new Map(),
  headsetNames = {},
  dismissedDevices = new Set(),
  failedInputs = new Set();
const listenNodes = () =>
  [...peers.values()].flatMap((p) => [p.audio, p.game]).concat(context || []);
// The outgoing mic runs on the output's clock, and a new output can take a second
// to start. Wake it with silence first so friends hear no gap.
async function wakeOutput(id) {
  const ac = new AudioContext({ sampleRate: 48000 }),
    end = performance.now() + 2500;
  try {
    await setOutput(ac, id);
    ac.resume();
    while (ac.currentTime < 0.5 && performance.now() < end) await pause(20);
  } catch (e) {
    ac.close();
    throw e;
  }
  return ac;
}
async function moveOutput(id) {
  const old = prefs.output;
  // Members who join while this runs already use the new output.
  prefs.output = id;
  let awake;
  try {
    if (context?.state === "running") awake = await wakeOutput(id);
    else await setOutput(new Audio(), id);
    await Promise.all(listenNodes().map((n) => setOutput(n, id)));
  } catch (e) {
    prefs.output = old;
    for (const n of listenNodes()) setOutput(n, old).catch(() => {});
    throw e;
  } finally {
    if (awake) setTimeout(() => awake.close(), 1500);
  }
}
// A mic takes a moment to deliver sound after it opens. Keep the old one on air
// until then.
async function firstSound(stream) {
  const meter = context.createAnalyser(),
    source = context.createMediaStreamSource(stream),
    samples = new Float32Array(meter.fftSize),
    end = performance.now() + 1200;
  source.connect(meter);
  do {
    await pause(20);
    meter.getFloatTimeDomainData(samples);
  } while (!samples.some(Boolean) && performance.now() < end);
  source.disconnect();
}
async function moveInput(id) {
  const current = mic;
  if (current) {
    const options = { ...prefs, input: id };
    const next = await openInput(options).catch(async () => {
      // Bluetooth and USB mics can need a moment after they are listed.
      await pause(700);
      return openInput(options);
    });
    if (mic === current && micAlive()) await firstSound(next);
    if (mic !== current) {
      tracksOff(next);
      if (mic) throw Error(tr("Microphone changed"));
      return;
    }
    prefs.input = id;
    connectInput(next);
  } else prefs.input = id;
}
// An output that vanishes can suspend the whole context, and the outgoing mic
// with it. Friends must keep hearing the person, whatever happens to playback.
async function reviveContext() {
  const ac = context;
  const wake = () => Promise.race([ac.resume(), pause(1000)]).catch(() => {});
  if (ac?.state !== "suspended") return;
  await wake();
  if (ac !== context || ac.state === "running") return;
  await setOutput(ac, "").catch(() => {});
  await wake();
}
function setDetour(kind, detour) {
  if (detour) detours[kind] = detour;
  else delete detours[kind];
}
async function scanDevices(lost) {
  while ($("voice").disabled) await pause(100);
  if (lost && mic !== lost) return;
  let list = await devices.enumerateDevices();
  if (lost) {
    // Give the device list time to catch up with the mic that stopped.
    await pause(300);
    list = await devices.enumerateDevices();
    if (mic !== lost) return;
    failedInputs.add(prefs.input);
  }
  list = list.filter((d) => d.kind.startsWith("audio"));
  const before = knownDevices || list;
  knownDevices = list;
  const now = performance.now(),
    old = new Set(before.map(deviceKey)),
    present = new Set(list.map(deviceKey));
  for (const key of arrivals.keys())
    if (!present.has(key) || now - arrivals.get(key) > 15000)
      arrivals.delete(key);
  for (const key of present) if (!old.has(key)) arrivals.set(key, now);
  for (const id of failedInputs)
    if (id && !present.has(kinds.input + ":" + id)) failedInputs.delete(id);
  const plan = planDevices({
    before,
    after: list,
    recent: new Set(arrivals.keys()),
    current: { input: prefs.input, output: prefs.output },
    detours,
    names: headsetNames,
    dismissed: dismissedDevices,
    failed: failedInputs,
    enabled: prefs.autoHeadset,
    inCall: !!mic,
  });
  failedInputs.delete("");
  let moved = false;
  for (const kind of ["input", "output"]) {
    const move = plan.moves[kind];
    if (!move) continue;
    try {
      if (kind === "output") await moveOutput(move.to);
      else if (move.to !== prefs.input || mic) await moveInput(move.to);
      setDetour(kind, move.detour);
      if (plan.headset && move.to) headsetNames[move.to] = plan.headset;
      moved = true;
    } catch (e) {
      console.warn("Switching " + kind, e.message);
    }
  }
  await reviveContext();
  if (mic && (lost ? mic === lost : !micAlive())) await rescueMic(list);
  devicesMoved();
  if (!moved || (lost && !mic)) return;
  if (plan.headset) {
    if (announced?.name === plan.headset && now - announced.time < 15000)
      return;
    announced = { name: plan.headset, time: now };
    notice(tr("Switched to {0}", plan.headset));
  } else if (plan.restored) {
    announced = null;
    const own = !detours.input && !detours.output;
    notice(
      own
        ? tr("Back to your usual audio devices")
        : tr(
            "Your usual audio device is disconnected. Using another one for now.",
          ),
    );
  }
}
const micAlive = () => mic.getAudioTracks()[0]?.readyState === "live";
// Last resort for a call whose mic is gone: any other mic, or hang up.
async function rescueMic(list) {
  const own = detours.input ? detours.input.trail[0] : prefs.input;
  const others = audioInputs(list, kinds.input)
    .filter((d) => !notHeadset.test(plainLabel(d.label)))
    .map((d) => d.deviceId);
  for (const id of new Set(["", own, ...others])) {
    if (failedInputs.has(id)) continue;
    try {
      await moveInput(id);
      if (!mic) return;
      setDetour("input", id === own ? null : { trail: [own], headset: "" });
      notice(tr("Microphone disconnected. Using another one."));
      return;
    } catch {}
  }
  if (!mic) return;
  hangup();
  notice(tr("Microphone disconnected. Check Settings."));
}
let lastLoss = { count: 0, time: -Infinity };
function micEnded(stream) {
  if (mic !== stream) return;
  // A mic that keeps stopping right after it opens is not worth chasing.
  const now = performance.now();
  lastLoss = {
    count: now - lastLoss.time < 5000 ? lastLoss.count + 1 : 1,
    time: now,
  };
  if (lastLoss.count > 4) {
    hangup();
    notice(tr("Microphone disconnected. Check Settings."));
    return;
  }
  takeTurn(() => scanDevices(stream)).catch(() => {
    if (mic !== stream) return;
    hangup();
    notice(tr("Microphone disconnected. Check Settings."));
  });
}
// Settings calls this after saving, with the devices used until then. A device
// the person picks is theirs until they change it, and a headset they moved away
// from does not take over again.
function devicesPicked(left, enabling) {
  const keys = (kind, id) => {
    const d = knownDevices?.find(
      (d) => d.kind === kinds[kind] && d.deviceId === id,
    );
    return d ? [deviceKey(d), d.kind + ":" + headsetName(d.label)] : [];
  };
  for (const [kind, id] of Object.entries(left)) {
    delete detours[kind];
    if (id) for (const key of keys(kind, id)) dismissedDevices.add(key);
    for (const key of keys(kind, prefs[kind])) dismissedDevices.delete(key);
    if (kind === "input") failedInputs.delete(prefs.input);
  }
  // Headsets that arrived while switching was off are not news.
  if (enabling) {
    knownDevices = null;
    scanSoon();
  }
}
const scanSoon = () => {
  clearTimeout(scanTimer);
  scanTimer = setTimeout(
    () => takeTurn(() => scanDevices()).catch(() => {}),
    400,
  );
};
devices.addEventListener("devicechange", scanSoon);
let wasInCall = false;
setInterval(() => {
  // Some PulseAudio devices come and go without devicechange.
  const linux = navigator.userAgent.includes("Linux");
  if ((mic && linux) || (wasInCall && !mic)) scanSoon();
  wasInCall = !!mic;
}, 2500);
scanSoon();
