"use strict";
let relay = null;
function iceConfig() {
  const iceServers = [{ urls: "stun:stun.l.google.com:19302" }];
  if (relay) iceServers.push(relay.server);
  return { iceServers, iceTransportPolicy: relay?.only ? "relay" : "all" };
}
function networkSettings(c, model) {
  const url = el("input"),
    user = el("input"),
    pass = el("input");
  for (const [field, title, value] of [
    [url, "TURN URL", relay?.server.urls],
    [user, "Username", relay?.server.username],
    [pass, "Password", relay?.server.credential],
  ]) {
    const label = el("label", title);
    label.append(field);
    c.append(label);
    field.value = value || "";
    field.autocomplete = "off";
  }
  url.id = "relayURL";
  url.placeholder = "turns:relay.example.org:5349";
  pass.type = "password";
  const state = { relayOnly: !!relay?.only };
  toggle(c, "relayOnly", "Require relay for media and direct chat", state);
  c.append(
    el(
      "small",
      "Optional. Use your own TURN service. Credentials stay in memory until you quit. Rejoin to apply. Without relay-only mode, Sugar can route media through the room if direct connections fail.",
    ),
  );
  toggle(c, "autoCheck", "Check GitHub at startup and every 6 hours", model);
  toggle(
    c,
    "autoDownload",
    "Automatically download verified stable releases",
    model,
  );
  toggle(
    c,
    "autoInstall",
    "Install downloaded updates when Sugar quits",
    model,
  );
  c.append(
    el(
      "small",
      "Source · Lucydev95/Sugar on GitHub. Requires both checks and downloads. Linux may ask for administrator approval. Closing a hosted room alone never installs an update.",
    ),
  );
  const info = el("small");
  Promise.all([api.version(), api.installerFormat()]).then(([v, format]) => {
    if (!info.textContent)
      info.textContent =
        "Installed · " + v + " · " + (format || "Unknown package format");
  });
  c.append(info);
  button(c, "Check for updates", () => checkRelease(info), "refresh-cw");
  return () => {
    const urls = url.value.trim();
    if (!urls && !state.relayOnly) return null;
    if (
      !/^turns?:[a-z0-9.-]+(:\d{1,5})?(\?transport=(udp|tcp))?$/i.test(urls) ||
      !user.value ||
      !pass.value
    )
      throw Error("Enter a valid TURN URL, username and password.");
    const server = { urls, username: user.value, credential: pass.value };
    const test = new RTCPeerConnection({ iceServers: [server] });
    test.close();
    return { server, only: state.relayOnly };
  };
}
async function checkRelease(info) {
  try {
    if (info) info.textContent = "Checking GitHub…";
    const format = await api.installerFormat();
    if (!format) {
      $("update").hidden = true;
      if (info)
        info.textContent =
          "Unknown package format. Choose the correct installer on GitHub.";
      return;
    }
    const version = await api.updates();
    if (info)
      info.textContent = version
        ? "Update available · " + version + " · " + format
        : "Up to date · " + (await api.version()) + " · " + format;
    const b = $("update");
    b.hidden = !version;
    if (!version) return;
    b.textContent = "Download " + version + " · " + format;
    b.onclick = async () => {
      b.disabled = true;
      notice("Downloading and verifying…");
      try {
        if (await api.download(version))
          notice("Verified. Open the installer from Downloads.");
      } catch {
        notice(
          "Download failed. Check Downloads for an existing file or retry.",
        );
      } finally {
        b.disabled = false;
      }
    };
    if (!info && prefs.autoCheck && prefs.autoDownload) {
      if (prefs.autoInstall) {
        try {
          if (await api.stageUpdate(version)) {
            b.textContent = "Update " + version + " · " + format + " · on exit";
            b.onclick = async () => {
              await api.cancelUpdate();
              b.hidden = true;
              notice("Update postponed. Change automatic updates in Settings.");
            };
            b.title = "Click to postpone until the next check";
          }
        } catch {
          notice("Automatic update failed. Retry in Network & updates.");
        }
      } else b.click();
    }
    if (info && info.isConnected) {
      const action = button(
        info.parentElement,
        "Download verified " + format,
        () => b.click(),
        "refresh-cw",
      );
      action.disabled = false;
    }
  } catch {
    if (info) info.textContent = "Could not reach GitHub. Try again later.";
  }
}
function tune(j, mbps, backlog) {
  if (!j.encoder || !activeProfile.adaptive) return;
  const ceiling = mbps * 1e6,
    rate = j.config.bitrate;
  const next =
    backlog > rate / 100
      ? Math.max(1500000, Math.floor(rate * 0.72))
      : backlog < rate / 1000
        ? Math.min(ceiling, Math.ceil(rate * 1.1))
        : rate;
  if (next !== rate) {
    j.config.bitrate = next;
    j.encoder.configure(j.config);
    j.forceKey = true;
  }
}
const percent = (v) =>
  Number.isFinite(v) ? Math.round(v) + "%" : "unavailable";
$("health").onclick = () => {
  const root = modal("Live performance");
  $("modal").className = "wide";
  const header = el("p", "Measuring…"),
    rows = group(root, "telemetry");
  root.prepend(header);
  let busy = false;
  async function refresh() {
    if (busy || !header.isConnected) return;
    busy = true;
    try {
      const metrics = await api.metrics();
      header.textContent =
        "App CPU " +
        percent(metrics.cpu) +
        "   ·   GPU " +
        percent(metrics.load) +
        "   ·   Video encode " +
        percent(metrics.enc);
      const cards = [];
      if (display)
        cards.push(
          el(
            "b",
            (hardwareStatus || "WebRTC") +
              " · " +
              (
                (job?.config?.bitrate || activeProfile.mbps * 1e6) / 1e6
              ).toFixed(1) +
              " Mbps target",
          ),
        );
      for (const p of peers.values()) {
        const stats = await p.pc.getStats(),
          vals = [...stats.values()];
        const pair = vals.find(
          (v) =>
            v.type === "candidate-pair" &&
            v.state === "succeeded" &&
            v.nominated,
        );
        const card = el("section");
        cards.push(card);
        card.append(el("b", p.user.name + " · " + p.pc.connectionState));
        if (pair) {
          const prev = p.lastNet;
          p.lastNet = pair;
          const speed = (k) =>
            prev && pair.id === prev.id && pair.timestamp > prev.timestamp
              ? (
                  ((pair[k] - prev[k]) * 0.008) /
                  (pair.timestamp - prev.timestamp)
                ).toFixed(2)
              : "…";
          const remote = stats.get(pair.remoteCandidateId);
          const viaHost =
            p.route &&
            remote?.port === p.route.port &&
            remote.address === p.route.address;
          const relayPath = [
            pair.localCandidateId,
            pair.remoteCandidateId,
          ].some((id) => stats.get(id)?.candidateType === "relay");
          const ms = pair.currentRoundTripTime * 1000;
          const rtp = vals.filter((v) => v.type === "inbound-rtp"),
            lost = rtp.reduce((s, v) => s + Math.max(0, v.packetsLost || 0), 0),
            count = rtp.reduce((s, v) => s + (v.packetsReceived || 0), 0);
          const loss = count ? lost / (lost + count) : null;
          const grade = !Number.isFinite(ms)
            ? "Measuring"
            : ms > 200 || loss > 0.04
              ? "Poor"
              : ms > 90 || loss > 0.01
                ? "Fair"
                : "Good";
          card.append(
            el(
              "p",
              (viaHost ? "Via host" : relayPath ? "TURN" : "Direct") +
                " · " +
                grade +
                " · RTT " +
                (Number.isFinite(ms) ? Math.round(ms) + " ms" : "…") +
                " · RTP loss " +
                (loss === null ? "n/a" : (loss * 100).toFixed(2) + "%"),
            ),
            el(
              "p",
              "↑ " +
                speed("bytesSent") +
                " Mbps   ↓ " +
                speed("bytesReceived") +
                " Mbps",
            ),
          );
        }
        if (p.requested)
          card.append(
            el("p", p.info || "Measuring encoder"),
            el(
              "p",
              "Viewer · " +
                (p.report && performance.now() - p.report.time < 6500
                  ? statusText(p.report) +
                    (p.report.dropped != null
                      ? " · " + p.report.dropped + " frames dropped"
                      : "")
                  : "Waiting"),
            ),
          );
        if (p.player) {
          const inbound = vals.find(
            (v) =>
              v.type === "inbound-rtp" &&
              v.kind === "video" &&
              (!v.trackIdentifier || v.trackIdentifier === p.video?.id),
          );
          card.append(
            el(
              "p",
              p.player.parentNode.querySelector("figcaption").textContent,
            ),
            el(
              "p",
              "Decoder · " +
                (p.receiverJob?.decoderName ||
                  inbound?.decoderImplementation ||
                  "WebRTC") +
                " · " +
                p.player.getVideoPlaybackQuality().droppedVideoFrames +
                " frames dropped",
            ),
          );
        }
      }
      rows.replaceChildren(
        ...(cards.length ? cards : [el("p", "Waiting for a peer to join.")]),
      );
    } catch {
    } finally {
      busy = false;
    }
  }
  refresh();
  const t = setInterval(refresh, 1500);
  cleanup = () => clearInterval(t);
};
function updatePolicy() {
  if (!prefs.autoCheck || !prefs.autoDownload || !prefs.autoInstall) {
    api.cancelUpdate();
    $("update").hidden = true;
  } else checkRelease();
}
if (prefs.autoCheck) checkRelease();
if (typeof window !== "undefined")
  window.setInterval(
    () => {
      if (prefs.autoCheck) checkRelease();
    },
    6 * 3600 * 1000,
  );
