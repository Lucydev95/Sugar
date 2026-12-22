"use strict";
let relay = null;
function iceConfig() {
  const iceServers = [{ urls: "stun:stun.l.google.com:19302" }];
  if (relay) iceServers.push(relay.server);
  return {
    iceServers,
    iceTransportPolicy: relay?.only ? "relay" : "all",
    // One set of addresses instead of one per track keeps setup traffic small.
    bundlePolicy: "max-bundle",
  };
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
    api.windows
      ? "Install downloaded updates when Sugar quits"
      : "Install and restart automatically outside rooms",
    model,
  );
  c.append(
    el(
      "small",
      "Source · Lucydev95/Sugar on GitHub. Requires both checks and downloads. Linux asks for system approval and restarts after installation. Automatic restarts wait until you leave the room.",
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
let installingLinux = false,
  deferredLinux = null,
  checkingUpdate = false;
function offerLinux(version, format, info) {
  const b = $("update");
  const auto = () => prefs.autoCheck && prefs.autoDownload && prefs.autoInstall;
  const title = "Install " + version + " · " + format + " & restart";
  b.title = "Install the verified package and restart Sugar";
  b.textContent = title;
  const show = (text) => {
    if (info?.isConnected) info.textContent = text;
    b.textContent = text;
  };
  // The new version is installed but failed its test. Offer the old one again.
  async function putBack() {
    b.disabled = true;
    show("Putting the previous version back · Approve the Linux prompt");
    let result;
    try {
      result = await api.restoreUpdate();
    } catch {}
    b.disabled = false;
    if (result === "rolledBack") return void (await restored());
    show("Previous version not restored · Retry");
  }
  async function restored() {
    b.hidden = true;
    if (info?.isConnected) info.textContent = "Previous version restored.";
    info?.parentElement?.querySelector(".installActions")?.remove();
    await updateNotice();
  }
  let action;
  async function apply(automatic = false) {
    if (installingLinux || b.disabled) return;
    deferredLinux = null;
    b.disabled = true;
    if (action) action.disabled = true;
    let result;
    try {
      show("Downloading and verifying " + format + "…");
      if (!(await api.stageUpdate(version))) {
        if (!automatic || auto()) show("Update unavailable · Check again");
        return;
      }
      if (automatic && !auto()) return;
      if (
        automatic &&
        (me ||
          $("start").disabled ||
          $("modal").open ||
          $("url").value ||
          document.activeElement?.matches("input,textarea"))
      ) {
        show(title);
        deferredLinux = () => apply(true);
        return;
      }
      if (!automatic && !me && $("start").disabled) {
        show("Connecting · Retry update later");
        return;
      }
      installingLinux = true;
      show("Installing " + format + " · Approve the Linux prompt");
      result = await api.installLinux(version);
      if (result === "hidden") {
        show(title);
        deferredLinux = () => apply(true);
        return;
      }
      if (result === "restarting") {
        show("Restarting Sugar…");
        return;
      }
      if (result === "rolledBack") return await restored();
      if (result === "broken") {
        info?.parentElement?.querySelector(".installActions")?.remove();
        show(version + " did not start in a test · Put the old version back");
        notice("Keep Sugar open until the old version is back.");
        b.onclick = putBack;
        return;
      }
      const reason =
        {
          cancelled: "Approval cancelled",
          denied: "Approval denied or no Linux authentication agent",
          unavailable:
            "Install pkexec and " +
            (format === "RPM" ? "DNF" : "APT") +
            " or use Download only",
          unchanged: "New version not installed",
          invalid: "Package verification failed",
          restartFailed: "Check the installed version and reopen Sugar",
        }[result] || "Package installation failed";
      show(reason + " · Retry");
    } catch (e) {
      show(
        noSpace(e)
          ? "Not enough disk space · Retry"
          : "Update failed · Retry or use Download only",
      );
    } finally {
      if (result !== "restarting") {
        installingLinux = false;
        b.disabled = false;
        if (action) action.disabled = false;
      }
    }
  }
  function manual() {
    if (!me) return apply();
    const root = modal("Install and restart Sugar?");
    root.append(
      el(
        "p",
        host
          ? "Restarting stops this hosted server and disconnects everyone."
          : "Restarting disconnects you from the room and stops sharing.",
      ),
    );
    button(root, "Install and restart", () => {
      $("modal").close();
      apply();
    });
    button(root, "Later", () => $("modal").close());
  }
  b.onclick = manual;
  if (info?.isConnected) {
    const root = info.parentElement;
    root.querySelector(".installActions")?.remove();
    const actions = el("div", null, "installActions");
    root.append(actions);
    action = button(actions, "Install and restart", manual, "refresh-cw");
    button(actions, "Download only", async () => {
      try {
        info.textContent = (await api.download(version))
          ? "Verified package saved to Downloads."
          : "Updater busy. Try again.";
      } catch (e) {
        info.textContent = noSpace(e)
          ? "Not enough disk space for the download."
          : "Download failed. Check Downloads or retry.";
      }
    });
  } else if (prefs.autoCheck && prefs.autoDownload) {
    if (prefs.autoInstall) return apply(true);
    return api
      .download(version)
      .catch(() => notice("Download failed. Retry in Network & updates."));
  }
}
const noSpace = (e) => /disk space/.test(e?.message);
// One sentence about an update that was undone, shown once.
async function updateNotice() {
  const text = await api.updateNotice().catch(() => "");
  if (text) notice(text);
}
function resumeLinuxUpdate() {
  if (
    !deferredLinux ||
    me ||
    $("modal").open ||
    $("start").disabled ||
    $("url").value ||
    document.activeElement?.matches("input,textarea")
  )
    return;
  deferredLinux();
}
let queuedCheck;
async function checkRelease(info) {
  if (checkingUpdate) {
    if (info) {
      queuedCheck = info;
      info.textContent = "Finishing the current check…";
    }
    return;
  }
  if (installingLinux || $("update").disabled) {
    if (info) info.textContent = "Update in progress. Please wait.";
    return;
  }
  checkingUpdate = true;
  info?.parentElement?.querySelector(".installActions")?.remove();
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
    const version = await api.updates(!!info);
    if (info)
      info.textContent = version
        ? "Update available · " + version + " · " + format
        : "Up to date · " + (await api.version()) + " · " + format;
    const b = $("update");
    deferredLinux = null;
    b.hidden = !version;
    if (!version) return;
    if (format === "RPM" || format === "DEB")
      return await offerLinux(version, format, info);
    b.textContent = "Download " + version + " · " + format;
    b.onclick = async () => {
      b.disabled = true;
      notice("Downloading and verifying…");
      try {
        if (await api.download(version))
          notice("Verified. Open the installer from Downloads.");
      } catch (e) {
        notice(
          noSpace(e)
            ? "Not enough disk space for the download."
            : "Download failed. Check Downloads for an existing file or retry.",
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
        } catch (e) {
          notice(
            noSpace(e)
              ? "Not enough disk space for the update."
              : "Automatic update failed. Retry in Network & updates.",
          );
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
  } finally {
    checkingUpdate = false;
    const next = queuedCheck;
    queuedCheck = null;
    if (next?.isConnected) void checkRelease(next);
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
    deferredLinux = null;
    api.cancelUpdate();
    $("update").hidden = true;
  } else checkRelease();
}
if (typeof window !== "undefined") {
  window.addEventListener("focus", () => setTimeout(resumeLinuxUpdate, 500));
  document.addEventListener("focusout", () =>
    setTimeout(resumeLinuxUpdate, 500),
  );
  $("modal").addEventListener("close", () =>
    setTimeout(resumeLinuxUpdate, 500),
  );
}
if (typeof window !== "undefined") updateNotice();
if (prefs.autoCheck) checkRelease();
if (typeof window !== "undefined")
  window.setInterval(
    () => {
      if (prefs.autoCheck) checkRelease();
    },
    6 * 3600 * 1000,
  );
