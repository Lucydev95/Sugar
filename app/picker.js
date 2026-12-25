"use strict";
let activeProfile;
$("share").onclick = () => (display ? stopShare() : openPicker());
async function openPicker(kind = "screen") {
  const session = me,
    c = modal(tr("Share your screen")),
    draft = { ...prefs, shareAudio: "" };
  $("modal").className = "wide";
  let selected,
    all = [],
    loading = false,
    blocked = false,
    dead = false;
  cleanup = () => {
    dead = true;
  };
  const tabs = group(c, "tabs");
  const monitors = button(
    tabs,
    tr("Monitors"),
    () => switchTo("screen"),
    "monitor",
  );
  const windows = button(
    tabs,
    tr("Games & windows"),
    () => switchTo("window"),
    "gamepad-2",
  );
  const row = group(c, "find");
  const search = el("input");
  search.type = "search";
  search.placeholder = tr("Filter by title");
  row.append(search);
  const refresh = button(row, tr("Refresh"), load, "refresh-cw");
  const help = el("small");
  const grid = group(c, "grid sources");
  c.append(help);
  quality(c, draft);
  const sound = selectField(
    c,
    "shareAudio",
    tr("Stream audio"),
    [["", tr("Off · video only")]],
    draft,
  );
  if (api.sharesSound)
    sound.add(
      new Option(
        tr("All computer audio · includes calls and alerts"),
        "system",
      ),
    );
  if (api.sharesSound)
    sound.add(
      new Option(
        api.mac
          ? tr("Only the app of the selected window")
          : tr("Selected window process only · Windows 11"),
        "process",
      ),
    );
  else
    api
      .audioApps()
      .then((items) => {
        for (const x of items)
          sound.add(new Option(tr("App · {0}", x.name), "app:" + x.id));
      })
      .catch(() => {});
  const warning = el("small", "", "info");
  const invited = inviteChooser(c);
  const start = button(c, tr("Select a source"), begin, "monitor-up");
  start.id = "begin";
  start.className = "primary";
  c.insertBefore(warning, start);
  function audioHint() {
    warning.textContent =
      draft.shareAudio === "system"
        ? tr(
            "All system sounds will be shared, including other apps and voice calls.",
          )
        : draft.shareAudio === "process"
          ? tr("Select a game window. Audio includes its entire process tree.")
          : draft.shareAudio.startsWith("app:")
            ? tr("Only this playing application stream is shared.")
            : draft.shareAudio
              ? tr(
                  "This separate audio input stays live even when your voice mic is muted.",
                )
              : tr(
                  "Everyone on this server can watch. Audio stays off unless selected.",
                );
    if (prefs.sharePreviews)
      warning.textContent += tr(
        " Members see a small preview before they join.",
      );
  }
  audioHint();
  sound.addEventListener("change", audioHint);
  devices
    .enumerateDevices()
    .then((list) => {
      for (const [i, d] of audioInputs(list, "audioinput").entries())
        sound.add(
          new Option(
            tr("Input · {0}", d.label || tr("Device {0}", i + 1)),
            d.deviceId,
          ),
        );
    })
    .catch(() => {});
  function show() {
    grid.replaceChildren();
    start.disabled = true;
    selected = null;
    label("begin", tr("Select a source"), "monitor-up");
    monitors.classList.toggle("selected", kind === "screen");
    windows.classList.toggle("selected", kind === "window");
    search.hidden = kind === "screen";
    help.textContent =
      kind === "window"
        ? tr(
            "Open the game in windowed or borderless mode. Keep it visible and refresh the list.",
          )
        : tr(
            "A monitor shares everything visible on it, including notifications.",
          );
    if (loading) {
      grid.append(el("small", tr("Looking for sources…")));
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
        label("begin", tr("Share {0}", s.name), "monitor-up");
      });
      if (gameTitle(s)) b.append(el("small", tr("Detected game")));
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
    if (!all.length && blocked) return askScreen();
    if (!grid.children.length)
      grid.append(
        el(
          "small",
          search.value
            ? tr("No matching windows.")
            : kind === "window"
              ? tr("No windows available. Try Refresh or share the monitor.")
              : tr(
                  "No monitors available. Check screen recording permissions.",
                ),
        ),
      );
  }
  // A Mac shows no windows before the person allows it in its settings.
  function askScreen() {
    const box = group(grid, "screenAccess");
    box.append(
      el(
        "small",
        tr(
          "macOS has to allow this first. Turn on SugarChat under Screen & System Audio Recording, then restart Sugar.",
        ),
      ),
    );
    button(
      box,
      tr("Open System Settings"),
      () => api.openPrivacy("screen").catch(() => {}),
      "settings",
    );
    button(box, tr("Restart Sugar"), () => api.reopen(), "refresh-cw");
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
      blocked = !all.length && !(await api.screenAllowed());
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
      if (!id) throw Error(tr("Choose a game window"));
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
    // A Mac that may not record sound hands out a track that already ended.
    if (
      draft.shareAudio &&
      !stream.getAudioTracks().some((t) => t.readyState === "live")
    )
      throw Error(tr("No stream audio"));
    track.contentHint = draft.priority === "game" ? "motion" : draft.priority;
    await track.applyConstraints(video);
    if (session !== me || track.readyState !== "live")
      throw Error(tr("Capture ended"));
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
          notice(tr("Stream audio disconnected. Video is still live."));
          updateMedia();
        }
      };
    const actual = track.getSettings();
    if (actual.height < height || actual.frameRate < fps - 0.1)
      notice(tr("Source below your target. Check viewer playback stats."));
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
        ? api.mac
          ? tr(
              "Could not share with audio. Allow SugarChat in System Settings, under Privacy & Security and Screen & System Audio Recording, or choose video only.",
            )
          : tr(
              "Could not share with audio. Check the input or choose video only.",
            )
        : tr(
            "Capture unavailable. Check the window and screen recording permissions.",
          ),
    );
    return false;
  } finally {
    $("share").disabled = false;
  }
}
