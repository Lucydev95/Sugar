"use strict";
// Probe WebRTC, which can expose different accelerators than file playback.
const target = { width: 1920, height: 1080, framerate: 60, bitrate: 30000000 };
const modes = RTCRtpReceiver.getCapabilities("video").codecs;
function key(c) {
  return c.mimeType + " " + (c.sdpFmtpLine || "");
}
async function probe(c, method) {
  const video = {
    ...target,
    contentType: c.mimeType,
    sdpFmtpLine: c.sdpFmtpLine,
  };
  try {
    const x = await navigator.mediaCapabilities[method]({
      type: "webrtc",
      video,
    });
    return !!(x.supported && x.powerEfficient);
  } catch {
    return false;
  }
}
const acceleration = Promise.race([
  Promise.all(
    modes
      .filter((c) => /^video\/(H264|VP8|VP9|AV1|H265)$/i.test(c.mimeType))
      .map(async (c) => {
        const [encode, decode] = await Promise.all([
          probe(c, "encodingInfo"),
          probe(c, "decodingInfo"),
        ]);
        return [key(c), { encode, decode }];
      }),
  ).then((rows) => Object.fromEntries(rows)),
  new Promise((resolve) => setTimeout(() => resolve({}), 1200)),
]);
function rank(c, local, remote) {
  const a = local[key(c)] || {},
    b = remote?.[key(c)] || {};
  // Prefer a complete hardware path. Use packetized H.264 as software fallback.
  const hw = (a.encode === true) + (b.encode === true);
  const pair =
    (a.encode === true && b.decode === true) +
    (b.encode === true && a.decode === true);
  const fallback =
    { "video/H264": 40, "video/VP8": 30, "video/VP9": 20, "video/AV1": 10 }[
      c.mimeType
    ] || 0;
  return (
    pair * 300 +
    hw * 100 +
    fallback +
    Number(c.sdpFmtpLine?.includes("packetization-mode=1") || false)
  );
}
function preferVideo(pc, local, remote) {
  const order = [...modes].sort(
    (a, b) => rank(b, local, remote) - rank(a, local, remote),
  );
  for (const t of pc.getTransceivers())
    if (t.receiver.track.kind === "video") {
      try {
        t.setCodecPreferences(order);
      } catch (e) {
        console.warn("Default video codecs", e.message);
      }
    }
}
async function configure(sender, hosted) {
  const profile = activeProfile;
  const p = sender.getParameters();
  p.degradationPreference =
    profile.priority === "motion"
      ? "maintain-framerate"
      : "maintain-resolution";
  for (const e of p.encodings) {
    e.maxFramerate = profile.fps;
    e.scaleResolutionDownBy = 1;
    e.maxBitrate =
      (hosted ? Math.min(profile.mbps, HOSTED_MBPS) : profile.mbps) * 1000000;
  }
  await sender.setParameters(p);
}
function statusText({ width, height, fps }) {
  return width && height
    ? tr("{0}×{1} · {2} fps", width, height, fps.toFixed(1))
    : tr("Waiting for video");
}
function playback(peer) {
  const fig = el("figure"),
    v = el("video"),
    caption = el("figcaption", peer.user.name);
  peer.player = v;
  fig.dataset.speaker = peer.user.id;
  v.autoplay = true;
  v.muted = true;
  v.playsInline = true;
  v.srcObject = new MediaStream([peer.video]);
  v.onclick = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : fig
          .requestFullscreen()
          .catch(() =>
            notice(tr("Full screen unavailable. Try maximizing the window.")),
          );
  fig.append(v, caption);
  const close = button(fig, "", () => peer.watch(false), "x");
  close.title = tr("Stop watching");
  close.className = "tileClose";
  addPip(fig, v);
  tileControls(fig, peer);
  popouts.tile(fig, peer);
  $("streams").append(fig);
  $("streams").hidden = false;
  // Count frames actually submitted for presentation. Do not equate decoded
  // frames, capture settings or the display refresh rate with viewer FPS.
  let last, latest, callback;
  function frame(now, m) {
    if (!last) last = { time: now, count: m.presentedFrames };
    if (m.presentedFrames < latest)
      last = { time: now, count: m.presentedFrames };
    latest = m.presentedFrames;
    callback = v.requestVideoFrameCallback(frame);
  }
  callback = v.requestVideoFrameCallback(frame);
  const tick = setInterval(() => {
    if (!last) return;
    const time = performance.now(),
      dt = time - last.time;
    if (dt < 1500) return;
    const stats = {
      dropped: v.getVideoPlaybackQuality().droppedVideoFrames,
      width: v.videoWidth,
      height: v.videoHeight,
      fps: Math.round(((latest - last.count) * 10000) / dt) / 10,
    };
    last = { time, count: latest };
    caption.textContent = peer.user.name + " · " + statusText(stats);
    peer.control({ type: "quality", stream: peer.remoteStream, ...stats });
  }, 2000);
  return () => {
    v.cancelVideoFrameCallback(callback);
    clearInterval(tick);
    peer.player = null;
    if (document.pictureInPictureElement === v)
      document.exitPictureInPicture().catch(() => {});
    v.srcObject = null;
    fig.remove();
    $("streams").hidden = !$("streams").childElementCount;
  };
}
// Inspect the negotiated codec and the active encoder, since Chromium can
// fall back to software even when a hardware device was advertised.
async function diagnostics() {
  await Promise.all(
    [...peers.values()]
      .filter((p) => p.requested)
      .map(async (p) => {
        try {
          if (p.native) {
            p.info = hardwareStatus;
            return;
          }
          const report = await p.pc
            .getTransceivers()
            .find((t) => t.receiver.track.kind === "video")
            .sender.getStats();
          for (const s of report.values()) {
            if (
              s.type !== "outbound-rtp" ||
              s.kind !== "video" ||
              !s.framesEncoded
            )
              continue;
            const codec =
              report.get(s.codecId)?.mimeType?.split("/")[1] || tr("Video");
            const impl = s.encoderImplementation || "";
            const limit = s.qualityLimitationReason;
            p.info = [
              codec,
              impl,
              s.framesPerSecond != null
                ? tr("{0} fps encoded", s.framesPerSecond)
                : "",
              limit && limit !== "none"
                ? tr("Limited by {0}", tr.said(limit))
                : "",
            ]
              .filter(Boolean)
              .join(" · ");
          }
        } catch {}
      }),
  );
  streamPanel();
}
function streamPanel() {
  const panel = $("live");
  panel.querySelector(".streamInfo")?.remove();
  if (display) {
    const summary = el("div", null, "streamInfo");
    summary.append(
      el(
        "b",
        tr(
          "Sharing {0}{1}",
          activeProfile.name,
          display.getAudioTracks().length ? tr(" · Audio on") : "",
        ),
      ),
    );
    if (hardwareStatus) summary.append(el("small", hardwareStatus));
    const watching = [...peers.values()].filter((p) => p.requested);
    if (!watching.length)
      summary.append(el("small", tr("Waiting for viewers")));
    for (const p of watching) {
      const q = p.report;
      const line = el(
        "small",
        p.user.name +
          " · " +
          (q && performance.now() - q.time < 6500
            ? statusText(q)
            : tr("Waiting for playback data")),
      );
      if (
        q &&
        (q.height < activeProfile.size || q.fps < activeProfile.fps - 0.05)
      )
        line.className = "below";
      line.title = p.info || tr("Measuring playback");
      summary.append(line);
      if (!p.native && p.info) summary.append(el("small", p.info));
    }
    panel.prepend(summary);
  }
  streamCards();
  invitePanel(panel);
  if (typeof performancePanel === "function") performancePanel(panel);
  panel.hidden = !panel.childElementCount;
}
