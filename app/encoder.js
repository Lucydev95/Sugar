"use strict";
const path = require("node:path"),
  { spawn } = require("node:child_process");
const binary =
  process.platform === "win32"
    ? path.join(__dirname, "sugar-encoder.exe")
    : "/usr/bin/ffmpeg";
const drivers = {
  nvenc: ["-preset", "p2", "-tune", "ull", "-zerolatency", "1", "-delay", "0"],
  amf: ["-usage", "ultralowlatency", "-quality", "speed"],
  qsv: ["-preset", "veryfast", "-async_depth", "1"],
};
const formats = {
  I420: "yuv420p",
  NV12: "nv12",
  BGRA: "bgra",
  BGRX: "bgra",
  RGBA: "rgba",
  RGBX: "rgba",
};
function args({ codec, driver, w, h, fps, mbps, format }) {
  if (
    !Object.hasOwn(drivers, driver) ||
    !["h264", "av1"].includes(codec) ||
    ![w, h].every(
      (n) => Number.isInteger(n) && n >= 64 && n <= 4096 && !(n % 2),
    ) ||
    w * h > 4096 * 2160 ||
    ![15, 20, 24, 30, 60, 120].includes(fps) ||
    ![4, 8, 15, 30, 50].includes(mbps) ||
    !Object.hasOwn(formats, format)
  )
    throw Error("Unsupported profile");
  return [
    "-hide_banner",
    "-loglevel",
    "error",
    "-nostdin",
    "-f",
    "rawvideo",
    "-pixel_format",
    formats[format],
    "-video_size",
    w + "x" + h,
    "-framerate",
    fps,
    "-i",
    "pipe:0",
    "-an",
    "-pix_fmt",
    driver === "nvenc" && format === "I420" ? "yuv420p" : "nv12",
    "-c:v",
    codec + "_" + driver,
    ...drivers[driver],
    "-bf",
    "0",
    "-g",
    fps,
    "-b:v",
    mbps + "M",
    "-maxrate",
    mbps + "M",
    "-bufsize",
    mbps * 250 + "k",
    "-flush_packets",
    "1",
    "-flvflags",
    "no_duration_filesize",
    "-f",
    "flv",
    "pipe:1",
  ].map(String);
}
// FLV and enhanced FLV give exact access unit boundaries for AVC and AV1.
function parser(push) {
  let buf = Buffer.alloc(0),
    start = true,
    config;
  return (chunk) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    if (start) {
      if (buf.length < 13) return;
      if (buf.toString("ascii", 0, 3) !== "FLV") throw Error("Bad header");
      buf = buf.subarray(13);
      start = false;
    }
    while (buf.length >= 11) {
      const n = buf.readUIntBE(1, 3);
      if (n > 4194304) throw Error("Frame too large");
      if (buf.length < 15 + n) return;
      const video = buf[0] === 9,
        tag = buf.subarray(11, 11 + n);
      buf = buf.subarray(15 + n);
      if (!video || n <= 5) continue;
      const av1 = !!(tag[0] & 128),
        key = (tag[0] & 112) === 16,
        type = av1 ? tag[0] & 15 : tag[1];
      let data = tag.subarray(5);
      if (type === 0) {
        config = Buffer.from(data);
        continue;
      }
      if (type !== 1) continue;
      if (!av1 && !config) throw Error("Missing AVC config");
      if (av1 && key && config?.length > 4)
        data = Buffer.concat([config.subarray(4), data]);
      push({
        key,
        data: new Uint8Array(data),
        config: !av1 && key ? new Uint8Array(config) : null,
      });
    }
  };
}
function probe(driver, codec) {
  return new Promise((resolve) => {
    let ok = false;
    const cp = spawn(
      binary,
      args({
        driver,
        codec,
        w: 1920,
        h: 1080,
        fps: 60,
        mbps: 4,
        format: "NV12",
      }),
      { windowsHide: true, timeout: 5000 },
    );
    const read = parser((frame) => {
      if (frame.key) ok = true;
    });
    cp.stdout.on("data", (b) => {
      try {
        read(b);
      } catch {
        cp.kill();
      }
    });
    cp.stderr.resume();
    cp.stdin.on("error", () => {});
    cp.on("error", () => resolve(false));
    cp.on("close", (code) => resolve(!code && ok));
    cp.stdin.end(Buffer.alloc(1920 * 1080 * 3));
  });
}
function install(ipc, win, app) {
  let current, available;
  function stop() {
    const old = current;
    current = null;
    old?.cp.kill();
  }
  function handle(name, fn) {
    ipc.handle(name, (e, m) => {
      if (
        e.sender !== win.webContents ||
        e.senderFrame !== win.webContents.mainFrame
      )
        throw Error("Unavailable");
      return fn(m);
    });
  }
  handle(
    "encoders",
    () =>
      (available ??= (async () => {
        // Chromium already uses the Mac's own video encoder.
        if (process.platform === "darwin") return [];
        const results = [];
        for (const driver of Object.keys(drivers)) {
          for (const codec of ["h264", "av1"])
            if (await probe(driver, codec)) results.push({ driver, codec });
        }
        return results;
      })()),
  );
  handle("encodeStart", (p) => {
    const cmd = args(p);
    stop();
    const cp = spawn(binary, cmd, { windowsHide: true });
    const size = p.w * p.h * (["NV12", "I420"].includes(p.format) ? 1.5 : 4);
    const job = (current = { cp, size, id: p.id });
    function emit(msg) {
      if (current === job && !win.isDestroyed())
        win.webContents.send("packet", { id: job.id, ...msg });
    }
    function failed() {
      if (current === job) {
        emit({ failed: true });
        stop();
      }
    }
    const read = parser(emit);
    cp.stdout.on("data", (b) => {
      try {
        read(b);
      } catch {
        failed();
      }
    });
    cp.stderr.on("data", (b) =>
      console.warn("Video encoder:", b.toString().slice(-300)),
    );
    cp.once("error", failed);
    cp.once("close", failed);
    cp.stdin.on("error", failed);
  });
  handle(
    "encodeFrame",
    ({ id, bytes }) =>
      new Promise((resolve) => {
        const j = current;
        if (
          j?.id !== id ||
          !j ||
          !(bytes instanceof Uint8Array) ||
          bytes.length !== j.size ||
          j.cp.stdin.writableLength > j.size * 2
        )
          return resolve(false);
        j.cp.stdin.write(bytes, (e) => resolve(!e));
      }),
  );
  handle("encodeStop", (id) => {
    if (current?.id === id) stop();
  });
  win.webContents.on("did-start-loading", stop);
  win.on("closed", stop);
}
module.exports = { install, parser, args };
