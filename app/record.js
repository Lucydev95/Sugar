"use strict";
// Only the sharer's own display and its explicitly selected audio enter the recorder.
let request = null,
  permission = null;
const membership = () =>
  users
    .map((u) => u.id)
    .sort()
    .join(",");
function tell(id, record) {
  api.send({ type: "signal", to: id, data: { record } });
}
function recordingMenu(c) {
  c.append(
    el("h4", tr("Recording & instant replay")),
    el(
      "small",
      tr(
        "Only your own shared screen and its stream audio. Everyone must agree before capture. Changes in membership discard unsaved video. Replay keeps only the length you choose, in memory. Recordings save at 512 MiB. Files go to Videos/Sugar.",
      ),
    ),
  );
  clipOptions(c);
  if (!display) return c.append(el("p", tr("Share a screen or window first.")));
  if (request || permission)
    return c.append(el("p", tr("Use the consent bar above chat.")));
  for (const mode of ["Record", "Replay"])
    button(
      c,
      mode === "Record"
        ? tr("Request recording")
        : tr("Request instant replay"),
      () => ask(mode),
    ).id = "ask" + mode;
}
function consentBar() {
  const bar = $("consent");
  bar.replaceChildren();
  bar.hidden = !request && !permission;
  if (request) {
    const r = request;
    if (!r.live) {
      bar.append(
        el("b", tr("Waiting for consent · {0} remaining", r.pending.size)),
      );
    } else if (r.mode === "Replay") {
      bar.append(el("b", tr("● Replay enabled")));
      bar.append(el("span", tr("Last {0} seconds", r.seconds)));
      button(bar, tr("Save clip"), saveReplay).id = "saveReplay";
    } else {
      bar.append(el("b", tr("● Recording your share")));
      button(bar, tr("Stop & save"), () => finishRecording(true)).id =
        "saveRecording";
    }
    button(bar, r.live ? tr("Discard") : tr("Cancel"), () =>
      finishRecording(false),
    ).id = "cancelRecording";
  } else if (permission) {
    const p = permission;
    bar.append(
      el(
        "b",
        p.mode === "Replay"
          ? tr("{0} · Replay shared screen and stream audio?", p.name)
          : tr("{0} · Record shared screen and stream audio?", p.name),
      ),
    );
    if (p.seconds)
      bar.append(
        el(
          "span",
          tr(
            "Keeps the last {0} seconds.{1}",
            p.seconds,
            p.share ? tr(" Clips may be posted to this server.") : "",
          ),
        ),
      );
    if (!p.yes)
      button(bar, tr("Allow"), () => {
        p.yes = true;
        tell(p.from, { id: p.id, action: "yes", share: p.share });
        consentBar();
      }).id = "allowRecording";
    else bar.append(el("span", tr("Consent active")));
    button(bar, p.yes ? tr("Withdraw") : tr("Decline"), () => {
      tell(p.from, { id: p.id, action: "no" });
      permission = null;
      consentBar();
    }).id = "denyRecording";
  }
}
function ask(mode) {
  if (!display || request || permission || !users.some((u) => u.id === me))
    return;
  $("modal").close();
  const ids = users.map((u) => u.id).filter((id) => id !== me);
  const r = (request = {
    id: crypto.randomUUID(),
    mode,
    ids,
    pending: new Set(ids),
    roster: membership(),
    buffers: [],
    ...(mode === "Replay" && { seconds: clipLength(), share: true }),
  });
  for (const id of ids)
    tell(id, {
      action: "ask",
      id: r.id,
      mode,
      roster: r.roster,
      seconds: r.seconds,
      share: r.share,
    });
  r.timeout = setTimeout(() => {
    if (request === r) finishRecording(false);
  }, 45000);
  consentBar();
  beginRecording();
}
function recordingSignal(from, m) {
  if (
    !users.some((u) => u.id === from) ||
    from === me ||
    typeof m.id !== "string" ||
    m.id.length !== 36
  )
    return;
  if (m.action === "ask" && ["Record", "Replay"].includes(m.mode)) {
    if (request || permission || m.roster !== membership())
      return tell(from, { id: m.id, action: "no" });
    const seconds =
      m.mode === "Replay" &&
      Number.isInteger(m.seconds) &&
      m.seconds > 0 &&
      m.seconds <= 120
        ? m.seconds
        : null;
    permission = {
      id: m.id,
      from,
      mode: m.mode,
      seconds,
      share: !!seconds && m.share === true,
      roster: m.roster,
      name: users.find((u) => u.id === from).name,
    };
    consentBar();
  } else if (
    m.action === "end" &&
    permission?.from === from &&
    permission.id === m.id
  ) {
    permission = null;
    consentBar();
  } else if (request?.id === m.id && request.ids.includes(from)) {
    if (m.action === "no") {
      finishRecording(false);
      notice(tr("Consent declined or withdrawn. Unsaved capture discarded."));
    } else if (m.action === "yes") {
      // An older app never told its user that clips can be posted.
      if (request.pending.delete(from) && m.share !== true)
        request.share = false;
      consentBar();
      beginRecording();
    }
  }
}
function checkRoster() {
  pruneClips();
  if (
    (request || permission)?.roster &&
    (request || permission).roster !== membership()
  )
    endConsent();
}
function endConsent() {
  finishRecording(false);
  permission = null;
  consentBar();
}
function beginRecording() {
  const r = request;
  if (!r || r.live || r.pending.size || r.roster !== membership() || !display)
    return;
  clearTimeout(r.timeout);
  r.live = true;
  const replay = r.mode === "Replay";
  try {
    // Use a separate stream: removing a track from a recorded one loses the recording.
    const rec = new MediaRecorder(new MediaStream(display.getTracks()), {
      mimeType: "video/webm;codecs=vp8,opus",
      videoBitsPerSecond: 6000000,
      ...(replay && { videoKeyFrameIntervalDuration: 2000 }),
    });
    const b = { rec, chunks: [], size: 0 };
    if (replay) keepReplay(r, b);
    else
      rec.ondataavailable = (e) => {
        if (!b.save && request !== r) return;
        b.chunks.push(e.data);
        b.size += e.data.size;
        if (b.size >= 512 * 1024 * 1024 && request === r) {
          finishRecording(true);
          notice(tr("Saving recording at the 512 MiB memory limit."));
        }
      };
    rec.onstop = () => {
      if (b.save && b.chunks.length) {
        saveVideo(r.mode, new Blob(b.chunks, { type: "video/webm" }));
      }
      b.chunks = [];
      if (request === r && r.buffers.includes(b)) finishRecording(false);
    };
    rec.onerror = () => {
      if (request === r) finishRecording(false);
      notice(tr("Recording failed."));
    };
    rec.start(1000);
    r.buffers.push(b);
  } catch {
    finishRecording(false);
    notice(tr("Recorder unavailable."));
  }
  if (replay && request === r) bindClipKey();
  consentBar();
}
function finishRecording(save) {
  const r = request;
  if (!r) return;
  request = null;
  clearTimeout(r.timeout);
  for (const b of r.buffers) {
    b.save = save;
    if (b.rec.state !== "inactive") b.rec.stop();
  }
  if (r.mode === "Replay") endReplay(r);
  for (const id of r.ids) tell(id, { id: r.id, action: "end" });
  consentBar();
}

async function saveVideo(mode, blob) {
  try {
    const id = await api.saveVideo({ mode });
    for (let i = 0; i < blob.size; i += 1048576) {
      const chunk = new Uint8Array(
        await blob.slice(i, i + 1048576).arrayBuffer(),
      );
      await api.saveVideo({ id, chunk });
    }
    const file = await api.saveVideo({ id, done: true });
    notice(tr("Saved to {0}", file));
    return true;
  } catch {
    notice(
      tr(
        "Could not save recording. Check space and Videos folder permissions.",
      ),
    );
    return false;
  }
}
