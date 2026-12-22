"use strict";
function applyLook(d) {
  const root = document.documentElement;
  root.classList.toggle("evil", d.baseColor === "#120e13");
  const color = (key) =>
    /^#[0-9a-f]{6}$/i.test(d[key]) ? d[key] : defaults[key];
  root.style.setProperty("--accent", color("accent"));
  root.style.setProperty("--base", color("baseColor"));
  root.style.setProperty(
    "--solid",
    100 - Math.min(55, Math.max(0, d.glass)) + "%",
  );
  root.classList.toggle("compact", d.density === "compact" || d.gamingMode);
  root.classList.toggle("quiet", !d.motion || d.gamingMode);
  root.classList.toggle("focusGame", d.gamingMode);
  $("gaming").title = d.gamingMode
    ? "Gaming mode on · click to exit or manage camera"
    : "Gaming tools";
}
applyLook(prefs);
function appearanceFields(c, d) {
  c.append(el("h4", "Color palette"));
  const palettes = group(c, "palettes");
  const colors = group(c);
  for (const [key, title] of [
    ["accent", "Accent"],
    ["baseColor", "Panel tint"],
  ]) {
    const l = el("label", title),
      i = el("input");
    i.type = "color";
    i.id = key;
    i.value = d[key];
    l.append(i);
    colors.append(l);
    i.oninput = () => {
      d[key] = i.value;
      applyLook(d);
    };
  }
  for (const [name, accent, base] of [
    ["Lagoon", "#54e8d5", "#0b2038"],
    ["Glacier", "#79caff", "#112944"],
    ["Reef", "#6cf5af", "#062f30"],
    ["Evil", "#ff4056", "#120e13"],
    ["Ember", "#ffbb78", "#302327"],
  ]) {
    const b = button(palettes, name, () => {
      d.accent = $("accent").value = accent;
      d.baseColor = $("baseColor").value = base;
      applyLook(d);
    });
    b.style.setProperty("--chip", accent);
    b.style.setProperty("--swatch", base);
  }
  slider(c, "glass", "Panel transparency", 55, d, () => applyLook(d));
  selectField(
    c,
    "density",
    "Layout",
    [
      ["compact", "Compact"],
      ["spacious", "Spacious"],
    ],
    d,
  );
  toggle(c, "motion", "Animate avatars and transitions", d);
  toggle(
    c,
    "gamingMode",
    "Gaming mode · hide member sidebar and minimize effects",
    d,
  );
  const pad = group(c, "pair switches");
  toggle(pad, "controller", "Navigate with a controller", d);
  toggle(pad, "controllerSwap", "Swap A and B · Nintendo layout", d);
  c.addEventListener("change", () => applyLook(d));
  c.append(
    el(
      "small",
      "Your custom colors and layout are saved on this device. Gaming mode keeps the voice controls and streams visible.",
    ),
  );
}
const talkingUntil = new Map();
let talkingTick = 0;
function clearTalking() {
  talkingUntil.clear();
  document
    .querySelectorAll(".speaking")
    .forEach((n) => n.classList.remove("speaking"));
}
function showTalking() {
  if (
    ++talkingTick % 2 &&
    document.documentElement.classList.contains("saving")
  )
    return;
  if (!me || !mic) return clearTalking();
  const now = performance.now();
  for (const user of users) {
    if (!sameZone(user)) continue;
    let talking = false;
    if (user.id === me)
      talking = mic.getAudioTracks()[0]?.enabled && localLevel > 0.008;
    else {
      const receiver = peers
        .get(user.id)
        ?.pc.getReceivers()
        .find((r) => r.track.kind === "audio");
      talking = receiver
        ?.getSynchronizationSources()
        .some((s) => s.audioLevel > 0.008 && now - s.timestamp < 400);
    }
    if (talking) talkingUntil.set(user.id, now + 320);
  }
  for (const [id, end] of talkingUntil) if (end < now) talkingUntil.delete(id);
  if (tucked) return;
  document
    .querySelectorAll("[data-speaker]")
    .forEach((n) =>
      n.classList.toggle("speaking", talkingUntil.has(n.dataset.speaker)),
    );
}
duringCall(120, showTalking, clearTalking);
