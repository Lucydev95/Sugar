"use strict";
// One encoder per share. Peers that cannot decode it stay on the WebRTC video track.
const vendorNames = {
  cpu: tr("WebCodecs · software preferred"),
  gpu: tr("WebCodecs · GPU preferred"),
  nvenc: "NVIDIA NVENC",
  amf: "AMD AMF",
  qsv: "Intel Quick Sync",
};
const codecNames = { h264: "H.264", av1: "AV1" };
let probeCache,
  job,
  tried = new Set(),
  hardwareStatus = "",
  // The size of real frames, which track settings can be late to report.
  seenSize = null,
  resizeTimer;
const probeVideo = () => (probeCache ??= api.encoders().catch(() => []));
// Supply frames directly to Chromium where supported. This avoids copying
// every uncompressed pixel through IPC. Explicit driver modes use FFmpeg.
function sourceSize(track) {
  const s = seenSize?.track === track ? seenSize : track.getSettings();
  return { width: s.width & ~1, height: s.height & ~1 };
}
async function directCandidates(profile, track, software = false) {
  if (profile.encoder !== "auto" || typeof VideoEncoder === "undefined")
    return [];
  const { width, height } = sourceSize(track);
  const out = [];
  for (const codec of ["h264", "av1"]) {
    if (software && codec !== "h264") continue;
    const level =
      profile.fps > 60
        ? height > 1440
          ? "3c"
          : "34"
        : height > 1440
          ? "34"
          : height > 1080
            ? "33"
            : "2a";
    const config = {
      width,
      height,
      codec:
        codec === "h264"
          ? "avc1.4200" + level
          : height > 1080
            ? "av01.0.13M.08"
            : "av01.0.09M.08",
      framerate: profile.fps,
      bitrate: profile.mbps * 1e6,
      hardwareAcceleration: software ? "prefer-software" : "prefer-hardware",
      latencyMode: "realtime",
      ...(codec === "h264" ? { avc: { format: "avc" } } : {}),
    };
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported)
        out.push({ driver: software ? "cpu" : "gpu", codec, config });
    } catch {}
  }
  return out;
}
function directStart(j) {
  const encoder = (j.encoder = new VideoEncoder({
    error: () => failEncoder(j),
    output: (chunk, meta) => {
      if (job !== j) return;
      if (meta?.decoderConfig?.description)
        j.description = new Uint8Array(meta.decoderConfig.description);
      const key = chunk.type === "key";
      if (j.codec === "h264" && key && !j.description) return failEncoder(j);
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      sendPacket({
        id: j.id,
        data,
        key,
        config: key && j.codec === "h264" ? j.description : null,
      });
    },
  }));
  encoder.configure(j.config);
}
function choices(list, profile, receivers) {
  const eligible = list.filter(
    (c) =>
      (profile.encoder === "auto" || profile.encoder === c.driver) &&
      (profile.codec === "auto" || profile.codec === c.codec) &&
      !tried.has(c.driver + c.codec),
  );
  function score(c) {
    let total = { cpu: 0, gpu: 40, nvenc: 30, amf: 20, qsv: 10 }[c.driver];
    for (const p of receivers) {
      const level = p.caps?.[c.codec];
      if (level)
        total +=
          1000 +
          (level === 2 ? 100 : 0) +
          (c.codec === "av1" && level === 2 ? 5 : c.codec === "h264" ? 2 : 0);
    }
    return total;
  }
  return eligible
    .filter((c) => receivers.some((p) => p.caps?.[c.codec]))
    .sort((a, b) => score(b) - score(a));
}
async function decodeCaps() {
  const caps = {};
  if (
    typeof VideoDecoder === "undefined" ||
    typeof MediaStreamTrackGenerator === "undefined"
  )
    return caps;
  for (const [name, codec] of [
    ["av1", "av01.0.09M.08"],
    ["h264", "avc1.64002a"],
  ]) {
    try {
      const cfg = { codec, codedWidth: 1920, codedHeight: 1080 };
      if (!(await VideoDecoder.isConfigSupported(cfg)).supported) continue;
      caps[name] = 1;
      const result = await navigator.mediaCapabilities.decodingInfo({
        type: "file",
        video: {
          contentType: 'video/mp4; codecs="' + codec + '"',
          width: 1920,
          height: 1080,
          bitrate: 30000000,
          framerate: 60,
        },
      });
      if (result.supported && result.powerEfficient && result.smooth)
        caps[name] = 2;
    } catch {}
  }
  return caps;
}
const decoderCaps = decodeCaps();
function newWire(p) {
  const wire = p.pc.createDataChannel("sugar-video-v1", {
    negotiated: true,
    id: 1000,
    ordered: true,
  });
  wire.binaryType = "arraybuffer";
  wire.onopen = syncEncoder;
  wire.onmessage = (e) => {
    if (p.watching && p.ticket && e.data instanceof ArrayBuffer)
      receivePacket(p, e.data);
  };
  wire.onclose = () => {
    releaseReceiver(p);
    endNative(p);
    syncEncoder();
  };
  return wire;
}
function startWatch(p, active) {
  releaseReceiver(p);
  p.ticket = 0;
  if (active && p.wire?.readyState === "open") {
    p.ticket = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
    const ticket = p.ticket;
    decoderCaps.then((caps) => {
      if (p.ticket === ticket && p.watching)
        p.control({ type: "videoCaps", stream: p.remoteStream, ticket, caps });
    });
  }
}
function handleVideo(p, m) {
  if (
    m.type === "standard" &&
    m.ticket === p.ticket &&
    m.stream === p.remoteStream
  )
    releaseReceiver(p);
  if (!p.requested || !display || m.stream !== display.id) return;
  if (
    m.type === "videoCaps" &&
    Number.isInteger(m.ticket) &&
    m.ticket > 0 &&
    m.ticket <= 4294967295
  ) {
    p.destination = m.ticket;
    p.caps = {};
    for (const name of ["h264", "av1"])
      if ([1, 2].includes(m.caps?.[name])) p.caps[name] = m.caps[name];
    syncEncoder();
  }
  if (m.ticket !== p.destination || !p.destination) return;
  if (m.type === "decoded" && p.sending && !p.native) {
    p.native = true;
    p.update();
  }
  if (m.type === "rejectVideo") endNative(p);
}
function endNative(p) {
  if (p.sending)
    p.control({ type: "standard", stream: display?.id, ticket: p.destination });
  const changed = p.native;
  p.native = p.sending = false;
  p.caps = null;
  p.destination = 0;
  p.info = "";
  if (changed && p.pc.signalingState !== "closed") p.update();
}
function resetEncoder() {
  tried.clear();
  clearTimeout(resizeTimer);
  resizeTimer = null;
  hardwareStatus = "";
  const old = job;
  job = null;
  if (old) {
    if (old.encoder?.state === "configured") old.encoder.close();
    clearInterval(old.timer);
    old.reader?.cancel().catch(() => {});
    api.encodeStop(old.id).catch(() => {});
  }
}
function standardVideo() {
  for (const p of peers.values())
    if (p.sending) {
      p.control({
        type: "standard",
        stream: display?.id,
        ticket: p.destination,
      });
      p.native = p.sending = false;
      p.info = "";
      p.update();
    }
}
// Viewers read the picture size once, so a new size needs a new start. They
// watch the standard video until the size has settled.
function resized(j, width, height) {
  if (j !== job) return;
  const failures = new Set(tried);
  standardVideo();
  resetEncoder();
  tried = failures;
  seenSize = { track: screenTrack(), width, height };
  hardwareStatus = tr("Source resized · restarting");
  resizeTimer = setTimeout(() => {
    resizeTimer = null;
    syncEncoder();
  }, 600);
}
function failEncoder(j) {
  if (j !== job) return;
  const failures = new Set(tried);
  failures.add(j.driver + j.codec);
  standardVideo();
  resetEncoder();
  tried = failures;
  hardwareStatus = tr("Encoder unavailable · WebRTC fallback");
  syncEncoder();
}
function targets() {
  return [...peers.values()].filter(
    (p) =>
      p.requested &&
      p.caps &&
      p.destination &&
      p.wire?.readyState === "open" &&
      p.dc?.readyState === "open",
  );
}
async function syncEncoder() {
  const current = display;
  if (!current || !activeProfile || activeProfile.encoder === "webrtc") return;
  let viewers = targets();
  if (!viewers.length) {
    if (job) resetEncoder();
    return;
  }
  if (job || resizeTimer) return;
  // Viewers refuse direct video outside these limits. Look again later.
  const { width, height } = sourceSize(screenTrack());
  if (
    width &&
    height &&
    (Math.min(width, height) < 64 ||
      Math.max(width, height) > 4096 ||
      width * height > 4096 * 2160)
  ) {
    seenSize = null;
    hardwareStatus = tr("WebRTC automatic");
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      syncEncoder();
    }, 2000);
    return;
  }
  if (typeof MediaStreamTrackProcessor === "undefined") return;
  const direct = await directCandidates(activeProfile, screenTrack());
  let available = direct;
  if (current !== display || job) return;
  if (!choices(available, activeProfile, viewers).length)
    available = await probeVideo();
  if (current !== display || job) return;
  if (!choices(available, activeProfile, viewers).length)
    available = await directCandidates(activeProfile, screenTrack(), true);
  if (current !== display || job || !(viewers = targets()).length) return;
  const first = choices(available, activeProfile, viewers)[0];
  if (!first) {
    hardwareStatus =
      activeProfile.encoder === "auto" && activeProfile.codec === "auto"
        ? tr("WebRTC automatic")
        : tr("Requested combination unavailable · WebRTC fallback");
    streamPanel();
    return;
  }
  const j = (job = {
    ...first,
    id: crypto.randomUUID(),
    frames: 0,
    stamp: performance.now(),
    pending: 0,
    submitted: 0,
    last: 0,
  });
  hardwareStatus = tr(
    "{0} · {1} · starting",
    vendorNames[j.driver],
    codecNames[j.codec],
  );
  try {
    if (j.config) directStart(j);
    j.reader = new MediaStreamTrackProcessor({
      track: screenTrack(),
      maxBufferSize: 2,
    }).readable.getReader();
    j.timer = setInterval(() => {
      if (job !== j) return;
      const now = performance.now();
      if (
        j.submitted - j.last > Math.max(30, activeProfile.fps / 2) ||
        (j.pending && now - j.lastWrite > 4000)
      ) {
        failEncoder(j);
        return;
      }
      try {
        tune(j, activeProfile.mbps, j.peak || 0);
      } catch {
        return failEncoder(j);
      }
      j.peak = 0;
      const fps = (j.frames * 1000) / (now - j.stamp);
      hardwareStatus = tr(
        "{0} · {1} · {2} fps encoded",
        vendorNames[j.driver],
        codecNames[j.codec],
        fps.toFixed(1),
      );
      j.stamp = now;
      j.frames = 0;
      streamPanel();
      for (const p of targets())
        if (p.sending && !p.native && now - p.sending > 5000) endNative(p);
      if (!targets().some((p) => p.caps[j.codec])) {
        resetEncoder();
        syncEncoder();
      }
    }, 2000);
    while (job === j) {
      const { value: f, done } = await j.reader.read();
      if (done) {
        failEncoder(j);
        break;
      }
      try {
        if (j.pending >= 2 || job !== j) continue;
        if (j.encoder) {
          if (j.encoder.encodeQueueSize > 3) {
            if (performance.now() - j.lastWrite > 1500) failEncoder(j);
            continue;
          }
          j.w = j.config.width;
          j.h = j.config.height;
          if (j.w !== (f.displayWidth & ~1) || j.h !== (f.displayHeight & ~1)) {
            resized(j, f.displayWidth, f.displayHeight);
            continue;
          }
          j.encoder.encode(f, {
            keyFrame: j.forceKey || j.submitted % activeProfile.fps === 0,
          });
          j.forceKey = false;
          j.submitted++;
          j.lastWrite = performance.now();
          continue;
        }
        const rect = {
          ...f.visibleRect.toJSON(),
          width: f.visibleRect.width & ~1,
          height: f.visibleRect.height & ~1,
        };
        const format = f.format || "RGBX";
        const copy = f.format ? { rect } : { rect, format };
        if (!j.w) {
          j.w = rect.width;
          j.h = rect.height;
          j.format = format;
          await api.encodeStart({
            id: j.id,
            driver: j.driver,
            codec: j.codec,
            format,
            w: j.w,
            h: j.h,
            fps: activeProfile.fps,
            mbps: activeProfile.mbps,
          });
        }
        if (j.w !== rect.width || j.h !== rect.height) {
          resized(j, f.displayWidth, f.displayHeight);
          continue;
        }
        if (j.format !== format) throw Error(tr("Source format changed"));
        const bytes = new Uint8Array(f.allocationSize(copy));
        await f.copyTo(bytes, copy);
        if (job !== j) break;
        j.pending++;
        j.submitted++;
        j.lastWrite = performance.now();
        api.encodeFrame({ id: j.id, bytes }).then(
          (ok) => {
            j.pending--;
            if (!ok) failEncoder(j);
          },
          () => failEncoder(j),
        );
      } finally {
        f.close();
      }
    }
  } catch (e) {
    console.warn("Hardware encoding", e.message);
    failEncoder(j);
  }
}
api.onPacket(sendPacket);
function sendPacket({ id, key, data, config, failed }) {
  const j = job;
  if (!j || j.id !== id) return;
  if (failed) return failEncoder(j);
  j.frames++;
  j.last++;
  for (const p of targets()) {
    if (!p.caps[j.codec] || (!p.sending && !key)) continue;
    j.peak = Math.max(j.peak || 0, p.wire.bufferedAmount);
    if (p.wire.bufferedAmount > activeProfile.mbps * 40000) {
      endNative(p);
      continue;
    }
    if (!p.sending) p.sending = performance.now();
    const cfg = config?.length || 0,
      total = cfg + data.length;
    if (cfg > 65535 || total > 4194304) {
      endNative(p);
      continue;
    }
    const frame = new Uint8Array(total);
    if (cfg) frame.set(config);
    frame.set(data, cfg);
    try {
      for (let off = 0; off < total; off += 16000) {
        const part = frame.subarray(off, off + 16000),
          packet = new Uint8Array(19 + part.length),
          v = new DataView(packet.buffer);
        v.setUint32(0, p.destination);
        v.setUint8(4, (key ? 1 : 0) | (j.codec === "av1" ? 2 : 0));
        v.setUint16(5, cfg);
        v.setUint32(7, total);
        v.setUint32(11, off);
        v.setUint16(15, j.w);
        v.setUint16(17, j.h);
        packet.set(part, 19);
        p.wire.send(packet);
      }
    } catch {
      endNative(p);
    }
  }
}
function releaseReceiver(p) {
  p.assembly = null;
  const r = p.receiverJob;
  p.receiverJob = null;
  if (!r) return;
  clearInterval(r.timer);
  if (r.decoder?.state === "configured") r.decoder.close();
  r.writer.abort().catch(() => {});
  r.track.stop();
  if (p.player && p.video) p.player.srcObject = new MediaStream([p.video]);
}
function rejectVideo(p) {
  p.control({ type: "rejectVideo", ticket: p.ticket, stream: p.remoteStream });
  p.ticket = 0;
  releaseReceiver(p);
}
function receivePacket(p, buf) {
  if (buf.byteLength <= 19 || buf.byteLength > 16019) return;
  const v = new DataView(buf);
  if (v.getUint32(0) !== p.ticket) return;
  const flags = v.getUint8(4),
    cfg = v.getUint16(5),
    total = v.getUint32(7),
    off = v.getUint32(11),
    w = v.getUint16(15),
    h = v.getUint16(17);
  if (
    !total ||
    total > 4194304 ||
    cfg >= total ||
    w > 4096 ||
    h > 4096 ||
    w * h > 4096 * 2160 ||
    w < 64 ||
    h < 64
  )
    return rejectVideo(p);
  if (!off) p.assembly = { data: new Uint8Array(total), offset: 0 };
  const a = p.assembly;
  if (
    !a ||
    off !== a.offset ||
    total !== a.data.length ||
    off + buf.byteLength - 19 > total
  )
    return rejectVideo(p);
  a.data.set(new Uint8Array(buf, 19), off);
  a.offset += buf.byteLength - 19;
  if (a.offset < total) return;
  p.assembly = null;
  const key = !!(flags & 1),
    av1 = !!(flags & 2);
  try {
    if (!p.receiverJob) {
      if (!key) return;
      if (!av1 && cfg < 4) throw Error();
      const track = new MediaStreamTrackGenerator({ kind: "video" });
      const r = (p.receiverJob = {
        track,
        writer: track.writable.getWriter(),
        time: performance.now(),
      });
      const fail = () => {
        if (p.receiverJob === r) rejectVideo(p);
      };
      r.decoder = new VideoDecoder({
        error: fail,
        output: (f) => {
          if (p.receiverJob !== r || !p.watching) {
            f.close();
            return;
          }
          if (!r.ready && p.player) {
            p.player.srcObject = new MediaStream([track]);
            r.ready = true;
            p.control({
              type: "decoded",
              ticket: p.ticket,
              stream: p.remoteStream,
            });
          }
          r.time = performance.now();
          if (r.writer.desiredSize <= 0) {
            f.close();
            return;
          }
          r.writer
            .write(f)
            .catch(fail)
            .finally(() => f.close());
        },
      });
      r.timer = setInterval(() => {
        if (performance.now() - r.time > 5000) fail();
      }, 1500);
      const codec = av1
        ? h > 1080
          ? "av01.0.13M.08"
          : "av01.0.09M.08"
        : "avc1." +
          Array.from(a.data.subarray(1, 4), (n) =>
            n.toString(16).padStart(2, "0"),
          ).join("");
      r.decoderName = "WebCodecs " + (av1 ? "AV1" : "H.264");
      r.decoder.configure({
        codec,
        codedWidth: w,
        codedHeight: h,
        optimizeForLatency: true,
        ...(av1 ? {} : { description: a.data.slice(0, cfg) }),
      });
    }
    const dec = p.receiverJob.decoder;
    if (dec.decodeQueueSize > 12) throw Error();
    dec.decode(
      new EncodedVideoChunk({
        type: key ? "key" : "delta",
        timestamp: Math.round(performance.now() * 1000),
        data: a.data.subarray(cfg),
      }),
    );
  } catch {
    rejectVideo(p);
  }
}
