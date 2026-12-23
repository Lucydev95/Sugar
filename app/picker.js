"use strict";
let activeProfile;
$("share").onclick = () => (display ? stopShare() : openPicker());
async function openPicker(kind = "screen") {
  const session = me,
    c = modal("Share your screen"),
    draft = { ...prefs, shareAudio: "" };
  $("modal").className = "wide";
  let selected,
    all = [],
    loading = false,
    dead = false;
  cleanup = () => {
    dead = true;
  };
  const tabs = group(c, "tabs");
  const monitors = button(
    tabs,
    "Monitors",
    () => switchTo("screen"),
    "monitor",
  );
  const windows = button(
    tabs,
    "Games & windows",
    () => switchTo("window"),
    "gamepad-2",
  );
  const row = group(c, "find");
  const search = el("input");
  search.type = "search";
  search.placeholder = "Filter by title";
  row.append(search);
  const refresh = button(row, "Refresh", load, "refresh-cw");
  const help = el("small");
  const grid = group(c, "grid sources");
  c.append(help);
  quality(c, draft);
  const sound = selectField(
    c,
    "shareAudio",
    "Stream audio",
    [["", "Off · video only"]],
    draft,
  );
  if (api.windows)
    sound.add(
      new Option("All computer audio · includes calls and alerts", "system"),
    );
  if (api.windows)
    sound.add(
      new Option("Selected window process only · Windows 11", "process"),
    );
  else
    api
      .audioApps()
      .then((items) => {
        for (const x of items)
          sound.add(new Option("App · " + x.name, "app:" + x.id));
      })
      .catch(() => {});
  const warning = el("small", "", "info");
  const invited = inviteChooser(c);
  const start = button(c, "Select a source", begin, "monitor-up");
  start.id = "begin";
  start.className = "primary";
  c.insertBefore(warning, start);
  function audioHint() {
    warning.textContent =
      draft.shareAudio === "system"
        ? "All system sounds will be shared, including other apps and voice calls."
        : draft.shareAudio === "process"
          ? "Select a game window. Audio includes its entire process tree."
          : draft.shareAudio.startsWith("app:")
            ? "Only this playing application stream is shared."
            : draft.shareAudio
              ? "This separate audio input stays live even when your voice mic is muted."
              : "Everyone on this server can watch. Audio stays off unless selected.";
    if (prefs.sharePreviews)
      warning.textContent += " Members see a small preview before they join.";
  }
  audioHint();
  sound.addEventListener("change", audioHint);
  devices
    .enumerateDevices()
    .then((list) => {
      for (const [i, d] of audioInputs(list, "audioinput").entries())
        sound.add(
          new Option("Input · " + (d.label || "Device " + (i + 1)), d.deviceId),
        );
    })
    .catch(() => {});
  function show() {
    grid.replaceChildren();
    start.disabled = true;
    selected = null;
    label("begin", "Select a source", "monitor-up");
    monitors.classList.toggle("selected", kind === "screen");
    windows.classList.toggle("selected", kind === "window");
    search.hidden = kind === "screen";
    help.textContent =
      kind === "window"
        ? "Open the game in windowed or borderless mode. Keep it visible and refresh the list."
        : "A monitor shares everything visible on it, including notifications.";
    if (loading) {
      grid.append(el("small", "Looking for sources…"));
      return;
    }
    for (const s of all.filter(
      (s) =>
        s.id.startsWith(kind + ":") &&
        s.name.toLowerCase().includes(search.value.toLowerCase()),
    )) {
      const b = button(grid, s.name, () => {
        selected = s;
        for (const child of grid.children)
          child.setAttribute("aria-pressed", String(child === b));
        start.disabled = false;
        label("begin", "Share " + s.name, "monitor-up");
      });
      if (gameTitle(s)) b.append(el("small", "Detected game"));
      b.title = s.name;
      b.dataset.source = s.id;
      b.setAttribute("aria-pressed", "false");
      if (s.thumb) {
        const img = el("img");
        img.src = s.thumb;
        img.alt = "";
        b.prepend(img);
      }
    }
    if (!grid.children.length)
      grid.append(
        el(
          "small",
          search.value
            ? "No matching windows."
            : kind === "window"
              ? "No windows available. Try Refresh or share the monitor."
              : "No monitors available. Check screen recording permissions.",
        ),
      );
  }
  function switchTo(value) {
    kind = value;
    search.value = "";
    show();
  }
  search.oninput = show;
  async function load() {
    if (loading) return;
    loading = refresh.disabled = true;
    show();
    try {
      all = await api.sources();
      all.sort((a, b) => Number(gameTitle(b)) - Number(gameTitle(a)));
    } catch {
      all = [];
    }
    if (dead) return;
    loading = refresh.disabled = false;
    if (!all.some((x) => x.id.startsWith(kind + ":")) && all.length)
      kind = all[0].id.startsWith("window:") ? "window" : "screen";
    switchTo(kind);
  }
  function begin() {
    if (!selected || !me || dead) return;
    $("modal").close();
    invited();
    return startShare(selected, draft);
  }
  await load();
}

// Shared by the source picker and Go Live. Resolves to true once the share is live.
async function startShare(source, draft) {
  if (!me || display || $("share").disabled) return false;
  if (typeof streamProfile === "function") draft = streamProfile(draft);
  const session = me,
    system = draft.shareAudio === "system";
  $("share").disabled = true;
  let stream, extra;
  try {
    await api.select({ id: source.id, system });
    const height = draft.size,
      width = Math.round((height * 16) / 9),
      fps = draft.fps;
    const video = {
      width: { ideal: width, max: width },
      height: { ideal: height, max: height },
      frameRate: { ideal: fps, max: fps },
    };
    stream = await devices.getDisplayMedia({ video, audio: system });
    if (typeof processCapture === "function")
      stream = await processCapture(stream, draft);
    const track = stream.getVideoTracks()[0];
    if (!system)
      stream.getAudioTracks().forEach((t) => {
        t.stop();
        stream.removeTrack(t);
      });
    if (draft.shareAudio === "process" || draft.shareAudio.startsWith("app:")) {
      const id =
        draft.shareAudio === "process"
          ? /^window:(\d+)/.exec(source.id)?.[1]
          : draft.shareAudio.slice(4);
      if (!id) throw Error("Choose a game window");
      stream.addTrack(await startAppSound(id));
    } else if (draft.shareAudio && !system) {
      extra = await devices.getUserMedia({
        audio: {
          deviceId: { exact: draft.shareAudio },
          autoGainControl: false,
          noiseSuppression: false,
          echoCancellation: false,
        },
      });
      stream.addTrack(extra.getAudioTracks()[0]);
    }
    if (draft.shareAudio && !stream.getAudioTracks().length)
      throw Error("No stream audio");
    track.contentHint = draft.priority === "game" ? "motion" : draft.priority;
    await track.applyConstraints(video);
    if (session !== me || track.readyState !== "live")
      throw Error("Capture ended");
    activeProfile = { ...draft, name: source.name };
    // The direct encoder makes one stream for all viewers.
    if (hidesIp())
      activeProfile.mbps = Math.min(activeProfile.mbps, HOSTED_MBPS);
    display = stream;
    track.onended = () => {
      if (display === stream) stopShare();
    };
    for (const t of stream.getAudioTracks())
      t.onended = () => {
        if (display === stream) {
          stream.removeTrack(t);
          notice("Stream audio disconnected. Video is still live.");
          updateMedia();
        }
      };
    const actual = track.getSettings();
    if (actual.height < height || actual.frameRate < fps - 0.1)
      notice("Source below your target. Check viewer playback stats.");
    reportTimer = setInterval(diagnostics, 3000);
    updateMedia();
    return true;
  } catch (e) {
    endAppSound();
    console.warn("Capture", e.message);
    tracksOff(stream);
    tracksOff(extra);
    if (display === stream) stopShare();
    notice(
      draft.shareAudio
        ? "Could not share with audio. Check the input or choose video only."
        : "Capture unavailable. Check the window and screen recording permissions.",
    );
    return false;
  } finally {
    $("share").disabled = false;
  }
}
