"use strict";
// Values the bundled encoder accepts, see encoder.js.
const performanceCaps = { size: 1080, fps: 30, mbps: 15 };
const paceSteps = [30, 24, 20];
const paceEvery = 4000;
const performanceOn = (profile) =>
  !!(profile?.performanceMode ?? prefs.performanceMode);

// Applying it twice gives the same profile, so callers don't need to coordinate.
function streamProfile(draft) {
  if (!performanceOn(draft)) return draft;
  const next = { ...draft, performanceMode: true };
  for (const [key, cap] of Object.entries(performanceCaps))
    next[key] = Math.min(draft[key], cap);
  return next;
}

/* Frame rate pacing */
function paceStart() {
  return { level: 0, hot: 0, calm: 0, need: 8, age: 0 };
}
// A game without a frame limit keeps the GPU busy on purpose. Step down after
// 3 busy readings, wait much longer to step up, and double that wait whenever
// stepping up made the GPU busy again.
function paceNext(state, load, levels) {
  if (!Number.isFinite(load)) return { ...state, hot: 0, calm: 0 };
  const next = { ...state, age: state.age + 1 };
  next.hot = load >= 95 ? state.hot + 1 : 0;
  next.calm = load <= 80 ? state.calm + 1 : 0;
  if (next.hot >= 3) {
    next.hot = 0;
    if (state.level < levels - 1) {
      next.level++;
      if (state.raised)
        next.need = next.age <= 15 ? Math.min(64, state.need * 2) : 8;
      next.raised = false;
      next.age = 0;
    }
  } else if (next.calm >= state.need && state.level > 0) {
    next.level--;
    next.calm = next.age = 0;
    next.raised = true;
  }
  return next;
}
function paceRates(fps) {
  return [fps, ...paceSteps.filter((n) => n < fps)];
}
function busiest(m) {
  const known = [m?.load, m?.enc].filter(Number.isFinite);
  return known.length ? Math.max(...known) : null;
}
let pace = null;
function startPace(stream) {
  const p = (pace = {
    stream,
    base: activeProfile.fps,
    state: paceStart(),
    load: undefined,
    missing: 0,
  });
  document.documentElement.classList.add("saving");
  p.timer = setInterval(() => readPace(p), paceEvery);
}
function stopPace() {
  if (!pace) return;
  clearInterval(pace.timer);
  pace = null;
  document.documentElement.classList.remove("saving");
}
async function readPace(p) {
  if (p.busy) return;
  p.busy = true;
  try {
    const load = busiest(await api.metrics().catch(() => null));
    if (pace !== p || display !== p.stream) return;
    p.load = load;
    p.missing = load === null ? p.missing + 1 : 0;
    // Without a supported GPU reading there is nothing to react to.
    if (p.missing >= 3) clearInterval(p.timer);
    const rates = paceRates(p.base),
      next = paceNext(p.state, load, rates.length);
    if (next.level !== p.state.level) await setRate(p, rates[next.level]);
    p.state = next;
    if (pace === p) streamPanel();
  } catch (e) {
    console.warn("Performance mode", e.message);
  } finally {
    p.busy = false;
  }
}
async function setRate(p, fps) {
  const height = activeProfile.size,
    width = Math.round((height * 16) / 9);
  await screenTrack().applyConstraints({
    width: { ideal: width, max: width },
    height: { ideal: height, max: height },
    frameRate: { ideal: fps, max: fps },
  });
  if (pace !== p || display !== p.stream) return;
  activeProfile.fps = fps;
  // FFmpeg takes its rate at start. Restarting it would interrupt the video,
  // and it handles fewer frames per second without a new rate.
  if (job?.encoder?.state === "configured") {
    job.config.framerate = fps;
    job.encoder.configure(job.config);
    job.forceKey = true;
  }
  for (const peer of peers.values())
    for (const t of peer.pc.getTransceivers())
      if (t.sender.track && t.sender.track === screenTrack())
        await configure(t.sender, peer.hosted).catch(() => {});
}

/* HDR correction */
// Chromium hands over 8-bit frames, so highlights above the SDR range are
// already lost. This curve only restores black level, contrast and color.
const hdrAmount = (strength) =>
  Math.min(100, Math.max(0, Number(strength) || 0)) / 100;
function hdrCurve(strength) {
  const s = hdrAmount(strength);
  return {
    black: 0.05 * s,
    gamma: 1 + 0.35 * s,
    contrast: 0.4 * s,
    saturation: 1 + 0.35 * s,
  };
}
const clamp01 = (n) => Math.min(1, Math.max(0, n));
function correctLevel(x, { black, gamma, contrast }) {
  const v = clamp01((x - black) / (1 - black)) ** gamma;
  return v + (v * v * (3 - 2 * v) - v) * contrast;
}
// Mirrored by hdrShader. performance-test.js compares the two.
function correctColor(rgb, strength) {
  const curve = hdrCurve(strength),
    c = rgb.map((x) => correctLevel(x, curve)),
    luma = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return c.map((x) => clamp01(luma + (x - luma) * curve.saturation));
}
// Draws NV12: brightness rows first, then half as many color rows. WebRTC tags
// RGB frames as full range, and some viewers lose the tag and see wrong
// contrast. Limited range BT.709 is what a direct capture sends.
const hdrShader = `#version 300 es
precision highp float;
uniform sampler2D image;
uniform vec4 curve;
uniform float rows;
out vec4 result;
vec3 correct(vec2 at) {
  vec3 v = texture(image, at / vec2(textureSize(image, 0))).rgb;
  v = clamp((v - curve.x) / (1.0 - curve.x), 0.0, 1.0);
  v = pow(v, vec3(curve.y));
  v += (v * v * (3.0 - 2.0 * v) - v) * curve.z;
  float luma = dot(v, vec3(0.2126, 0.7152, 0.0722));
  return clamp(luma + (v - luma) * curve.w, 0.0, 1.0);
}
float bright(vec2 at) {
  return (16.0 + 219.0 * dot(correct(at), vec3(0.2126, 0.7152, 0.0722))) / 255.0;
}
vec2 tint(vec2 at) {
  vec3 c = correct(at);
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return (128.0 + 224.0 * vec2((c.b - luma) / 1.8556, (c.r - luma) / 1.5748)) / 255.0;
}
void main() {
  vec2 p = floor(gl_FragCoord.xy);
  float x = p.x * 4.0;
  if (p.y < rows) {
    float y = p.y + 0.5;
    result = vec4(bright(vec2(x + 0.5, y)), bright(vec2(x + 1.5, y)),
      bright(vec2(x + 2.5, y)), bright(vec2(x + 3.5, y)));
  } else {
    float y = (p.y - rows) * 2.0 + 1.0;
    result = vec4(tint(vec2(x + 1.0, y)), tint(vec2(x + 3.0, y)));
  }
}`;
const hdrVertex = `#version 300 es
in vec2 corner;
void main() {
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
function hdrPainter() {
  const canvas = new OffscreenCanvas(16, 16),
    gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
    });
  if (!gl) throw Error(tr("WebGL unavailable"));
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, hdrVertex],
    [gl.FRAGMENT_SHADER, hdrShader],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(tr("Correction shader unavailable"));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [key, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, key, value);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, gl.createBuffer());
  const curveAt = gl.getUniformLocation(program, "curve"),
    rowsAt = gl.getUniformLocation(program, "rows");
  // Wait without blocking the page while the GPU is busy with the game.
  async function finished() {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0),
      start = performance.now();
    gl.flush();
    try {
      while (true) {
        if (gl.isContextLost()) throw Error(tr("Graphics context lost"));
        const state = gl.clientWaitSync(sync, 0, 0);
        if ([gl.ALREADY_SIGNALED, gl.CONDITION_SATISFIED].includes(state))
          return;
        if (state === gl.WAIT_FAILED || performance.now() - start > 2000)
          throw Error(tr("Graphics timeout"));
        await new Promise((r) => setTimeout(r, 1));
      }
    } finally {
      gl.deleteSync(sync);
    }
  }
  return {
    async paint(frame, strength) {
      const w = frame.displayWidth & ~1,
        h = frame.displayHeight & ~1,
        across = Math.ceil(w / 4),
        down = (h * 3) / 2,
        { black, gamma, contrast, saturation } = hdrCurve(strength);
      if (canvas.width !== across || canvas.height !== down) {
        canvas.width = across;
        canvas.height = down;
        gl.viewport(0, 0, across, down);
      }
      const size = across * down * 4;
      gl.bufferData(gl.PIXEL_PACK_BUFFER, size, gl.STREAM_READ);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        frame,
      );
      gl.uniform4f(curveAt, black, gamma, contrast, saturation);
      gl.uniform1f(rowsAt, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, across, down, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      await finished();
      const data = new Uint8Array(size),
        stride = across * 4;
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data);
      return new VideoFrame(data, {
        format: "NV12",
        codedWidth: w,
        codedHeight: h,
        layout: [
          { offset: 0, stride },
          { offset: stride * h, stride },
        ],
        timestamp: frame.timestamp,
        duration: frame.duration ?? undefined,
        colorSpace: {
          primaries: "bt709",
          transfer: "bt709",
          matrix: "bt709",
          fullRange: false,
        },
        transfer: [data.buffer],
      });
    },
    close() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
let correction = null;
async function wantsCorrection(draft) {
  if (draft.hdrMode === "on") return true;
  if (draft.hdrMode !== "auto") return false;
  return (await api.captureColor().catch(() => null))?.correct === true;
}
async function processCapture(stream, draft = prefs) {
  if (!draft.hdrMode || draft.hdrMode === "off") return stream;
  if (!(await wantsCorrection(draft))) return stream;
  try {
    return correctStream(stream, draft.hdrStrength);
  } catch (e) {
    console.warn("HDR correction", e.message);
    notice(tr("HDR correction unavailable. Sharing without it."));
    return stream;
  }
}
function correctStream(stream, strength) {
  const source = stream.getVideoTracks()[0],
    painter = hdrPainter();
  let track, reader, writer;
  try {
    track = new MediaStreamTrackGenerator({ kind: "video" });
    writer = track.writable.getWriter();
    reader = new MediaStreamTrackProcessor({
      track: source,
      maxBufferSize: 1,
    }).readable.getReader();
  } catch (e) {
    painter.close();
    throw e;
  }
  const j = { source, track, reader, writer, painter, strength, last: null };
  const stopTrack = track.stop.bind(track);
  j.end = () => {
    if (j.ended) return;
    j.ended = true;
    clearInterval(j.timer);
    reader.cancel().catch(() => {});
    writer.abort().catch(() => {});
    stopTrack();
    source.stop();
    j.last?.close();
    j.last = null;
    painter.close();
    if (correction === j) correction = null;
  };
  // Callers treat this like the captured track, so capture details and
  // constraints go to the real one.
  Object.assign(track, {
    stop: j.end,
    getSettings: () => ({
      ...source.getSettings(),
      ...(j.width ? { width: j.width, height: j.height } : {}),
    }),
    getConstraints: () => source.getConstraints(),
    getCapabilities: () => source.getCapabilities(),
    applyConstraints: (c) => source.applyConstraints(c),
  });
  j.sourceEnded = () => {
    if (j.ended) return;
    j.end();
    track.dispatchEvent(new Event("ended"));
  };
  source.addEventListener("ended", j.sourceEnded);
  // A still screen sends no frames. Repeat the last one for late viewers.
  j.timer = setInterval(() => {
    if (!j.last || performance.now() - j.sent < 900) return;
    const f = new VideoFrame(j.last, {
      timestamp: j.stamp + Math.round((performance.now() - j.sent) * 1000),
    });
    sendCorrected(j, f);
  }, 500);
  correction = j;
  void pumpCorrection(j);
  return new MediaStream([track, ...stream.getAudioTracks()]);
}
async function pumpCorrection(j) {
  try {
    while (!j.ended) {
      const { value: frame, done } = await j.reader.read();
      if (done) break;
      try {
        // Drop instead of queueing when the encoder can't keep up.
        if (!j.ended && j.writer.desiredSize > 0) await correctFrame(j, frame);
      } finally {
        frame.close();
      }
    }
  } catch (e) {
    if (!j.ended) console.warn("HDR correction", e.message);
  }
  j.sourceEnded();
}
async function correctFrame(j, frame) {
  let out;
  if (!j.failed)
    try {
      out = await j.painter.paint(frame, j.strength);
    } catch (e) {
      if (j.ended) return;
      j.failed = true;
      console.warn("HDR correction", e.message);
      notice(tr("HDR correction stopped. Sharing continues without it."));
    }
  if (j.ended) return out?.close();
  out ??= frame.clone();
  j.width = out.displayWidth;
  j.height = out.displayHeight;
  j.preview?.(frame, out);
  j.last?.close();
  j.last = out.clone();
  sendCorrected(j, out);
}
function sendCorrected(j, frame) {
  // Keep time moving forward after a repeated frame.
  if (frame.timestamp <= j.stamp) return frame.close();
  j.stamp = frame.timestamp;
  j.sent = performance.now();
  j.writer
    .write(frame)
    .catch(() => {})
    .finally(() => frame.close());
}

/* Controls */
function performanceFields(root, model) {
  toggle(root, "performanceMode", tr("GPU performance mode"), model);
  root.append(
    el(
      "small",
      tr(
        "Leaves more of the GPU for your game. Streams at up to 1080p, 30 fps and 15 Mbps, and drops as low as 20 fps while the GPU is full.",
      ),
    ),
  );
  const row = group(root);
  selectField(
    row,
    "hdrMode",
    tr("HDR correction"),
    [
      ["auto", tr("Auto · older Windows HDR capture")],
      ["on", tr("On")],
      ["off", tr("Off")],
    ],
    model,
  );
  slider(row, "hdrStrength", tr("Correction strength"), 100, model);
  root.append(
    el(
      "small",
      tr(
        "Fixes washed-out colors when you share an HDR monitor. Newer Windows versions convert HDR themselves. Choose On if viewers still see gray colors.",
      ),
    ),
  );
}
function hdrDialog() {
  const j = correction;
  if (!j) return;
  const c = modal(tr("HDR correction"));
  $("modal").className = "wide";
  const row = group(c, "hdrCompare"),
    sides = [tr("Before"), tr("After")].map((name) => {
      const fig = el("figure"),
        canvas = el("canvas");
      canvas.width = 480;
      canvas.height = 270;
      fig.append(canvas, el("figcaption", name));
      row.append(fig);
      return canvas.getContext("2d");
    });
  const model = { liveStrength: j.strength };
  slider(c, "liveStrength", tr("Correction strength"), 100, model, () => {
    j.strength = prefs.hdrStrength = model.liveStrength;
    if (activeProfile) activeProfile.hdrStrength = j.strength;
  });
  c.append(
    el(
      "small",
      tr("Changes apply right away. The preview follows screen updates."),
    ),
  );
  let drawn = 0;
  j.preview = (...frames) => {
    const now = performance.now();
    if (now - drawn < 250) return;
    drawn = now;
    frames.forEach((f, i) => sides[i].drawImage(f, 0, 0, 480, 270));
  };
  cleanup = () => {
    j.preview = null;
    remember();
  };
}
// Called whenever the stream panel is drawn, which includes every start and stop.
function performancePanel(panel) {
  if (pace && display !== pace.stream) stopPace();
  if (!display) return;
  if (!pace && activeProfile?.performanceMode) startPace(display);
  const info = panel.querySelector(".streamInfo");
  if (!info) return;
  if (pace) {
    const slower = activeProfile.fps < pace.base;
    info.append(
      el(
        "small",
        tr(
          "Performance mode · {0} fps{1}{2}",
          activeProfile.fps,
          slower ? tr(" · lowered from {0} for your game", pace.base) : "",
          pace.load === null
            ? tr(" · GPU load unavailable, frame rate stays fixed")
            : Number.isFinite(pace.load)
              ? tr(" · GPU {0}%", Math.round(pace.load))
              : "",
        ),
      ),
    );
  }
  if (correction && screenTrack() === correction.track && !correction.failed) {
    const b = button(info, tr("HDR correction · Adjust"), hdrDialog);
    b.id = "hdrAdjust";
  }
}
