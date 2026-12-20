"use strict";
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  crypto = require("node:crypto");
const { execFile } = require("node:child_process");
const repo = "Lucydev95/Sugar";
function newer(tag, version) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) return false;
  const have = version.split(".").map(Number),
    next = tag.slice(1).split(".").map(Number);
  for (let i = 0; i < 3; i++) if (next[i] !== have[i]) return next[i] > have[i];
  return false;
}
function choose(data, version, platform, rpm) {
  if (data.draft || data.prerelease || !newer(data.tag_name, version))
    return null;
  const v = data.tag_name.slice(1);
  const name =
    platform === "win32"
      ? "Sugar-" + v + "-Setup-x64.exe"
      : rpm
        ? "sugar-chat-" + v + "-1.x86_64.rpm"
        : "Sugar-" + v + "-amd64.deb";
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
async function download(asset, dest) {
  const response = await fetch(asset.url, {
    signal: AbortSignal.timeout(240000),
  });
  if (!response.ok) throw Error("Download failed");
  const tmp = dest + "." + crypto.randomUUID() + ".partial",
    hash = crypto.createHash("sha256");
  const fh = await fs.promises.open(tmp, "wx", 0o600);
  let total = 0;
  try {
    for await (const buf of response.body) {
      total += buf.length;
      if (total > asset.size) throw Error("Unexpected size");
      hash.update(buf);
      await fh.writeFile(buf);
    }
    await fh.close();
    if (total !== asset.size || hash.digest("hex") !== asset.hash)
      throw Error("Integrity check failed");
    await fs.promises.copyFile(tmp, dest, fs.constants.COPYFILE_EXCL);
  } finally {
    await fh.close();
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
  try {
    const stat = fs.lstatSync(file);
    return (
      stat.isFile() &&
      stat.size === item.size &&
      crypto
        .createHash("sha256")
        .update(fs.readFileSync(file))
        .digest("hex") === item.hash
    );
  } catch {
    return false;
  }
}
function launchUpdate(
  file,
  item,
  platform,
  pid,
  spawn = require("node:child_process").spawn,
) {
  if (!verified(file, item)) return false;
  let cmd, args;
  if (platform === "win32") {
    cmd = file;
    args = ["/S", "/WAITPID=" + pid];
  } else if (platform === "linux") {
    const rpm = file.endsWith(".rpm"),
      manager = rpm ? "/usr/bin/dnf" : "/usr/bin/apt-get";
    if (fs.existsSync("/usr/bin/pkexec") && fs.existsSync(manager)) {
      cmd = "/usr/bin/pkexec";
      args = [manager, "install", "-y", file];
    } else {
      cmd = "/usr/bin/xdg-open";
      args = [file];
    }
  } else return false;
  const child = spawn(cmd, args, {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.on("error", () => {});
  child.unref();
  return true;
}
function install(handle, app, win) {
  let pending = null,
    epoch = 0;
  handle("cancelUpdate", () => {
    epoch++;
    pending = null;
  });
  app.once("will-quit", () => {
    if (pending)
      launchUpdate(pending.dest, pending.item, process.platform, process.pid);
  });
  handle("stageUpdate", async (version) => {
    if (busy || !asset || version !== asset.v) return false;
    const item = asset,
      at = epoch;
    busy = true;
    try {
      const root = path.join(app.getPath("userData"), "updates");
      await fs.promises.mkdir(root, { recursive: true, mode: 0o700 });
      const dest = path.join(root, item.name);
      if (!verified(dest, item)) {
        if (fs.existsSync(dest)) await fs.promises.unlink(dest);
        await download(item, dest);
      }
      if (epoch !== at || !verified(dest, item)) return false;
      pending = { dest, item };
      return true;
    } finally {
      busy = false;
    }
  });

  const { shell } = require("electron");
  let asset,
    busy = false;
  handle("version", () => app.getVersion());
  handle("metrics", async () => ({
    cpu: app.getAppMetrics().reduce((s, p) => s + p.cpu.percentCPUUsage, 0),
    ...(await gpu()),
  }));
  handle("updates", async () => {
    const r = await fetch(
      "https://api.github.com/repos/" + repo + "/releases/latest",
      { signal: AbortSignal.timeout(12000) },
    );
    if (!r.ok) throw Error("GitHub unavailable");
    asset = choose(
      await r.json(),
      app.getVersion(),
      process.platform,
      fs.existsSync("/etc/fedora-release") ||
        fs.existsSync("/etc/nobara-release"),
    );
    return asset?.v || "";
  });
  handle("download", async (version) => {
    if (busy || !asset || version !== asset.v) return;
    const item = asset;
    busy = true;
    try {
      const dest = path.join(app.getPath("downloads"), item.name);
      if (fs.existsSync(dest)) {
        const stat = await fs.promises.lstat(dest);
        if (!stat.isFile() || stat.size !== item.size)
          throw Error("Existing file");
        const existing = await fs.promises.readFile(dest);
        if (
          crypto.createHash("sha256").update(existing).digest("hex") !==
          item.hash
        )
          throw Error("Move existing file");
      } else await download(item, dest);
      shell.showItemInFolder(dest);
      return true;
    } finally {
      busy = false;
    }
  });
}
module.exports = { verified, launchUpdate, install, choose, download, newer };
