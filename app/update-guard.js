"use strict";
// Remembers which update is under way in update-state.json, notices when a new
// version does not start, and offers the previous one. Nothing in here may
// stop Sugar from starting: an unreadable file counts as no update.
const fs = require("node:fs"),
  path = require("node:path");
const STARTS = 2,
  INSTALLS = 3,
  SETTLE = 8000;
const number = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/;
const file = (root) => path.join(root, "update-state.json");
const isVersion = (v) => typeof v === "string" && number.test(v);

// The file names of our installers, and of their unfinished downloads.
const installer =
  /^(?:Sugar-(\d+\.\d+\.\d+)-(?:Setup-x64\.exe|amd64\.deb|mac-(?:arm64|x64)\.dmg)|sugar-chat-(\d+\.\d+\.\d+)-[1-9]\d{0,8}\.x86_64\.rpm)(\.[0-9a-f-]{36}\.partial)?$/;
function parse(name) {
  const m = installer.exec(name);
  return m && { v: m[1] || m[2], partial: !!m[3] };
}
function item(x) {
  if (
    !x ||
    !isVersion(x.v) ||
    typeof x.name !== "string" ||
    parse(x.name)?.v !== x.v ||
    parse(x.name).partial ||
    !/^[a-f0-9]{64}$/.test(x.hash) ||
    !Number.isSafeInteger(x.size) ||
    x.size < 1
  )
    return null;
  return { v: x.v, name: x.name, hash: x.hash, size: x.size };
}
function read(root) {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file(root), "utf8"));
  } catch {}
  const state = {
    current: item(raw?.current),
    update: null,
    bad: Array.isArray(raw?.bad) ? raw.bad.filter(isVersion).slice(-20) : [],
    notice: null,
  };
  const u = raw?.update,
    count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
  if (u && isVersion(u.from) && item(u.to) && u.to.v !== u.from)
    state.update = {
      from: u.from,
      to: item(u.to),
      previous: item(u.previous),
      starts: count(u.starts),
      installs: count(u.installs),
      failed: u.failed === true,
      rollback: u.rollback === true,
    };
  const n = raw?.notice;
  if (
    n &&
    ["restored", "kept", "failed"].includes(n.kind) &&
    isVersion(n.bad) &&
    isVersion(n.now)
  )
    state.notice = { kind: n.kind, bad: n.bad, now: n.now };
  return state;
}
function write(root, state) {
  const dest = file(root),
    tmp = dest + ".tmp";
  try {
    const fd = fs.openSync(tmp, "w", 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(state));
      // A power cut must not leave an empty file behind.
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, dest);
    return true;
  } catch (e) {
    console.warn("Could not save the update state", e.message);
    return false;
  }
}
function edit(root, change) {
  const state = read(root);
  change(state);
  write(root, state);
  return state;
}
const reject = (state, v) => {
  state.bad = [...state.bad.filter((x) => x !== v), v];
};

// Called right before an installer starts.
function begin(root, from, to) {
  return edit(root, (s) => {
    const again = s.update?.to.v === to.v && s.update.from === from;
    s.update = {
      from,
      to: item(to),
      previous: s.current?.v === from ? s.current : null,
      starts: 0,
      installs: (again ? s.update.installs : 0) + 1,
    };
  });
}
function abandon(root) {
  edit(root, (s) => (s.update = null));
}
// The new version failed its test, but its files are installed.
function fail(root) {
  edit(root, (s) => {
    if (!s.update) return;
    s.update.failed = true;
    reject(s, s.update.to.v);
  });
}
// The previous version is back.
function restored(state) {
  const { from, to, previous } = state.update;
  reject(state, to.v);
  state.notice = { kind: "restored", bad: to.v, now: from };
  state.current = previous;
  state.update = null;
}
// The new version loaded and kept running.
function confirm(state, version) {
  if (state.update?.to.v !== version) return;
  state.current = state.update.to;
  state.update = null;
  state.bad = state.bad.filter((v) => v !== version);
}
// The old version is running although an update was started.
function settle(state, version, report) {
  const u = state.update;
  if (!u || u.to.v === version) return;
  if (u.from !== version) state.update = null;
  else if (u.rollback || u.failed) restored(state);
  else {
    const reason = report?.v === u.to.v ? report.reason : "";
    const tested = reason === "self-test";
    // Setup gives up when Sugar was opened again. That says nothing about the
    // new version.
    if (reason === "busy" || (!tested && u.installs < INSTALLS)) return;
    reject(state, u.to.v);
    state.notice = {
      kind: tested ? "kept" : "failed",
      bad: u.to.v,
      now: version,
    };
    state.update = null;
  }
}
function noticeText({ kind, bad, now }) {
  if (kind === "restored")
    return `Sugar ${bad} did not start properly, so ${now} was put back.`;
  if (kind === "kept")
    return `Sugar ${bad} did not start in a test, so you still have ${now}.`;
  return `Sugar ${bad} could not be installed, so you still have ${now}.`;
}
function takeNotice(root) {
  const { notice } = read(root);
  if (!notice) return "";
  edit(root, (s) => (s.notice = null));
  return noticeText(notice);
}

// Windows setup and the script on a Mac leave a short report when they keep
// the old version.
function setupReport(dir) {
  try {
    const text = fs.readFileSync(path.join(dir, "failed.txt"), "utf8");
    const [v, reason] = text.slice(0, 100).trim().split(" ");
    return { v, reason };
  } catch {
    return null;
  }
}
// Setup was stopped while it exchanged files, so its repair tool must finish.
function repair(app, platform, run) {
  const dir = path.join(path.dirname(process.execPath), "sugar-update");
  const tool = path.join(dir, "repair.exe");
  if (
    platform !== "win32" ||
    process.argv.includes("--after-repair") ||
    !fs.existsSync(path.join(dir, "journal")) ||
    !fs.existsSync(tool)
  )
    return false;
  const child = run(tool, ["/S", "/REPAIR", "/REOPEN"], {
    detached: true,
    stdio: "ignore",
  });
  child.on("error", () => {});
  child.unref();
  app.exit(0);
  return true;
}
// The same choice as in main.js, which has not run yet.
function profile(app) {
  const previous = path.join(app.getPath("appData"), "Rally");
  return !app.commandLine.hasSwitch("user-data-dir") &&
    fs.existsSync(path.join(previous, "rooms"))
    ? previous
    : app.getPath("userData");
}

// Returns the function that starts Sugar.
function guard(app, load) {
  if (repair(app, process.platform, require("node:child_process").spawn))
    return () => {};
  const root = profile(app),
    version = app.getVersion();
  if (!read(root).update) return load;
  // A second launch only brings the running window forward. It must not count
  // as a start.
  if (!app.requestSingleInstanceLock()) return () => app.quit();
  const state = edit(root, (s) => {
    settle(
      s,
      version,
      process.platform === "win32"
        ? setupReport(path.join(path.dirname(process.execPath), "sugar-update"))
        : process.platform === "darwin" &&
            setupReport(path.join(root, "updates")),
    );
    if (s.update?.to.v === version) s.update.starts++;
  });
  if (state.update?.to.v !== version) return load;
  const recover = () => require("./rollback").offer(app, root);
  if (state.update.failed || state.update.starts > STARTS) return recover;
  return () => {
    watch(app, root, recover);
    load();
  };
}
function watch(app, root, recover, settleTime = SETTLE) {
  let loaded = false,
    broken = false,
    done = false,
    timer,
    trouble;
  const stop = () => {
    done = true;
    clearTimeout(timer);
    clearTimeout(trouble);
    process.off("uncaughtException", crashed);
    process.off("unhandledRejection", crashed);
  };
  const healthy = () => {
    if (done || !loaded || broken) return;
    stop();
    edit(root, (s) => confirm(s, app.getVersion()));
  };
  // Without a window there is nothing to click, and the hidden process would
  // hold the profile. Offer the way back now instead of after another start.
  function crashed(e) {
    console.error(e);
    if (done || loaded || trouble) return;
    trouble = setTimeout(() => {
      if (done || loaded) return;
      stop();
      recover();
    }, 4000);
  }
  process.on("uncaughtException", crashed);
  process.on("unhandledRejection", crashed);
  app.on("web-contents-created", (_, page) => {
    let errors = 0;
    page.on("console-message", ({ level, message }) => {
      if (
        !loaded &&
        level === "error" &&
        /^Uncaught (?!\(in promise\))/.test(message)
      )
        errors++;
    });
    page.on("did-finish-load", () => {
      if (loaded || !page.getURL().endsWith("/index.html")) return;
      loaded = true;
      broken = errors > 0;
      timer = setTimeout(healthy, settleTime);
    });
    page.on("render-process-gone", () => {
      loaded = false;
      clearTimeout(timer);
    });
  });
  // Closing Sugar soon after opening it is no failure.
  app.on("before-quit", healthy);
}
module.exports = {
  abandon,
  begin,
  confirm,
  edit,
  fail,
  guard,
  parse,
  read,
  restored,
  settle,
  takeNotice,
  watch,
  write,
  isVersion,
};
