"use strict";
// Voice messages: recording from the composer, and playback in posts.
const noteTime = (s) => {
  s = Math.max(0, Math.floor(s + 0.05));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
const noteBars = 48;
const noteHeights = (peaks) => {
  const top = Math.max(...peaks, 1);
  return peaks.map((n) => Math.max(8, Math.round((n / top) * 100)));
};
// Never trust the shape of what the host relays.
function voiceOf(m) {
  const v = m.type === "post" && m.voice;
  if (
    !v ||
    !/^[a-f0-9-]{36}$/.test(v.id) ||
    !(v.seconds > 0 && v.seconds < 400) ||
    !Array.isArray(v.peaks) ||
    !v.peaks.length ||
    v.peaks.length > 64 ||
    !v.peaks.every((n) => Number.isFinite(n) && n >= 0 && n <= 100)
  )
    return null;
  return { id: v.id, seconds: v.seconds, peaks: v.peaks };
}

/* ---- Fetching ---- */
const noteAudio = (() => {
  const part = 48000,
    largest = 2_600_000,
    keep = 24,
    loaded = new Map(),
    jobs = new Map(),
    gone = new Set();
  const get = (id, n) => api.send({ type: "note", op: "get", id, part: n });
  function end(id, error) {
    const job = jobs.get(id);
    if (!job) return;
    jobs.delete(id);
    clearTimeout(job.timer);
    if (error !== undefined) return job.no(Error(error));
    const blob = new Blob(job.parts, { type: "audio/webm" });
    loaded.set(id, blob);
    if (loaded.size > keep) loaded.delete(loaded.keys().next().value);
    job.ok(blob);
  }
  function watch(id, job) {
    clearTimeout(job.timer);
    job.timer = setTimeout(() => {
      if (++job.tries > 3)
        return end(id, tr("The host did not answer. Try again."));
      // The host skips answers while the connection is busy.
      for (let n = 0; n < job.asked; n++) if (!job.parts[n]) get(id, n);
      watch(id, job);
    }, 5000);
  }
  function load(id) {
    if (loaded.has(id)) return Promise.resolve(loaded.get(id));
    let job = jobs.get(id);
    if (!job) {
      job = { parts: [], count: 0, asked: 1, tries: 0 };
      job.promise = new Promise((ok, no) => Object.assign(job, { ok, no }));
      jobs.set(id, job);
      get(id, 0);
      watch(id, job);
    }
    return job.promise;
  }
  function receive(m) {
    const job = jobs.get(m.id);
    if (
      !job ||
      !Number.isInteger(m.parts) ||
      m.parts < 1 ||
      m.parts * part > largest + part ||
      !Number.isInteger(m.part) ||
      m.part < 0 ||
      m.part >= m.parts ||
      job.parts[m.part] ||
      typeof m.data !== "string" ||
      m.data.length > 64000
    )
      return;
    try {
      job.parts[m.part] = Uint8Array.from(atob(m.data), (x) => x.charCodeAt(0));
    } catch {
      return end(m.id, tr("This voice message is damaged."));
    }
    job.count = m.parts;
    job.tries = 0;
    const done = Object.keys(job.parts).length;
    if (done === job.count) return end(m.id);
    while (job.asked < job.count && job.asked - done < 3)
      get(m.id, job.asked++);
    watch(m.id, job);
  }
  return {
    load,
    receive,
    gone,
    lost(ids) {
      for (const id of Array.isArray(ids) ? ids.slice(0, 5000) : []) {
        if (typeof id !== "string") continue;
        gone.add(id);
        loaded.delete(id);
        end(id, "");
      }
    },
    busy: (id) => jobs.has(id),
    reset() {
      for (const id of [...jobs.keys()]) end(id, tr("Disconnected"));
      loaded.clear();
      gone.clear();
    },
  };
})();

/* ---- Playback ---- */
// One player for every voice message, so a redrawn post keeps playing.
const notePlayer = (() => {
  const audio = new Audio();
  audio.preload = "auto";
  const speeds = [1, 1.5, 2];
  let speed = speeds.includes(Number(localStorage.noteSpeed))
    ? Number(localStorage.noteSpeed)
    : 1;
  // id, seconds, at, key of the post, and state: loading, ready or playing
  let now = null,
    url,
    frame;
  const failed = new Map(),
    // Where each message was left, so switching back continues there.
    places = new Map();
  const position = (id) =>
    now?.id === id
      ? now.state === "loading"
        ? now.at
        : Math.min(audio.currentTime, now.seconds)
      : places.get(id) || 0;
  const widgets = (id) =>
    everywhere(".voicePost").filter((w) => w.dataset.note === id);
  const setLabel = (b, text, i) => {
    if (b.dataset.icon === i && b.title === text) return;
    b.dataset.icon = i;
    b.replaceChildren();
    icon(b, i);
    b.title = text;
    b.setAttribute("aria-label", text);
  };
  function show(w) {
    const id = w.dataset.note,
      { play, wave, time, rate, info } = w.parts,
      seconds = w.seconds,
      at = position(id),
      state = now?.id === id ? now.state : "";
    const missing = noteAudio.gone.has(id);
    w.classList.toggle("gone", missing);
    w.classList.toggle("loading", state === "loading");
    play.disabled = missing;
    rate.hidden = missing;
    if (state === "playing") setLabel(play, tr("Pause"), "pause");
    else
      setLabel(play, state === "loading" ? tr("Loading") : tr("Play"), "play");
    wave.style.setProperty("--at", (at / seconds) * 100 + "%");
    wave.setAttribute("aria-valuenow", String(Math.round(at)));
    wave.setAttribute(
      "aria-valuetext",
      tr("{0} of {1}", noteTime(at), noteTime(seconds)),
    );
    wave.setAttribute("aria-disabled", String(missing));
    const text = state || at ? noteTime(at) + " / " : "";
    time.textContent = text + noteTime(seconds);
    rate.textContent = speed + "×";
    rate.setAttribute("aria-label", tr("Playback speed {0}", speed));
    info.textContent = missing
      ? tr("No longer available")
      : failed.get(id) || "";
  }
  const refresh = (id = now?.id) => widgets(id).forEach(show);
  function follow() {
    cancelAnimationFrame(frame);
    if (now?.state !== "playing") return;
    refresh();
    frame = requestAnimationFrame(follow);
  }
  function tune() {
    audio.volume = prefs.volume / 100;
    audio.playbackRate = audio.defaultPlaybackRate = speed;
    if (audio.setSinkId && audio.sinkId !== prefs.output)
      setOutput(audio, prefs.output).catch(() => {});
  }
  function stop() {
    if (!now) return;
    const { id, state } = now;
    if (state !== "loading") places.set(id, position(id));
    now = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(url);
    cancelAnimationFrame(frame);
    refresh(id);
  }
  const once = (type) =>
    new Promise((ok, no) => {
      const timer = setTimeout(() => done(no), 8000);
      const done = (fn) => {
        clearTimeout(timer);
        audio.removeEventListener(type, good);
        audio.removeEventListener("error", bad);
        fn();
      };
      const good = () => done(ok),
        bad = () => done(no);
      audio.addEventListener(type, good);
      audio.addEventListener("error", bad);
    });
  async function start(note, at) {
    stop();
    failed.delete(note.id);
    const mine = (now = { ...note, at, state: "loading" });
    refresh();
    try {
      const blob = note.blob || (await noteAudio.load(note.id));
      if (now !== mine) return;
      url = URL.createObjectURL(blob);
      const ready = once("loadedmetadata");
      audio.src = url;
      await ready;
      if (now !== mine) return;
      // Browser recordings lack a length and cannot seek until the end was found.
      if (!Number.isFinite(audio.duration)) {
        const found = once("seeked");
        audio.currentTime = 1e7;
        await found;
        if (now !== mine) return;
      }
      audio.currentTime = mine.at < note.seconds - 0.2 ? mine.at : 0;
      if (audio.setSinkId) await setOutput(audio, prefs.output).catch(() => {});
      if (now !== mine) return;
      tune();
      await audio.play();
      if (now !== mine) return;
      mine.state = "playing";
      follow();
    } catch (e) {
      if (now !== mine) return;
      stop();
      if (!noteAudio.gone.has(note.id))
        failed.set(
          note.id,
          e?.message || tr("This voice message can't be played."),
        );
      refresh(note.id);
    }
  }
  function toggle(note) {
    if (now?.id !== note.id) return start(note, places.get(note.id) || 0);
    if (now.state === "loading") return stop();
    if (now.state === "playing") {
      audio.pause();
      now.state = "ready";
    } else {
      tune();
      now.state = "playing";
      audio.play().catch(stop);
    }
    follow();
    refresh();
  }
  function seek(note, at) {
    at = Math.max(0, Math.min(note.seconds, at));
    if (now?.id !== note.id) places.set(note.id, at);
    else if (now.state === "loading") now.at = at;
    else audio.currentTime = Math.min(at, note.seconds - 0.05);
    refresh(note.id);
  }
  audio.onended = () => {
    // Looking for the end of a recording is not playing it.
    if (now?.state !== "playing") return;
    const { id } = now;
    stop();
    places.delete(id);
    refresh(id);
  };
  // Also moves the marks while no frames are drawn, as in a minimized window.
  audio.ontimeupdate = () => {
    if (!now) return;
    tune();
    if (now.state === "playing") refresh();
  };
  // The controls for one voice message. The preview passes its own recording.
  function widget(note, who) {
    const w = el("div", null, "voicePost");
    w.dataset.note = note.id;
    w.seconds = note.seconds;
    w.setAttribute("role", "group");
    w.setAttribute(
      "aria-label",
      tr(
        "Voice message{0}, {1}",
        who ? tr(" from {0}", who) : "",
        noteTime(note.seconds),
      ),
    );
    const play = button(w, "", () => toggle(note));
    play.className = "voicePlay";
    const wave = el("div", null, "voiceWave");
    wave.tabIndex = 0;
    wave.setAttribute("role", "slider");
    wave.setAttribute("aria-label", tr("Position"));
    wave.setAttribute("aria-valuemin", "0");
    wave.setAttribute("aria-valuemax", String(Math.round(note.seconds)));
    for (const cls of ["voiceBars", "voiceBars heard"]) {
      const row = el("div", null, cls);
      for (const n of noteHeights(note.peaks)) {
        const bar = el("i");
        bar.style.height = n + "%";
        row.append(bar);
      }
      wave.append(row);
    }
    const point = (e) => {
      const box = wave.getBoundingClientRect();
      seek(note, ((e.clientX - box.left) / box.width) * note.seconds);
    };
    wave.onpointerdown = (e) => {
      if (e.button || noteAudio.gone.has(note.id)) return;
      wave.setPointerCapture(e.pointerId);
      point(e);
    };
    wave.onpointermove = (e) => {
      if (wave.hasPointerCapture(e.pointerId)) point(e);
    };
    wave.onkeydown = (e) => {
      if (noteAudio.gone.has(note.id)) return;
      const at = position(note.id),
        to = {
          ArrowRight: at + 5,
          ArrowUp: at + 5,
          ArrowLeft: at - 5,
          ArrowDown: at - 5,
          Home: 0,
          End: note.seconds,
        }[e.key];
      if (to !== undefined) seek(note, to);
      else if (e.key === " " || e.key === "Enter") toggle(note);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    w.append(wave);
    const time = el("span", null, "voiceTime");
    w.append(time);
    const rate = button(w, "", () => {
      speed = speeds[(speeds.indexOf(speed) + 1) % speeds.length];
      localStorage.noteSpeed = speed;
      tune();
      everywhere(".voicePost").forEach(show);
    });
    rate.className = "voiceRate";
    rate.title = tr("Playback speed");
    const info = el("small", null, "voiceInfo");
    info.setAttribute("role", "status");
    w.append(info);
    w.parts = { play, wave, time, rate, info };
    show(w);
    return w;
  }
  return {
    widget,
    stop,
    refresh,
    audio,
    current: () => now,
    forget: (id) => places.delete(id),
    // Stops when the post it belongs to was removed.
    check() {
      if (now?.key && meta?.changes?.[now.key]?.deleted) stop();
      if (now && noteAudio.gone.has(now.id)) stop();
    },
    reset() {
      stop();
      places.clear();
      failed.clear();
    },
  };
})();

/* ---- Recording ---- */
const noteRecorder = (() => {
  const longest = 300,
    largest = 2_500_000,
    part = 48000,
    mimeType = "audio/webm;codecs=opus";
  const bar = el("div");
  bar.id = "voiceNote";
  bar.hidden = true;
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", tr("Voice message"));
  $("compose").after(bar);
  // Everything about the current recording. A new object replaces it.
  let job = null;
  function release(j) {
    clearInterval(j.timer);
    j.chain?.stop();
    tracksOff(j.stream);
    j.ac?.close().catch(() => {});
    j.chain = j.stream = j.ac = null;
  }
  function close(focus = false) {
    const j = job;
    if (!j) return;
    job = null;
    clearTimeout(j.wait);
    if (j.recorder?.state === "recording") j.recorder.stop();
    release(j);
    if (notePlayer.current()?.id === j.id) notePlayer.stop();
    notePlayer.forget(j.id);
    if (j.sending) api.send({ type: "note", op: "cancel" });
    bar.hidden = true;
    bar.replaceChildren();
    $("compose").classList.remove("recording");
    if (focus) $("record").focus();
  }
  const cancel = () => close(true);
  function status(text, bad = false) {
    let line = bar.querySelector(".noteStatus");
    if (!line) {
      line = el("small", null, "noteStatus");
      line.setAttribute("role", "status");
      bar.append(line);
    }
    line.textContent = text;
    line.classList.toggle("bad", bad);
  }
  function discardButton() {
    const b = button(bar, "", cancel, "trash-2");
    b.id = "noteDiscard";
    b.title = tr("Discard (Esc)");
    b.setAttribute("aria-label", tr("Discard recording"));
    return b;
  }
  async function start() {
    if (job || !me || !hostHas("voice-notes")) return;
    if (!serverAdmin.canPost(channel))
      return notice(tr("Your role can't post in this channel."));
    const mine = (job = { id: "preview", channel, levels: [] });
    notePlayer.stop();
    $("compose").classList.add("recording");
    bar.replaceChildren();
    bar.hidden = false;
    discardButton().focus();
    status(tr("Opening your microphone…"));
    try {
      await loadCleanup();
      const stream = await openInput(prefs, false);
      if (job !== mine) return tracksOff(stream);
      mine.stream = stream;
      // A context of its own. A running call never notices.
      const ac = (mine.ac = new AudioContext({ sampleRate: 48000 }));
      await Promise.all([ac.resume(), prepareVoice(ac)]);
      if (job !== mine) return;
      const out = ac.createMediaStreamDestination();
      out.channelCount = 1;
      mine.chain = micChain(
        ac,
        stream,
        { ...prefs },
        {
          onLevel: (n) => (mine.level = Math.max(mine.level || 0, n)),
        },
      );
      mine.chain.output.connect(out);
      const parts = [],
        recorder = (mine.recorder = new MediaRecorder(out.stream, {
          mimeType,
          audioBitsPerSecond: 32000,
        }));
      recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
      recorder.onstop = () => {
        release(mine);
        if (job === mine) finish(mine, new Blob(parts, { type: "audio/webm" }));
      };
      stream.getAudioTracks()[0].onended = () => stop();
      // A sleeping audio output can take a second before anything runs.
      const from = ac.currentTime,
        late = performance.now() + 3000;
      while (ac.currentTime - from < 0.05 && performance.now() < late) {
        await new Promise((r) => setTimeout(r, 20));
        if (job !== mine) return;
      }
      recorder.start(1000);
      mine.began = performance.now();
      drawRecording(mine);
    } catch (e) {
      console.warn("Voice message", e.message);
      if (job !== mine) return;
      close(true);
      notice(tr("Check microphone permission and audio devices in Settings."));
    }
  }
  function drawRecording(mine) {
    bar.replaceChildren();
    discardButton();
    bar.append(el("span", null, "noteDot"));
    const time = el("span", "0:00", "voiceTime");
    time.setAttribute("role", "timer");
    const live = el("div", null, "noteLive");
    live.setAttribute("aria-hidden", "true");
    for (let i = 0; i < noteBars; i++) live.append(el("i"));
    bar.append(time, live);
    const done = button(bar, tr("Stop"), stop, "square");
    done.id = "noteStop";
    done.title = tr("Stop and listen before sending");
    done.focus();
    status(
      mic && !muted && !deaf
        ? tr("Recording for #{0}. Your call can still hear you.", mine.channel)
        : tr("Recording for #{0}", mine.channel),
    );
    mine.timer = setInterval(() => {
      const seconds = (performance.now() - mine.began) / 1000,
        left = longest - seconds;
      time.textContent =
        noteTime(seconds) +
        (left < 30 ? tr(" · {0} s left", Math.ceil(left)) : "");
      mine.levels.push(Math.min(1, (mine.level || 0) * 5));
      mine.level = 0;
      const recent = mine.levels.slice(-noteBars);
      [...live.children].forEach((bar, i) => {
        const n = recent[i - noteBars + recent.length] || 0;
        bar.style.height = Math.max(8, n * 100) + "%";
      });
      if (left <= 0) stop();
    }, 100);
  }
  function stop() {
    if (job?.recorder?.state !== "recording") return;
    job.length = (performance.now() - job.began) / 1000;
    clearInterval(job.timer);
    job.recorder.stop();
  }
  async function finish(mine, blob) {
    let seconds = mine.length || 0,
      peaks = Array(noteBars).fill(0),
      loudest = 1;
    try {
      // A low rate is plenty for drawing, and keeps long recordings small.
      const buffer = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(
        await blob.arrayBuffer(),
      );
      const data = buffer.getChannelData(0),
        step = data.length / noteBars;
      seconds = buffer.duration;
      peaks = peaks.map((_, i) => {
        const from = Math.floor(i * step),
          to = Math.min(data.length, Math.ceil((i + 1) * step));
        let energy = 0;
        for (let n = from; n < to; n++) energy += data[n] * data[n];
        return Math.sqrt(energy / Math.max(1, to - from));
      });
      loudest = Math.max(...peaks);
      // Quiet words should show too, not only the loudest one.
      peaks = peaks.map((n) => Math.round((n / (loudest || 1)) ** 0.6 * 100));
    } catch (e) {
      console.warn("Voice message preview", e.message);
    }
    if (job !== mine) return;
    if (!blob.size || seconds < 0.3 || blob.size > largest) {
      close(true);
      return notice(
        blob.size > largest
          ? tr("That recording is too large. Try a shorter one.")
          : tr(
              "That was too short. Click the microphone, talk, then click Stop.",
            ),
      );
    }
    Object.assign(mine, {
      blob,
      peaks,
      seconds: Math.min(longest, seconds),
      silent: loudest < 0.001,
    });
    drawPreview(mine);
  }
  function drawPreview(mine) {
    bar.replaceChildren();
    discardButton();
    bar.append(
      notePlayer.widget({
        id: mine.id,
        seconds: mine.seconds,
        peaks: mine.peaks,
        blob: mine.blob,
      }),
    );
    const go = button(bar, tr("Send"), send, "send");
    go.id = "noteSend";
    go.className = "primary";
    go.focus();
    status(
      mine.silent
        ? tr("This sounds silent. Check your microphone in Settings.")
        : tr("Ready to send to #{0}", mine.channel),
      mine.silent,
    );
  }
  async function send() {
    const mine = job;
    if (!mine?.blob || mine.sending) return;
    notePlayer.stop();
    mine.sending = crypto.randomUUID();
    mine.next = 0;
    $("noteSend").disabled = true;
    status(tr("Sending…"));
    mine.bytes = new Uint8Array(await mine.blob.arrayBuffer());
    if (job !== mine) return;
    api.send({
      type: "note",
      op: "start",
      id: mine.sending,
      channel: mine.channel,
      seconds: Math.round(mine.seconds * 10) / 10,
      bytes: mine.bytes.length,
      peaks: mine.peaks,
      // Switching channels clears the reply, so it always belongs to this one.
      reply: channel === mine.channel ? replyKey : null,
    });
    for (let n = 0; n < 3; n++) push(mine);
    expect(mine);
  }
  function push(mine) {
    const at = mine.next * part;
    if (at >= mine.bytes.length) return;
    api.send({
      type: "note",
      op: "part",
      id: mine.sending,
      part: mine.next++,
      data: btoa(String.fromCharCode(...mine.bytes.subarray(at, at + part))),
    });
  }
  function expect(mine) {
    clearTimeout(mine.wait);
    mine.wait = setTimeout(() => {
      api.send({ type: "note", op: "cancel" });
      fail(mine, tr("The host did not answer."));
    }, 20000);
  }
  function fail(mine, why) {
    clearTimeout(mine.wait);
    mine.sending = null;
    $("noteSend").disabled = false;
    $("noteSend").focus();
    status(
      tr("{0}Your recording is still here.", why.replace(/\.?$/, ". ")),
      true,
    );
  }
  function answer(m) {
    const mine = job;
    if (!mine?.sending || m.id !== mine.sending) return;
    if (m.op === "next") {
      push(mine);
      expect(mine);
      status(
        tr(
          "Sending… {0}%",
          Math.min(
            100,
            Math.round((((m.part + 1) * part) / mine.bytes.length) * 100),
          ),
        ),
      );
    } else if (m.op === "sent") {
      if (mine.channel === channel) clearReply();
      mine.sending = null;
      close();
      if (!$("modal").open) $("message").focus();
    } else if (m.op === "failed")
      fail(
        mine,
        typeof m.message === "string" ? tr.said(m.message) : tr("Not sent"),
      );
  }
  $("record").onclick = start;
  document.addEventListener("keydown", (e) => {
    if (!job || e.key !== "Escape" || $("modal").open) return;
    e.preventDefault();
    cancel();
  });
  // The recording belongs to the channel, whatever it is called now.
  function renamed(from, to) {
    if (job?.channel !== from) return;
    job.channel = to;
    if (job.began && !job.sending)
      status(
        job.blob
          ? tr("Ready to send to #{0}", to)
          : tr("Recording for #{0}", to),
      );
  }
  return { start, stop, cancel, answer, close, renamed, state: () => job };
})();
function noteEvent(m) {
  if (m.op === "data") noteAudio.receive(m);
  else if (m.op === "gone") {
    noteAudio.lost(m.ids);
    notePlayer.check();
    for (const id of m.ids || []) notePlayer.refresh(id);
  } else noteRecorder.answer(m);
}
function drawVoice(text, m) {
  const v = voiceOf(m);
  if (!v) return false;
  text.replaceWith(notePlayer.widget({ ...v, key: keyOf(m) }, m.name));
  return true;
}
