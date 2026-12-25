"use strict";
// WebM trimming. These functions touch no DOM, so clips-test.js runs them in node.
const webm = {
  EBML: 0x1a45dfa3,
  Segment: 0x18538067,
  Info: 0x1549a966,
  Scale: 0x2ad7b1,
  Duration: 0x4489,
  Muxer: 0x4d80,
  Writer: 0x5741,
  Tracks: 0x1654ae6b,
  Track: 0xae,
  TrackNumber: 0xd7,
  TrackType: 0x83,
  Cluster: 0x1f43b675,
  Time: 0xe7,
  Block: 0xa1,
  Group: 0xa0,
  Reference: 0xfb,
  Simple: 0xa3,
  Cues: 0x1c53bb6b,
  Cue: 0xbb,
  CueTime: 0xb3,
  CuePlace: 0xb7,
  CueTrack: 0xf7,
  CueCluster: 0xf1,
};
const clipElement = 32 * 1024 * 1024;
// Returns null while the number is still incomplete. IDs keep their length marker.
function webmNumber(b, p, id = false) {
  if (p >= b.length) return null;
  let length = 1,
    marker = 128;
  while (marker && !(b[p] & marker)) {
    marker >>= 1;
    length++;
  }
  if (!marker || (id && length > 4)) throw Error("Invalid WebM");
  if (p + length > b.length) return null;
  let value = id ? b[p] : b[p] & (marker - 1),
    unknown = value === marker - 1;
  for (let i = 1; i < length; i++) {
    value = value * 256 + b[p + i];
    unknown &&= b[p + i] === 255;
  }
  return { value, length, unknown: !id && unknown };
}
function webmElement(b, p) {
  const id = webmNumber(b, p, true);
  if (!id) return null;
  const size = webmNumber(b, p + id.length);
  if (!size) return null;
  const from = p + id.length + size.length;
  return {
    id: id.value,
    from,
    unknown: size.unknown,
    end: size.unknown ? Infinity : from + size.value,
  };
}
function* webmChildren(b, from = 0, to = b.length) {
  while (from < to) {
    const e = webmElement(b, from);
    if (!e || e.end > to) throw Error("Invalid WebM");
    yield e;
    from = e.end;
  }
}
function webmValue(b, e) {
  let n = 0;
  for (let i = e.from; i < e.end; i++) n = n * 256 + b[i];
  return n;
}
function webmBytes(value, length) {
  const b = new Uint8Array(length);
  for (let i = length - 1; i >= 0; i--) {
    b[i] = value % 256;
    value = Math.floor(value / 256);
  }
  return b;
}
const webmSize = (parts) => parts.reduce((n, b) => n + b.length, 0);
// Every size uses eight bytes, so cue positions are known before writing.
function webmPack(id, parts) {
  const head = webmBytes(
      id,
      id > 0xffffff ? 4 : id > 0xffff ? 3 : id > 0xff ? 2 : 1,
    ),
    size = webmBytes(webmSize(parts), 8);
  size[0] = 1;
  return [head, size, ...parts];
}
const webmUint = (id, value) => webmPack(id, [webmBytes(value, 8)]);
function webmBlock(b, e) {
  const track = webmNumber(b, e.from);
  if (!track || e.from + track.length + 3 > e.end) throw Error("Invalid WebM");
  const p = e.from + track.length;
  return {
    track: track.value,
    time: ((b[p] << 24) >> 16) | b[p + 1],
    key: !!(b[p + 2] & 128),
  };
}
// Holds the newest `seconds` of one running MediaRecorder. push() takes chunks
// split at any byte. Whole clusters are dropped, always up to a keyframe.
function clipRing(seconds, cap = 150 * 1024 * 1024) {
  let tail = new Uint8Array(),
    scale = 1000000,
    head,
    tracks,
    video,
    current,
    clusters = [],
    size = 0,
    last = 0;
  const span = () => seconds * (1e9 / scale);
  function drop(count) {
    for (const c of clusters.splice(0, count)) size -= c.size;
  }
  function trim() {
    let keep = 0;
    for (const [i, c] of clusters.entries())
      if (c.key && last - c.time >= span()) keep = i;
    drop(keep);
    while (size > cap && clusters.length) {
      const next = clusters.findIndex((c, i) => i && c.key);
      drop(next < 0 ? clusters.length : next);
    }
  }
  function addTracks(b, e) {
    video = 0;
    for (const t of webmChildren(b, e.from, e.end)) {
      if (t.id !== webm.Track) continue;
      let number, type;
      for (const x of webmChildren(b, t.from, t.end)) {
        if (x.id === webm.TrackNumber) number = webmValue(b, x);
        if (x.id === webm.TrackType) type = webmValue(b, x);
      }
      if (type === 1) video ||= number;
    }
  }
  function addBlock(b, e, bytes) {
    if (!current || current.time === null) throw Error("Invalid WebM");
    let block;
    if (e.id === webm.Simple) block = webmBlock(b, e);
    else {
      let key = true;
      for (const x of webmChildren(b, e.from, e.end)) {
        if (x.id === webm.Block) block = webmBlock(b, x);
        if (x.id === webm.Reference) key = false;
      }
      if (!block) throw Error("Invalid WebM");
      block.key = key;
    }
    if (block.track === video) current.key ??= block.key;
    last = Math.max(last, current.time + block.time);
    current.blocks.push(bytes);
    current.size += bytes.length;
    // A cluster that was already dropped can still receive its last blocks.
    if (clusters.at(-1) === current) size += bytes.length;
  }
  function push(data) {
    const b = new Uint8Array(tail.length + data.length);
    b.set(tail);
    b.set(data, tail.length);
    let p = 0;
    for (;;) {
      const e = webmElement(b, p);
      if (!e) break;
      if (e.id === webm.Segment || e.id === webm.Cluster) {
        if (e.id === webm.Cluster) {
          current = { time: null, key: undefined, blocks: [], size: 0 };
          clusters.push(current);
        }
        p = e.from;
        continue;
      }
      if (e.unknown || e.end - e.from > clipElement)
        throw Error("Invalid WebM");
      if (e.end > b.length) break;
      const bytes = b.subarray(p, e.end);
      if (e.id === webm.EBML) {
        head = bytes.slice();
        tracks = current = null;
        clusters = [];
        size = last = 0;
      } else if (e.id === webm.Info) {
        for (const x of webmChildren(b, e.from, e.end))
          if (x.id === webm.Scale) scale = webmValue(b, x) || 1000000;
      } else if (e.id === webm.Tracks) {
        tracks = bytes.slice();
        addTracks(b, e);
      } else if (e.id === webm.Time && current) current.time = webmValue(b, e);
      else if (e.id === webm.Simple || e.id === webm.Group)
        addBlock(b, e, bytes);
      p = e.end;
    }
    tail = b.slice(p);
    trim();
  }
  function cut() {
    const first = clusters.findIndex((c) => c.key);
    if (!head || !tracks || first < 0) return null;
    const list = clusters.slice(first).filter((c) => c.blocks.length),
      base = list[0].time;
    const duration = new Uint8Array(8);
    new DataView(duration.buffer).setFloat64(0, last - base + 1);
    const name = new TextEncoder().encode("Sugar");
    const info = webmPack(webm.Info, [
      ...webmUint(webm.Scale, scale),
      ...webmPack(webm.Duration, [duration]),
      ...webmPack(webm.Muxer, [name]),
      ...webmPack(webm.Writer, [name]),
    ]);
    const packed = list.map((c) => ({
      key: c.key,
      time: c.time - base,
      parts: webmPack(webm.Cluster, [
        ...webmUint(webm.Time, c.time - base),
        ...c.blocks,
      ]),
    }));
    const index = (position) =>
      webmPack(
        webm.Cues,
        packed.flatMap((c) => {
          const at = position;
          position += webmSize(c.parts);
          if (!c.key) return [];
          return webmPack(webm.Cue, [
            ...webmUint(webm.CueTime, c.time),
            ...webmPack(webm.CuePlace, [
              ...webmUint(webm.CueTrack, video),
              ...webmUint(webm.CueCluster, at),
            ]),
          ]);
        }),
      );
    const before = webmSize(info) + tracks.length;
    const cues = index(before + webmSize(index(0)));
    const parts = [
      head,
      ...webmPack(webm.Segment, [
        ...info,
        tracks,
        ...cues,
        ...packed.flatMap((c) => c.parts),
      ]),
    ];
    return {
      parts,
      size: webmSize(parts),
      seconds: ((last - base) * scale) / 1e9,
    };
  }
  return {
    push,
    cut,
    get size() {
      return size + tail.length;
    },
    get seconds() {
      return clusters.length
        ? ((last - (clusters[0].time ?? last)) * scale) / 1e9
        : 0;
    },
  };
}

const clipChoices = [30, 60, 90, 120],
  clipMax = 160 * 1024 * 1024,
  clipsEach = 10;
const sharedClips = new Map(),
  clipFetches = new Map(),
  clipServes = new Map();
let clipDraft = null,
  clipShown = null,
  clipBusy = false;
const clipStrip = el("div", null, "clipList");
clipStrip.id = "clipStrip";
clipStrip.hidden = true;
transfers.after(clipStrip);
const clipLength = () =>
  clipChoices.includes(prefs.clipSeconds) ? prefs.clipSeconds : 60;
const clipTime = (n) =>
  Math.floor(n / 60) + ":" + String(Math.round(n % 60)).padStart(2, "0");
const clipTitle = (c) =>
  (c.from === me ? tr("You") : c.name) +
  " · " +
  (c.game || tr("Shared screen"));

function clipOptions(c) {
  const box = group(c);
  box.id = "clipOptions";
  const length = selectField(
    box,
    "clipSeconds",
    tr("Clip length"),
    clipChoices.map((n) => [n, tr("{0} seconds", n)]),
    prefs,
  );
  length.value = clipLength();
  length.disabled = !!request;
  length.addEventListener("change", remember);
  toggle(
    box,
    "clipKey",
    forKeys(tr("Save clip · Ctrl+Alt+C")),
    prefs,
  ).addEventListener("change", () => {
    remember();
    bindClipKey();
  });
  c.append(
    el(
      "small",
      tr(
        "The shortcut works in game while replay runs. It saves to Videos/Sugar and plays a short sound.",
      ),
    ),
  );
}
function clipMenu(c) {
  const list = group(c, "clipList");
  list.id = "clipMenu";
  drawClips();
}
async function bindClipKey() {
  const on = prefs.clipKey && request?.live && request.mode === "Replay";
  if (!(await api.clipKey(!!on).catch(() => !on)))
    notice(forKeys(tr("Ctrl+Alt+C is unavailable. Use Save clip above chat.")));
}

function keepReplay(r, b) {
  b.ring = clipRing(r.seconds);
  b.waiting = [];
  b.queue = Promise.resolve();
  b.rec.ondataavailable = (e) => {
    b.queue = b.queue
      .then(() => e.data.arrayBuffer())
      .then((data) => {
        if (request === r) b.ring.push(new Uint8Array(data));
      })
      .catch(() => {
        if (request !== r) return;
        finishRecording(false);
        notice(tr("Instant replay failed."));
      });
    for (const done of b.waiting.splice(0)) done();
  };
}
async function takeClip(r) {
  const b = r.buffers[0];
  await new Promise((done) => {
    b.waiting.push(done);
    b.rec.requestData();
  });
  await b.queue;
  const cut = request === r && b.ring.cut();
  return (
    cut && {
      blob: new Blob(cut.parts, { type: "video/webm" }),
      seconds: Math.max(1, Math.round(cut.seconds)),
    }
  );
}
const replaying = () => request?.live && request.mode === "Replay";
async function saveReplay() {
  if (!replaying() || clipBusy) return;
  const r = request;
  clipBusy = true;
  const clip = await takeClip(r).catch(() => null);
  clipBusy = false;
  if (request !== r) return;
  if (!clip) return notice(tr("Nothing buffered yet. Try again in a moment."));
  previewClip(r, clip);
}
api.onClip(async () => {
  serverAdmin.present();
  if (!replaying() || !prefs.clipKey || clipBusy) return;
  clipBusy = true;
  const clip = await takeClip(request).catch(() => null);
  const saved = !!clip && (await saveVideo("Replay", clip.blob));
  clipBusy = false;
  voiceCue(saved ? [660, 880] : [330, 220]);
});
function endReplay(r) {
  bindClipKey();
  if (clipDraft?.r !== r) return;
  if (!clipDraft.saving) notice(tr("Unsaved clip discarded."));
  $("modal").close();
}
function clipVideo(root, blob) {
  const v = el("video"),
    url = URL.createObjectURL(blob);
  v.className = "clipVideo";
  v.controls = true;
  v.volume = prefs.streamVolume / 100;
  setOutput(v, prefs.output).catch(() => {});
  v.src = url;
  root.append(v);
  return {
    v,
    release() {
      v.removeAttribute("src");
      v.load();
      URL.revokeObjectURL(url);
    },
  };
}
function previewClip(r, clip) {
  const root = modal(tr("Clip · {0}", clipTime(clip.seconds))),
    draft = (clipDraft = { r }),
    // No autoplay here. The sound could be captured into your own stream.
    view = clipVideo(root, clip.blob);
  cleanup = () => {
    view.release();
    if (clipDraft === draft) clipDraft = null;
  };
  const done = () => {
    if (clipDraft === draft) $("modal").close();
  };
  const canPost = r.share && roleOf(me) !== "Reader";
  root.append(
    el(
      "small",
      canPost
        ? tr(
            "Replay keeps running. Posted clips can be watched by everyone in this server while you stay connected.",
          )
        : r.share
          ? tr(
              "Replay keeps running. Your role is read-only, so you can only save this clip.",
            )
          : tr(
              "Replay keeps running. Someone here uses an older version that did not ask about posting, so you can only save this clip.",
            ),
    ),
  );
  if (canPost) {
    const post = button(root, tr("Post to server"), () => {
      if (request === r && postClip(clip)) done();
    });
    post.id = "clipPost";
    post.className = "primary";
  }
  const save = button(root, tr("Save to computer"), async () => {
    draft.saving = save.disabled = true;
    if (await saveVideo("Replay", clip.blob)) return done();
    draft.saving = save.disabled = false;
  });
  save.id = "clipDisk";
  button(root, tr("Discard"), done).id = "clipDiscard";
}

const clipMessage = ({ id, game, seconds, size }) => ({
  type: "clip",
  id,
  game,
  seconds,
  size,
});
const clipsFrom = (id) =>
  [...sharedClips.values()].filter((c) => c.from === id);
function postClip({ blob, seconds }) {
  if (roleOf(me) === "Reader") return notice(tr("Read-only role"));
  if (blob.size > clipMax) return notice(tr("This clip is too large to post."));
  if (clipsFrom(me).length >= clipsEach)
    return notice(
      tr("You can post {0} clips at a time. Remove one first.", clipsEach),
    );
  const game =
    typeof gameName === "function" && activeProfile
      ? gameName(activeProfile.name)
      : "";
  const clip = {
    id: crypto.randomUUID(),
    from: me,
    name: users.find((u) => u.id === me).name,
    game: String(game || "").slice(0, 80),
    seconds,
    size: blob.size,
    time: Date.now(),
    blob,
  };
  sharedClips.set(clip.id, clip);
  for (const p of peers.values()) p.control(clipMessage(clip));
  clipsChanged();
  return true;
}
function announceClips(p) {
  for (const clip of clipsFrom(me)) p.control(clipMessage(clip));
}
function removeClip(id) {
  if (sharedClips.get(id)?.from !== me) return;
  for (const p of peers.values()) p.control({ type: "clipRemoved", id });
  dropClip(id);
}
function dropClip(id) {
  sharedClips.delete(id);
  clipFetches.get(id)?.stop?.();
  for (const [key, c] of clipServes) if (key.endsWith("/" + id)) c.close();
  if (clipShown === id) $("modal").close();
  clipsChanged();
}
const clipId = (id) =>
  typeof id === "string" &&
  /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);
function clipPacket(p, m) {
  const from = p.user.id;
  if (m.type === "clipRemoved") {
    if (clipId(m.id) && sharedClips.get(m.id)?.from === from) dropClip(m.id);
    return true;
  }
  if (m.type !== "clip") return false;
  if (
    clipId(m.id) &&
    !sharedClips.has(m.id) &&
    typeof m.game === "string" &&
    m.game.length <= 80 &&
    Number.isInteger(m.seconds) &&
    m.seconds > 0 &&
    m.seconds <= 600 &&
    Number.isSafeInteger(m.size) &&
    m.size > 0 &&
    m.size <= clipMax &&
    users.some((u) => u.id === from) &&
    roleOf(from) !== "Reader" &&
    clipsFrom(from).length < clipsEach
  ) {
    const { id, game, seconds, size } = m;
    sharedClips.set(id, {
      id,
      from,
      name: p.user.name,
      game,
      seconds,
      size,
      time: Date.now(),
      blob: null,
    });
    clipsChanged();
  }
  return true;
}
// Fetched clips outlive their poster. Others could not be loaded any more.
function pruneClips() {
  for (const c of [...sharedClips.values()])
    if (c.from !== me && !c.blob && !users.some((u) => u.id === c.from))
      dropClip(c.id);
}
function resetClips() {
  for (const job of clipFetches.values()) job.stop?.();
  for (const c of clipServes.values()) c.close();
  const any = sharedClips.size;
  sharedClips.clear();
  if (any) clipsChanged();
}

function clipDrained(c) {
  if (c.bufferedAmount <= 1048576) return;
  c.bufferedAmountLowThreshold = 262144;
  return new Promise((ok) =>
    c.addEventListener("bufferedamountlow", ok, { once: true }),
  );
}
function serveClip(p, c) {
  const from = p.user.id;
  let key,
    timer = setTimeout(() => c.close(), 30000);
  c.onclose = () => {
    clearTimeout(timer);
    if (clipServes.get(key) === c) clipServes.delete(key);
  };
  c.onmessage = async ({ data: id }) => {
    const clip = !key && clipId(id) && sharedClips.get(id),
      slot = from + "/" + id;
    if (
      !clip ||
      clip.from !== me ||
      clipServes.has(slot) ||
      !users.some((u) => u.id === from)
    )
      return c.close();
    key = slot;
    clipServes.set(key, c);
    try {
      const { blob } = clip;
      c.send(JSON.stringify({ size: blob.size, type: blob.type }));
      for (let pos = 0; pos < blob.size; pos += 65536) {
        const part = await blob.slice(pos, pos + 65536).arrayBuffer();
        await clipDrained(c);
        if (c.readyState !== "open" || sharedClips.get(id) !== clip)
          throw Error();
        c.send(part);
        clearTimeout(timer);
        timer = setTimeout(() => c.close(), 120000);
      }
      // The receiver closes the channel once every byte has arrived.
    } catch {
      c.close();
    }
  };
}
function receiveClip(clip, job) {
  return new Promise((resolve, reject) => {
    const p = peers.get(clip.from);
    if (p?.dc?.readyState !== "open") throw Error(tr("Poster unavailable"));
    const c = p.pc.createDataChannel("sugar-clip"),
      parts = [];
    let started = false,
      timer;
    const fail = () => {
      clearTimeout(timer);
      parts.length = 0;
      c.close();
      reject(Error(tr("Clip unavailable")));
    };
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(fail, 30000);
    };
    job.stop = fail;
    alive();
    c.binaryType = "arraybuffer";
    c.onopen = () => c.send(clip.id);
    c.onclose = fail;
    c.onmessage = ({ data }) => {
      try {
        if (!started) {
          if (typeof data !== "string" || data.length > 200) throw Error();
          const m = JSON.parse(data);
          if (m.size !== clip.size || m.type !== "video/webm") throw Error();
          started = true;
          return alive();
        }
        if (
          !(data instanceof ArrayBuffer) ||
          !data.byteLength ||
          data.byteLength > 65536 ||
          job.bytes + data.byteLength > clip.size ||
          (!job.bytes && new DataView(data).getUint32(0) !== webm.EBML)
        )
          throw Error();
        parts.push(data);
        job.bytes += data.byteLength;
        alive();
        clipProgress(clip, job);
        if (job.bytes < clip.size) return;
        clearTimeout(timer);
        resolve(new Blob(parts, { type: "video/webm" }));
        c.close();
      } catch {
        fail();
      }
    };
  });
}
function fetchClip(id) {
  const clip = sharedClips.get(id),
    running = clipFetches.get(id);
  if (!clip) return Promise.reject(Error(tr("Clip unavailable")));
  if (clip.blob) return Promise.resolve(clip.blob);
  if (running) return running.promise;
  const job = { bytes: 0 };
  clipFetches.set(id, job);
  job.promise = receiveClip(clip, job)
    .then((blob) => {
      if (sharedClips.get(id) !== clip) throw Error(tr("Clip removed"));
      clip.blob = blob;
      return blob;
    })
    .finally(() => {
      if (clipFetches.get(id) === job) clipFetches.delete(id);
      pruneClips();
      clipsChanged();
    });
  clipProgress(clip, job);
  return job.promise;
}

function clipsChanged() {
  drawClips();
  window.dispatchEvent(new CustomEvent("sugar:clips"));
}
function clipState(clip) {
  const job = clipFetches.get(clip.id);
  return (
    clipTime(clip.seconds) +
    " · " +
    (job
      ? Math.floor((100 * job.bytes) / clip.size) + "%"
      : Math.max(0.1, clip.size / 1048576).toFixed(1) + " MB")
  );
}
function clipProgress(clip, job) {
  for (const row of document.querySelectorAll(".clipList section"))
    if (row.dataset.clip === clip.id)
      row.querySelector("small").textContent = clipState(clip);
  if (clipShown === clip.id && $("clipProgress"))
    $("clipProgress").value = job.bytes / clip.size;
}
function drawClips() {
  for (const list of document.querySelectorAll(".clipList")) {
    list.replaceChildren();
    list.hidden = !sharedClips.size;
    if (sharedClips.size) list.append(el("h4", tr("Clips")));
    for (const clip of sharedClips.values()) {
      const row = el("section"),
        name = el("span", clipTitle(clip));
      name.title = clipTitle(clip);
      row.dataset.clip = clip.id;
      row.append(name, el("small", clipState(clip)));
      button(row, tr("Play"), () => openClip(clip.id)).className = "clipPlay";
      button(row, tr("Save"), () => saveSharedClip(clip.id)).className =
        "clipSave";
      if (clip.from === me) {
        const b = button(row, "", () => removeClip(clip.id), "x");
        b.className = "clipRemove";
        b.title = tr("Remove for everyone");
        b.setAttribute("aria-label", b.title);
      }
      list.append(row);
    }
  }
}
async function openClip(id) {
  const clip = sharedClips.get(id);
  if (!clip) return;
  const root = modal(clipTitle(clip)),
    bar = el("progress");
  bar.id = "clipProgress";
  bar.value = 0;
  root.append(bar);
  let view,
    closed = false;
  clipShown = id;
  cleanup = () => {
    closed = true;
    view?.release();
    clipShown = null;
  };
  try {
    const blob = await fetchClip(id);
    if (closed) return;
    bar.remove();
    view = clipVideo(root, blob);
    view.v.muted = deaf;
    view.v.autoplay = true;
    button(root, tr("Save to computer"), () => saveSharedClip(id));
  } catch {
    if (!closed)
      root.replaceChildren(
        el("p", tr("Could not load this clip. Its poster may be offline.")),
      );
  }
}
async function saveSharedClip(id) {
  let blob;
  try {
    blob = await fetchClip(id);
  } catch {
    return notice(tr("Could not load this clip. Its poster may be offline."));
  }
  await saveVideo("Replay", blob);
}
