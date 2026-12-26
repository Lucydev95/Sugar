"use strict";
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  crypto = require("node:crypto");
const { execFile } = require("node:child_process");
const macInstall = require("./mac-install");
const repo = "Lucydev95/Sugar";
function newer(tag, version) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) return false;
  const have = version.split(".").map(Number),
    next = tag.slice(1).split(".").map(Number);
  for (let i = 0; i < 3; i++) if (next[i] !== have[i]) return next[i] > have[i];
  return false;
}
// Prefer the format recorded by the packager, even if both package managers exist.
function installerFormat(platform = process.platform, files = fs) {
  // The Microsoft Store installs its version and its updates.
  if (platform === "win32") return process.windowsStore ? "STORE" : "EXE";
  if (platform === "darwin") return "DMG";
  if (platform !== "linux") return "";
  function read(file) {
    try {
      return files.readFileSync(file, "utf8").trim();
    } catch {
      return "";
    }
  }
  const packaged = read(path.join(__dirname, "package-format"));
  if (packaged === "rpm" || packaged === "deb") return packaged.toUpperCase();
  const release = read("/etc/os-release") || read("/usr/lib/os-release");
  for (const field of ["ID", "ID_LIKE"]) {
    const line = release.split(/\r?\n/).find((x) => x.startsWith(field + "="));
    const ids =
      line
        ?.slice(field.length + 1)
        .toLowerCase()
        .replace(/["']/g, "")
        .split(/\s+/) || [];
    if (ids.some((id) => ["nobara", "fedora", "rhel", "centos"].includes(id)))
      return "RPM";
    if (ids.some((id) => ["debian", "ubuntu"].includes(id))) return "DEB";
  }
  if (
    files.existsSync("/etc/nobara-release") ||
    files.existsSync("/etc/fedora-release")
  )
    return "RPM";
  if (files.existsSync("/etc/debian_version")) return "DEB";
  return "";
}

// An Intel version on an Apple chip moves to the faster one with an update.
function macChip() {
  return process.arch === "arm64" ||
    (process.versions.electron &&
      require("electron").app.runningUnderARM64Translation)
    ? "arm64"
    : "x64";
}
function choose(data, version, platform, rpm) {
  if (data.draft || data.prerelease || !newer(data.tag_name, version))
    return null;
  return select(data, platform, rpm);
}
function select(data, platform, rpm) {
  const v = data.tag_name.slice(1);
  let name;
  if (platform === "win32") name = "Sugar-" + v + "-Setup-x64.exe";
  else if (platform === "darwin")
    name = "Sugar-" + v + "-mac-" + macChip() + ".dmg";
  else if (platform === "linux" && rpm === true) {
    // RPM release numbers can increase independently of the desktop version.
    const prefix = "sugar-chat-" + v + "-";
    let revision = 0;
    for (const a of data.assets) {
      if (!a.name.startsWith(prefix)) continue;
      const match = /^([1-9]\d{0,8})\.x86_64\.rpm$/.exec(
        a.name.slice(prefix.length),
      );
      if (match) revision = Math.max(revision, Number(match[1]));
    }
    if (!revision) throw Error("Missing RPM installer");
    name = prefix + revision + ".x86_64.rpm";
  } else if (platform === "linux" && rpm === false)
    name = "Sugar-" + v + "-amd64.deb";
  else throw Error("Unknown installer format");
  const asset = data.assets.find((a) => a.name === name);
  if (
    !asset ||
    !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
    !Number.isSafeInteger(asset.size) ||
    asset.size > 600000000 ||
    asset.size < 1
  )
    throw Error("Missing verified installer");
  return {
    name,
    v,
    hash: asset.digest.slice(7),
    size: asset.size,
    url: "https://github.com/" + repo + "/releases/download/v" + v + "/" + name,
  };
}
// The installer of one exact version, for going back to it.
async function release(version, format) {
  if (!/^\d+\.\d+\.\d+$/.test(version) || !format)
    throw Error("Unknown installer format");
  const data = await github("releases/tags/v" + version);
  if (data.draft || data.tag_name !== "v" + version)
    throw Error("Missing verified installer");
  const system = { EXE: "win32", DMG: "darwin" }[format] || "linux";
  return select(data, system, format === "RPM");
}
async function github(route) {
  const r = await fetch("https://api.github.com/repos/" + repo + "/" + route, {
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error("GitHub unavailable");
  return r.json();
}
const again = (message, cause) =>
  Object.assign(Error(message, { cause }), { again: true });
// Slow connections may take as long as they need. Only silence ends a try.
async function download(
  asset,
  dest,
  { signal, stall = 45000, tries = 4, pause = 3000 } = {},
) {
  if (fs.existsSync(dest)) throw Error("Existing file");
  const space = await fs.promises.statfs(path.dirname(dest)).catch(() => {});
  if (space && space.bavail * space.bsize < asset.size + 5e7)
    throw Error("Not enough disk space");
  for (let n = 1; ; n++)
    try {
      return await attempt(asset, dest, signal, stall);
    } catch (e) {
      if (!e.again || n >= tries || signal?.aborted) throw e;
      await new Promise((r) => setTimeout(r, pause * n));
      if (signal?.aborted) throw e;
    }
}
async function attempt(asset, dest, signal, stall) {
  const connection = new AbortController(),
    abort = () => connection.abort();
  signal?.addEventListener("abort", abort);
  if (signal?.aborted) abort();
  // Network trouble is worth another try. Errors from the disk are not.
  async function wait(step) {
    let timer;
    try {
      return await Promise.race([
        step(),
        new Promise((_, no) => {
          timer = setTimeout(() => no(Error("No data")), stall);
        }),
      ]);
    } catch (e) {
      throw again("Download interrupted", e);
    } finally {
      clearTimeout(timer);
    }
  }
  const tmp = dest + "." + crypto.randomUUID() + ".partial",
    hash = crypto.createHash("sha256");
  let fh,
    total = 0;
  try {
    const response = await wait(() =>
      fetch(asset.url, { signal: connection.signal }),
    );
    if (!response.ok)
      throw response.status >= 500 || [408, 429].includes(response.status)
        ? again("Download failed")
        : Error("Download failed");
    fh = await fs.promises.open(tmp, "wx", 0o600);
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await wait(() => reader.read());
      if (done) break;
      total += value.length;
      if (total > asset.size) throw Error("Unexpected size");
      hash.update(value);
      await fh.writeFile(value);
    }
    if (total < asset.size) throw again("Download ended early");
    if (hash.digest("hex") !== asset.hash)
      throw Error("Integrity check failed");
    await fh.sync();
    await fh.close();
    fh = null;
    // A link appears complete or not at all, and never replaces a file. Some
    // drives have no links.
    await fs.promises
      .link(tmp, dest)
      .catch((e) =>
        e.code === "EEXIST"
          ? Promise.reject(e)
          : fs.promises.copyFile(tmp, dest, fs.constants.COPYFILE_EXCL),
      );
  } finally {
    signal?.removeEventListener("abort", abort);
    abort();
    await fh?.close().catch(() => {});
    await fs.promises.unlink(tmp).catch(() => {});
  }
}
async function gpu() {
  const cmd =
    process.platform === "win32"
      ? path.join(process.env.SystemRoot, "System32", "nvidia-smi.exe")
      : "/usr/bin/nvidia-smi";
  if (fs.existsSync(cmd))
    return new Promise((resolve) =>
      execFile(
        cmd,
        [
          "--query-gpu=utilization.gpu,utilization.encoder",
          "--format=csv,noheader,nounits",
        ],
        { timeout: 1600, windowsHide: true },
        (e, out) => {
          const [load, enc] = out.trim().split(",").map(Number);
          resolve(e ? {} : { load, enc });
        },
      ),
    );
  if (process.platform === "linux")
    for (const i of [0, 1, 2])
      try {
        return {
          load: Number(
            await fs.promises.readFile(
              "/sys/class/drm/card" + i + "/device/gpu_busy_percent",
              "utf8",
            ),
          ),
        };
      } catch {}
  return {};
}
// Only consider metadata obtained by the main process from the fixed repository.
function verified(file, item) {
  let fd;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size !== item.size) return false;
    fd = fs.openSync(file, "r");
    const hash = crypto.createHash("sha256"),
      part = Buffer.allocUnsafe(4194304);
    let n;
    while ((n = fs.readSync(fd, part, 0, part.length, null)))
      hash.update(part.subarray(0, n));
    return hash.digest("hex") === item.hash;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
// The same check without holding up the window. verified() is only for the
// moment when the app quits.
async function matches(file, item) {
  try {
    const stat = await fs.promises.lstat(file);
    if (!stat.isFile() || stat.size !== item.size) return false;
    const hash = crypto.createHash("sha256");
    for await (const part of fs.createReadStream(file, {
      highWaterMark: 1048576,
    }))
      hash.update(part);
    return hash.digest("hex") === item.hash;
  } catch {
    return false;
  }
}
// Windows runs its installer directly, and a Mac a small script. Both wait for
// this process to end.
const onQuit = (platform) => ["win32", "darwin"].includes(platform);
function startSetup(file, item, platform, pid, spawn, extra = []) {
  if (!onQuit(platform) || !verified(file, item)) return null;
  const [command, args] =
    platform === "darwin"
      ? macInstall.command(
          file,
          item,
          pid,
          path.join(path.dirname(file), "failed.txt"),
          extra.includes("/REOPEN"),
        )
      : [file, ["/S", "/WAITPID=" + pid, ...extra]];
  const child = spawn(command, args, {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.on("error", () => {});
  child.unref();
  return child;
}
function launchUpdate(
  file,
  item,
  platform,
  pid,
  spawn = require("node:child_process").spawn,
) {
  return !!startSetup(file, item, platform, pid, spawn);
}
function install(
  handle,
  app,
  win,
  applyLinux = require("./linux-install").installLinux,
) {
  const { shell, powerMonitor } = require("electron");
  const guard = require("./update-guard"),
    rollback = require("./rollback");
  const profile = app.getPath("userData"),
    root = path.join(profile, "updates"),
    version = app.getVersion(),
    format = installerFormat();
  let pending = null,
    epoch = 0,
    asset,
    busy = false,
    fetching;
  // Nothing is downloading yet, so every unfinished file is left over.
  const tidied = rollback.tidy(root, profile, version);
  handle("cancelUpdate", () => {
    epoch++;
    pending = null;
    fetching?.abort();
  });
  // Windows ends a setup that starts during shutdown.
  win?.on?.("session-end", () => (pending = null));
  // So does the script on a Mac.
  if (process.platform === "darwin")
    powerMonitor?.on("shutdown", () => (pending = null));
  app.once("will-quit", () => {
    if (!pending || !onQuit(process.platform)) return;
    const { dest, item } = pending;
    guard.begin(profile, version, item);
    if (!launchUpdate(dest, item, process.platform, process.pid))
      guard.abandon(profile);
  });
  async function goBack() {
    const result = await rollback.restore(profile);
    return result === "restored" ? "rolledBack" : "broken";
  }
  handle("installLinux", async (wanted) => {
    if (
      process.platform !== "linux" ||
      busy ||
      !pending ||
      pending.item.v !== wanted
    )
      return "unavailable";
    if (win && !win.isVisible()) return "hidden";
    const { dest, item } = pending;
    busy = true;
    try {
      if (!(await matches(dest, item))) {
        pending = null;
        return "invalid";
      }
      guard.begin(profile, version, item);
      const result = await applyLinux(dest, item, app);
      if (result === "unhealthy") {
        guard.fail(profile);
        pending = null;
        return await goBack();
      }
      if (result !== "restarting" && result !== "restartFailed")
        guard.abandon(profile);
      return result;
    } finally {
      busy = false;
    }
  });
  // Another try after a failed test, when putting the old version back failed.
  handle("restoreUpdate", async () => {
    if (
      process.platform !== "linux" ||
      busy ||
      !guard.read(profile).update?.failed
    )
      return "unavailable";
    busy = true;
    try {
      return await goBack();
    } finally {
      busy = false;
    }
  });
  handle("updateNotice", () => guard.takeNotice(profile));
  handle("stageUpdate", async (wanted) => {
    if (busy || !asset || wanted !== asset.v) return false;
    if (process.platform === "darwin" && !macInstall.replaceable())
      return false;
    const item = asset,
      at = epoch;
    busy = true;
    fetching = new AbortController();
    try {
      await tidied;
      await fs.promises.mkdir(root, { recursive: true, mode: 0o700 });
      const dest = path.join(root, item.name);
      let ready = await matches(dest, item);
      if (!ready) {
        if (fs.existsSync(dest)) await fs.promises.unlink(dest);
        if (epoch !== at) return false;
        try {
          await download(item, dest, { signal: fetching.signal });
        } catch (e) {
          if (epoch !== at) return false;
          throw e;
        }
        ready = await matches(dest, item);
      }
      if (epoch !== at || !ready) return false;
      pending = { dest, item };
      const { update } = guard.read(profile);
      await rollback.clean(root, [version, item.v, update?.from]);
      return epoch === at;
    } finally {
      busy = false;
      fetching = null;
    }
  });

  handle("installerFormat", () => format);
  handle("version", () => version);
  handle("metrics", async () => ({
    cpu: app.getAppMetrics().reduce((s, p) => s + p.cpu.percentCPUUsage, 0),
    ...(await gpu()),
  }));
  handle("updates", async (manual) => {
    if (!format) throw Error("Unknown installer format");
    if (format === "STORE") return "";
    // A failed check keeps the last answer, so a waiting update still works.
    const found = choose(
      await github("releases/latest"),
      version,
      process.platform,
      format === "RPM",
    );
    // A release that was withdrawn must not be installed on exit.
    if (pending && (!found || newer("v" + pending.item.v, found.v)))
      pending = null;
    asset = found;
    if (!found) return "";
    // A version that failed here is only offered when someone asks.
    if (manual !== true && guard.read(profile).bad.includes(found.v)) return "";
    return found.v;
  });
  handle("download", async (wanted) => {
    if (busy || !asset || wanted !== asset.v) return;
    const item = asset;
    busy = true;
    try {
      const dest = path.join(app.getPath("downloads"), item.name);
      if (fs.existsSync(dest)) {
        if (!(await matches(dest, item))) throw Error("Move existing file");
      } else await download(item, dest);
      shell.showItemInFolder(dest);
      return true;
    } finally {
      busy = false;
    }
  });
}
module.exports = {
  installerFormat,
  verified,
  matches,
  launchUpdate,
  startSetup,
  install,
  choose,
  release,
  download,
  newer,
};
