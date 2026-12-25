"use strict";
// The diagnostic report. It is built only from the values listed here, then
// scrubbed as a second layer. The page's input is not trusted.
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { isIPv6 } = require("node:net");

const tr = require("./lang");

/* second layer: remove anything private from finished text */
const quote = (s) => s.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
const letter = "[\\p{L}\\p{N}]";
function secretPattern(secrets, known) {
  const parts = new Set();
  for (const raw of secrets) {
    if (typeof raw !== "string") continue;
    const s = raw.normalize("NFC").trim();
    // One character or a short number can't identify anyone, and removing it
    // would ruin the measurements.
    if ([...s].length < 2 || /^\d{1,4}$/.test(s)) continue;
    // Hiding a word of the report itself would only give the name away.
    const small = s.toLowerCase();
    if ([...known].some((w) => w.includes(small))) continue;
    parts.add(s);
    // A path can be written with either slash, or with escaped ones.
    if (/[\\/]/.test(s))
      for (const slash of ["/", "\\", "\\\\"])
        parts.add(s.split(/[\\/]+/).join(slash));
  }
  if (!parts.size) return null;
  const list = [...parts]
    .sort((a, b) => b.length - a.length)
    .map((s) => {
      const text = quote(s).replace(/\s+/g, "\\s+");
      // Short plain names count only as whole words.
      const loose = s.length > 7 || /[^\x00-\x7f]/.test(s);
      return loose ? text : `(?<!${letter})${text}(?!${letter})`;
    });
  return new RegExp(list.join("|"), "giu");
}
function hideAddress(found) {
  const zone = found.indexOf("%"),
    plain = zone < 0 ? found : found.slice(0, zone);
  // Punctuation and a lone colon beside an address are not part of it.
  const lead = /^:(?!:)|^\.+/.exec(plain)?.[0] || "",
    tail = zone < 0 ? /(?:(?<!:):|\.+)$/.exec(plain)?.[0] || "" : "";
  const body = plain.slice(lead.length, plain.length - tail.length);
  const colons = body.split(":").length - 1;
  return colons >= 2 && (isIPv6(body) || body.includes("::") || colons >= 5)
    ? lead + "[address]" + tail
    : found;
}
function scrub(text, secrets = [], known = new Set()) {
  let out = String(text).normalize("NFC");
  const pattern = secretPattern(secrets, known);
  if (pattern) out = out.replace(pattern, "[removed]");
  return (
    out
      // Home folders, also of other people. Names may contain spaces.
      .replace(
        /((?:[a-z]:)?(?:[\\/]+)(?:users|home|documents and settings)[\\/]+)[^\\/\r\n"'<>|:]+/gi,
        "$1[removed]",
      )
      .replace(/\b(?:turns?|stuns?|sugar|rally|mailto):[^\s"'<>]+/gi, "[link]")
      .replace(/\b[a-z][a-z0-9+.-]{0,20}:\/\/[^\s"'<>]+/gi, "[link]")
      .replace(/[^\s@"'<>]{1,64}@[^\s@"'<>]{1,250}/g, "[address]")
      .replace(/\\\\[^\\\s"'<>]+\\[^\s"'<>]+/g, "[address]")
      .replace(/[0-9a-f:.]{2,}(?:%[\w.-]+)?/gi, hideAddress)
      .replace(
        /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?!\.?\d)(?::\d{1,5}\b)?/g,
        "[address]",
      )
      .replace(/\b(?:[0-9a-f]{2}-){5}[0-9a-f]{2}\b/gi, "[address]")
      .replace(
        /\b[\w-]{1,63}(?:\.[\w-]{1,63}){0,8}\.(?:local|lan|home|internal|arpa)\b/gi,
        "[address]",
      )
      .replace(/(?<![A-Za-z0-9])[0-9a-f]{16,}(?![A-Za-z0-9])/gi, "[token]")
      // Long lowercase words joined with _ are names of graphics features.
      .replace(/[A-Za-z0-9+/_=-]{24,}/g, (s) =>
        /^[a-z]+(?:[_-][a-z]+)+$/.test(s) ? s : "[token]",
      )
  );
}

/* first layer: only known values of known shapes */
const flag = (v) => (typeof v === "boolean" ? (v ? "yes" : "no") : null);
const count = (v, max = 100000) =>
  Number.isSafeInteger(v) && v >= 0 && v <= max ? String(v) : null;
const measure = (v, unit, digits = 0) =>
  Number.isFinite(v) && v >= 0 && v < 1e7 ? v.toFixed(digits) + unit : null;
const oneOf = (list) => (v) => (list.includes(v) ? String(v) : null);
const release = (v) =>
  typeof v === "string" && /^v?\d{1,4}(\.\d{1,5}){1,2}$/.test(v) ? v : null;
const settings = {
  denoise: flag,
  clicks: flag,
  noise: flag,
  echo: flag,
  auto: flag,
  autoHeadset: flag,
  spatial: flag,
  gain: count,
  volume: count,
  streamVolume: count,
  gate: count,
  micLimit: count,
  mode: oneOf(["Open", "Hold"]),
  joinMuted: flag,
  size: oneOf([720, 1080, 1440, 2160]),
  fps: oneOf([15, 30, 60, 120]),
  mbps: oneOf([4, 8, 15, 30, 50]),
  priority: oneOf(["game", "motion", "detail"]),
  encoder: oneOf(["auto", "nvenc", "amf", "qsv", "webrtc"]),
  codec: oneOf(["auto", "av1", "h264"]),
  adaptive: flag,
  sharePreviews: flag,
  performanceMode: flag,
  gamingMode: flag,
  hdrMode: oneOf(["auto", "on", "off"]),
  reduceMotion: oneOf(["system", "on", "off"]),
  controller: flag,
  autoCheck: flag,
  autoDownload: flag,
  autoInstall: flag,
};
const statuses = ["good", "note", "bad", "unknown", "skip"];
const checks = {
  internet: ["online", "partly", "no-network", "no-names", "no-answer"],
  udp: ["works", "offline", "denied", "blocked", "unclear"],
  nat: ["open", "easy", "strict", "unclear"],
  turn: ["none", "works", "login", "setup", "offline", "no-answer"],
  relay: ["works", "some", "intercepted", "offline", "no-answer"],
  ipv6: ["works", "none", "offline", "no-answer"],
  hosting: ["not-listening", "no-lan", "lan-blocked", "listening"],
  host: ["no-answer", "good", "fair", "poor"],
  peers: ["lost", "weak", "hosted", "measuring", "good"],
};
const processes = {
  Browser: "main",
  Tab: "window",
  GPU: "GPU",
  Utility: "utility",
  Zygote: "zygote",
};
// Hardware names come from drivers. Keep one plain line.
const hardware = (v) =>
  typeof v === "string"
    ? v
        .replace(/[^\x20-\x7e]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120)
    : "";
// Words like "oom" or "render-process-gone". A sentence could quote anything.
const word = (v) =>
  typeof v === "string" && /^[a-z][a-z0-9_-]{0,31}$/i.test(v) ? v : null;
// The crash recovery code also writes these phrases, and where an error happened.
const crashReason = (v) =>
  word(v) ||
  (typeof v === "string" &&
  (["closed unexpectedly", "not responding"].includes(v) ||
    /^[a-z][a-z0-9_]{0,31} [a-z][a-z-]{0,31}\.js:\d{1,6}$/i.test(v))
    ? v
    : null);
// What update-guard.js keeps: the last working version and an update under way.
function updateLines(state) {
  if (state === null) return [["", "None recorded"]];
  if (!state || typeof state !== "object" || Array.isArray(state))
    return [["", "Its record could not be read"]];
  const { update, current, bad } = state,
    failed = Array.isArray(bad) ? bad.map(release).filter(Boolean) : [];
  const lines = [
    ["Last updated to", release(current?.v)],
    ["From", release(update?.from)],
    ["To", release(update?.to?.v)],
    ["Installations tried", count(update?.installs)],
    ["Starts tried", count(update?.starts)],
    ["Did not work", failed.slice(-5).join(", ")],
  ].filter(([, value]) => value);
  return lines.length ? lines : [["", "None recorded"]];
}
function readJSON(file) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 1000000) return undefined;
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return e.code === "ENOENT" ? null : undefined;
  }
}
function crashLines(log) {
  if (log === null) return ["None recorded"];
  if (!Array.isArray(log)) return ["The crash log could not be read"];
  const lines = log
    .slice(-20)
    .filter((e) => e && typeof e === "object")
    .map((e) => {
      const at = new Date(
        typeof e.time === "string" || typeof e.time === "number" ? e.time : NaN,
      );
      return [
        Number.isNaN(at.getTime())
          ? "unknown time"
          : at.toISOString().slice(0, 16).replace("T", " ") + " UTC",
        word(e.kind) || "unknown kind",
        crashReason(e.reason) || "details left out",
        Number.isSafeInteger(e.code) ? "code " + e.code : "",
        release(e.version) || "",
      ]
        .filter(Boolean)
        .join(" · ");
    });
  return lines.length ? lines : ["None recorded"];
}
// Lines are fixed labels plus checked values. Values that fail are dropped.
function build({ system, page, crashes, update }) {
  const lines = [];
  const known = new Set();
  const learn = (text) => {
    for (const w of text.toLowerCase().match(/[\p{L}\p{N}-]+/gu) || [])
      known.add(w);
    known.add(text.toLowerCase());
  };
  const section = (title) => {
    lines.push("", title);
    learn(title);
  };
  const line = (label, value) => {
    if (value === null || value === undefined || value === "") return;
    lines.push("  " + label + ": " + value);
    learn(label);
  };
  const say = (text) => {
    lines.push("  " + text);
    learn(text);
  };
  for (const list of [
    statuses,
    ...Object.values(checks),
    Object.values(processes),
  ])
    list.forEach(learn);
  for (const text of [
    "yes no auto linux win32 darwin hosting guest",
    "MB GB CPU",
  ])
    learn(text);
  lines.push("Sugar diagnostic report");
  learn(lines[0]);
  section("App");
  line("Sugar", release(system.version));
  line(
    "Package",
    oneOf(["EXE", "RPM", "DEB", "STORE", "DMG"])(system.format) || "unknown",
  );
  line("Electron", release(system.electron));
  line(
    "System",
    oneOf(["linux", "win32", "darwin"])(system.platform) || "other",
  );
  line("System version", /^\d+(\.\d+){1,3}/.exec(system.release)?.[0]);
  line("Architecture", word(system.arch));
  line("Running for", measure(system.uptime / 60, " min"));
  section("Computer");
  line("Processor", hardware(system.cpu));
  line("Cores", count(system.cores));
  line("Memory", measure(system.memory / 2 ** 30, " GB", 1));
  line("Free memory", measure(system.free / 2 ** 30, " GB", 1));
  line("Graphics", hardware(system.gpu) || "unknown");
  for (const [k, v] of Object.entries(system.features || {}).slice(0, 40))
    if (/^[a-z_0-9]{1,50}$/.test(k) && /^[a-z_]{1,50}$/.test(v)) line(k, v);
  section("Sugar's processes");
  const types = new Map();
  for (const p of system.metrics || []) {
    const name = Object.hasOwn(processes, p.type) ? processes[p.type] : "other",
      t = types.get(name) || { n: 0, cpu: 0, memory: 0 };
    t.n++;
    t.cpu += p.cpu?.percentCPUUsage || 0;
    t.memory += p.memory?.workingSetSize || 0;
    types.set(name, t);
  }
  for (const [name, t] of types)
    line(
      name + " × " + t.n,
      measure(t.cpu, "% CPU", 1) + ", " + measure(t.memory / 1024, " MB"),
    );
  section("Room");
  const room = page.room && typeof page.room === "object" ? page.room : null;
  line("Role", system.hosting ? "hosting" : room ? "guest" : "not in a room");
  if (room) {
    line("Members", count(room.members));
    line("Text channels", count(room.text));
    line("Voice channels", count(room.voice));
    line("In voice", flag(room.inVoice));
    line("Sharing a screen", flag(room.sharing));
  }
  section("Audio and video devices");
  line("Microphones", count(page.devices?.audioinput));
  line("Outputs", count(page.devices?.audiooutput));
  line("Cameras", count(page.devices?.videoinput));
  section("Connection check");
  const check =
    page.check && typeof page.check === "object" ? page.check : null;
  if (!check) say("Not run");
  else {
    for (const r of Array.isArray(check.rows) ? check.rows.slice(0, 20) : [])
      if (
        r &&
        typeof r.id === "string" &&
        Object.hasOwn(checks, r.id) &&
        statuses.includes(r.status) &&
        checks[r.id].includes(r.code)
      )
        line(r.id, r.status + ", " + r.code);
    line("Host answer time", measure(check.host, " ms"));
    let n = 0;
    for (const p of Array.isArray(check.peers) ? check.peers.slice(0, 100) : [])
      if (p && typeof p === "object")
        line(
          "Person " + ++n,
          [
            oneOf(["good", "fair", "poor", "none", "measuring"])(p.look),
            oneOf(["direct", "host", "turn"])(p.path),
            measure(p.rtt, " ms"),
            measure(p.loss * 100, "% lost", 1),
          ]
            .filter(Boolean)
            .join(", "),
        );
  }
  section("Settings");
  const chosen =
    page.settings && typeof page.settings === "object" ? page.settings : {};
  for (const [k, valid] of Object.entries(settings))
    if (Object.hasOwn(chosen, k)) line(k, valid(chosen[k]));
  section("Last update");
  for (const [label, value] of updateLines(update))
    label ? line(label, value) : say(value);
  section("Recent crashes");
  // Not learned: these words come from a file.
  for (const text of crashLines(crashes)) lines.push("  " + text);
  return { text: lines.join("\n") + "\n", known };
}

const strings = (v) =>
  (Array.isArray(v) ? v : [])
    .slice(0, 4000)
    .filter((s) => typeof s === "string" && s.length <= 400);
// The parts of an invite are secret on their own too.
const inviteParts = (list) =>
  list.flatMap((s) => (s.includes("://") ? s.split(/[/#:]+/).slice(1) : []));
function ownSecrets() {
  const list = [os.homedir(), os.hostname(), os.hostname().split(".")[0]];
  try {
    list.push(os.userInfo().username);
  } catch {}
  for (const k of ["USER", "USERNAME", "LOGNAME", "COMPUTERNAME", "USERDOMAIN"])
    list.push(process.env[k]);
  for (const i of Object.values(os.networkInterfaces()).flat())
    list.push(i.address, i.mac);
  return list.filter(Boolean);
}
function install(handle, { app, win, room, titles }) {
  let ready = null;
  async function graphics() {
    let timer;
    const late = new Promise((ok) => (timer = setTimeout(ok, 5000)));
    try {
      const info = await Promise.race([app.getGPUInfo("complete"), late]);
      return info?.auxAttributes?.glRenderer || "";
    } catch {
      return "";
    } finally {
      clearTimeout(timer);
    }
  }
  handle("report", async (input) => {
    const page = input && typeof input === "object" ? input : {},
      data = app.getPath("userData"),
      server = room();
    const { text, known } = build({
      system: {
        version: app.getVersion(),
        format: require("./platform").installerFormat(),
        electron: process.versions.electron,
        platform: process.platform,
        release: os.release(),
        arch: process.arch,
        uptime: process.uptime(),
        cpu: os.cpus()[0]?.model,
        cores: os.cpus().length,
        memory: os.totalmem(),
        free: os.freemem(),
        gpu: await graphics(),
        features: app.getGPUFeatureStatus(),
        metrics: app.getAppMetrics(),
        hosting: !!server,
      },
      page,
      crashes: readJSON(path.join(data, "crash-log.json")),
      update: readJSON(path.join(data, "update-state.json")),
    });
    const told = strings(page.hide);
    ready = scrub(
      text,
      [
        ...told,
        ...inviteParts(told),
        ...ownSecrets(),
        ...titles(),
        ...(server
          ? [
              ...inviteParts([server.invite("127.0.0.1")]),
              server.owner,
              server.sessionToken,
              ...server.addresses,
            ]
          : []),
        data,
      ],
      known,
    );
    return ready;
  });
  // Saves what was shown, never text from the page.
  handle("saveReport", async () => {
    const text = ready;
    if (!text) throw Error("Make a report first");
    const { filePath, canceled } =
      await require("electron").dialog.showSaveDialog(win, {
        title: tr("Save diagnostic report"),
        defaultPath: "Sugar-report.txt",
        filters: [{ name: "Text", extensions: ["txt"] }],
      });
    if (canceled || !filePath) return false;
    await fs.promises.writeFile(filePath, text, { mode: 0o600 });
    return true;
  });
}
module.exports = { scrub, build, crashLines, readJSON, checks, install };
