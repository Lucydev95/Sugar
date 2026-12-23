"use strict";
let relay = null;
// Everything for other members goes through the host, so that only the host sees
// this computer's address. A relay that is required already does the same.
const hidesIp = () => prefs.hideIp && !host && !relay?.only;
// Highest stream bitrate through the host. The settings text names it too.
const HOSTED_MBPS = 8;
// A description without any network address in it.
const withoutAddresses = ({ type, sdp }) => ({
  type,
  sdp: sdp
    .split("\n")
    .filter((line) => !/candidate/i.test(line))
    .map((line) =>
      line
        .replace(/^c=.*/, "c=IN IP4 0.0.0.0")
        .replace(/^a=rtcp:.*/, "a=rtcp:9 IN IP4 0.0.0.0")
        .replace(/^(m=\S+) [1-9]\d*/, "$1 9"),
    )
    .join("\r\n")
    .replace(/\r+\n/g, "\r\n"),
});
function iceConfig(hide = false) {
  // Asking a STUN server for a public address makes no sense while hiding it.
  if (hide)
    return {
      iceServers: [],
      iceTransportPolicy: "all",
      bundlePolicy: "max-bundle",
    };
  const iceServers = [{ urls: "stun:stun.l.google.com:19302" }];
  if (relay) iceServers.push(relay.server);
  return {
    iceServers,
    iceTransportPolicy: relay?.only ? "relay" : "all",
    // One set of addresses instead of one per track keeps setup traffic small.
    bundlePolicy: "max-bundle",
  };
}
function storeUpdates(c) {
  const info = el("small", "The Microsoft Store keeps Sugar up to date.");
  api.version().then((v) => {
    info.textContent = "Installed · " + v + " · " + info.textContent;
  });
  c.append(info);
  button(
    c,
    "Open Microsoft Store",
    () => api.openPage("store"),
    "external-link",
  );
}
function ownUpdates(c, model) {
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
}
function networkSettings(c, model) {
  toggle(c, "hideIp", "Hide my IP from other members", model);
  c.append(
    el(
      "small",
      "Your calls, camera, streams, private messages and files then go through the host's PC. The host still sees your IP address. This adds some delay and uses the host's internet, so your streams are limited to 8 Mbps. It starts the next time you join a server. It can't hide you on servers you host, or while you host for someone else, because members connect to your PC then.",
    ),
  );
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
      "Optional. Use your own TURN service. Credentials stay in memory until you quit. Rejoin to apply. If you require the relay, it carries your traffic instead of the host. Without relay-only mode, Sugar can route media through the room if direct connections fail.",
    ),
  );
  if (klipy.key) {
    toggle(c, "klipy", "GIF search and GIFs from KLIPY", model);
    c.append(
      el(
        "small",
        "KLIPY is an outside company. While this is on, it gets your GIF searches and your IP address.",
      ),
    );
  }
  if (api.store) storeUpdates(c);
  else ownUpdates(c, model);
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
  if (text) noticeSeen(text);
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
  if (typeof api !== "undefined" && api.store) return;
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
  connectionTools(root);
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
        const now = await linkQuality.sample(p),
          { vals } = now;
        const card = el("section");
        cards.push(card);
        card.append(el("b", p.user.name + " · " + p.pc.connectionState));
        if (now.pair) {
          const grade = { good: "Good", fair: "Fair", poor: "Weak" }[now.level];
          const speed = (n) => (n === null ? "…" : n.toFixed(2));
          card.append(
            el(
              "p",
              ({ host: "Via host", turn: "TURN", direct: "Direct" }[now.path] ||
                "Connecting") +
                " · " +
                (grade || "Measuring") +
                " · RTT " +
                (now.rtt === null ? "…" : Math.round(now.rtt) + " ms") +
                " · Loss, last 5 s " +
                (now.loss === null ? "n/a" : (now.loss * 100).toFixed(1) + "%"),
            ),
            el(
              "p",
              "↑ " + speed(now.up) + " Mbps   ↓ " + speed(now.down) + " Mbps",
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
