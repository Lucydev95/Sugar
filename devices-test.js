"use strict";
const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const settings = fs
  .readFileSync("app/settings.js", "utf8")
  .replaceAll("\r\n", "\n");
const listed = settings.match(/const audioInputs = [\s\S]*?\n  \);\n/)[0];
const box = vm.createContext({
  tr: require("./app/lang"),
  devices: { addEventListener() {} },
  setTimeout: () => 0,
  clearTimeout() {},
  setInterval() {},
  console,
  Date,
});
vm.runInContext(
  listed +
    fs.readFileSync("app/voice-devices.js", "utf8") +
    ";this.api = { looksHeadset, headsetName, findHeadset, planDevices };",
  box,
);
const { looksHeadset, headsetName, findHeadset, planDevices } = box.api;
const plain = (x) => JSON.parse(JSON.stringify(x));

for (const label of [
  "Arctis 7 Headset",
  "Headphones (Arctis 7 Game)",
  "Headset Microphone (HyperX Cloud II Wireless) (0951:1718)",
  "WH-1000XM4",
  "AirPods Pro - Find My",
  "Galaxy Buds2 Pro (4A1C) Hands-Free",
  "Logitech G733 Gaming Headset Mono",
  "Razer BlackShark V2 Pro",
  "Kopfhörer (Realtek(R) Audio)",
  "Jabra Evolve2 65",
])
  assert(looksHeadset({ label }), label);
for (const label of [
  "",
  "Default",
  "Speakers",
  "USB_Mic",
  "HDMI Digital Stereo",
  "LG ULTRAGEAR (NVIDIA High Definition Audio)",
  "Monitor of Arctis 7 Headset",
  "HD Pro Webcam C920",
  "CABLE Output (VB-Audio Virtual Cable)",
  "Headphones (Steam Streaming Speakers)",
  "SteelSeries Sonar - Chat (SteelSeries Sonar Virtual Audio Device)",
  "HyperX QuadCast S",
  "Microphone (Blue Yeti)",
  "Jabra Speakerphone",
  "Speakers (Realtek(R) Audio)",
])
  assert(!looksHeadset({ label }), label);
for (const [label, name] of [
  ["Arctis 7 Headset", "Arctis 7"],
  ["Arctis_7_Headset_Microphone", "Arctis 7"],
  ["Headset Earphone (Arctis 7 Chat) (1038:12ad)", "Arctis 7"],
  ["Headphones (2- Arctis 7 Game)", "Arctis 7"],
  ["Headset (AirPods Pro Hands-Free AG Audio)", "AirPods Pro"],
  ["Headphones (Realtek(R) Audio)", "Headphones"],
  ["Headset", "Headset"],
])
  assert.equal(headsetName(label), name);

const dev = (kind, deviceId, label, groupId = deviceId) => ({
  kind: "audio" + kind,
  deviceId,
  label,
  groupId,
});
const base = [
  dev("input", "default", "Default - USB Mic"),
  dev("input", "usb", "USB Mic"),
  dev("input", "cam", "HD Webcam", "cam"),
  dev("output", "default", "Default - Speakers"),
  dev("output", "spk", "Speakers"),
];
const hin = dev("input", "hin", "Headset Microphone (Arctis 7 Chat)", "h"),
  hgame = dev("output", "hgame", "Headphones (Arctis 7 Game)", "h"),
  hchat = dev("output", "hchat", "Headset Earphone (Arctis 7 Chat)", "h");
const bin = dev("input", "bin", "WH-1000XM4 Hands-Free"),
  bout = dev("output", "bout", "WH-1000XM4 Hands-Free"),
  bstereo = dev("output", "bstereo", "WH-1000XM4 Stereo");
// Runs plans one after another, the way the app applies them.
function rig(current = { input: "usb", output: "spk" }, options = {}) {
  let known = options.known || base;
  const s = {
    current: { ...current },
    detours: {},
    names: {},
    enabled: true,
    inCall: true,
    ...options,
  };
  s.see = (after, extra = {}) => {
    const plan = planDevices({ before: known, after, ...s, ...extra });
    known = after;
    for (const [kind, move] of Object.entries(plan.moves)) {
      s.current[kind] = move.to;
      if (move.detour) s.detours[kind] = move.detour;
      else delete s.detours[kind];
      if (plan.headset) s.names[move.to] = plan.headset;
    }
    s.reopened = !!plan.moves.input?.reopen;
    return plan;
  };
  s.at = (input, output) => assert.deepEqual(s.current, { input, output });
  return s;
}
const own = (s) => assert.deepEqual(plain(s.detours), {});

{
  const s = rig();
  assert.equal(s.see(base).headset, null);
  const plan = s.see([...base, hgame, hchat, hin]);
  assert.equal(plan.headset, "Arctis 7");
  s.at("hin", "hchat");
  assert.deepEqual(plain(s.detours.input.trail), ["usb"]);
  assert.deepEqual(plain(s.see([...base, hgame, hchat, hin]).moves), {});
  assert(s.see(base).restored);
  s.at("usb", "spk");
  own(s);
}
{
  // Already there at startup, a webcam, HDMI and an unreadable list.
  const s = rig(undefined, { known: [...base, hin, hgame] });
  s.see([...base, hin, hgame]);
  s.at("usb", "spk");
  const extra = [
    dev("input", "cam2", "Logitech StreamCam", "x"),
    dev("output", "tv", "LG TV (HDMI)", "x"),
  ];
  s.see([...base, ...extra]);
  s.at("usb", "spk");
  const blank = base.map((d) => ({ ...d, label: "", deviceId: "" }));
  assert.equal(findHeadset({ before: blank, after: [...base, hin] }), null);
  assert.equal(findHeadset({ before: [], after: [...base, hin] }), null);
}
{
  // Mic after output, recognised by its device rather than its name.
  const s = rig();
  s.see([...base, hchat]);
  s.at("usb", "hchat");
  s.see([...base, hchat, dev("input", "late", "USB Audio Mono", "h")]);
  s.at("late", "hchat");
  s.see(base);
  s.at("usb", "spk");
}
{
  // An unnamed USB device counts once both halves have arrived.
  const out = dev("output", "o", "USB PnP Sound Device", "g"),
    mic = dev("input", "i", "USB PnP Sound Device", "g");
  const s = rig();
  s.see([...base, out]);
  s.at("usb", "spk");
  s.see([...base, out, mic], { recent: new Set(["audiooutput:o"]) });
  s.at("i", "o");
  const old = rig(undefined, { known: [...base, out] });
  old.see([...base, out, mic]);
  old.at("usb", "spk");
}
{
  // Bluetooth: hands-free output with the hands-free mic, stereo without it.
  const s = rig();
  s.see([...base, bstereo, bout, bin]);
  s.at("bin", "bout");
  const t = rig();
  t.see([...base, bstereo]);
  t.at("usb", "bstereo");
}
{
  // Two headsets unwind in the order they came.
  const s = rig();
  s.see([...base, hin, hchat]);
  s.see([...base, hin, hchat, bin, bout]);
  s.at("bin", "bout");
  s.see([...base, hin, hchat]);
  s.at("hin", "hchat");
  assert.equal(s.detours.input.headset, "Arctis 7");
  s.see(base);
  s.at("usb", "spk");
  own(s);
  // The first leaves while the second is in use.
  s.see([...base, hin, hchat]);
  s.see([...base, hin, hchat, bin, bout]);
  s.see([...base, bin, bout]);
  s.at("bin", "bout");
  s.see(base);
  s.at("usb", "spk");
}
{
  // The person's own headset is a permanent choice with a stand-in.
  const s = rig(
    { input: "hin", output: "hchat" },
    { known: [...base, hin, hchat] },
  );
  s.see(base);
  s.at("", "");
  assert.deepEqual(plain(s.detours.input), { trail: ["hin"], headset: "" });
  s.see([...base, bin, bout]);
  s.at("bin", "bout");
  s.see(base);
  s.at("", "");
  s.see([...base, hin, hchat]);
  s.at("hin", "hchat");
  own(s);
}
{
  // A headset they moved away from stays out of the way, by id or by name.
  for (const key of ["audiooutput:hchat", "audiooutput:Arctis 7"]) {
    const s = rig();
    s.see([...base, hin, hchat], { dismissed: new Set([key]) });
    s.at("hin", "spk");
  }
}
{
  // System default: follow the system if it moved, else switch and return.
  const s = rig({ input: "", output: "" });
  const moved = [
    dev("input", "default", "Default - " + hin.label),
    dev("output", "default", "Default - " + hchat.label),
    ...base.filter((d) => d.deviceId !== "default"),
    hin,
    hchat,
  ];
  assert.equal(s.see(moved).headset, "Arctis 7");
  s.at("", "");
  assert(s.reopened);
  own(s);
  s.see(base);
  assert(s.reopened);
  s.see([...base, hin, hchat]);
  s.at("hin", "hchat");
  s.see(base);
  s.at("", "");
  own(s);
}
{
  // Switching off: only a call's lost mic moves, and it returns after the call.
  const s = rig(undefined, { enabled: false });
  s.see([...base, hin, hchat]);
  s.at("usb", "spk");
  const without = base.filter((d) => !["usb", "spk"].includes(d.deviceId));
  s.see(without);
  s.at("", "spk");
  s.see(base);
  s.at("", "spk");
  s.inCall = false;
  s.see(base);
  s.at("usb", "spk");
  own(s);
  s.see(without);
  s.at("usb", "spk");
}
{
  // Still listed but broken.
  const s = rig();
  s.see(base, { failed: new Set(["usb"]) });
  s.at("", "spk");
  s.see(base, { failed: new Set(["usb"]) });
  s.at("", "spk");
  s.see(base);
  s.at("usb", "spk");
}
console.log(
  "Headset names, pairing, late mics, startup, Bluetooth, return order, missing devices, manual choices, system default and switching off passed",
);
