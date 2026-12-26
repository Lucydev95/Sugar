"use strict";
let mic = null,
  display = null,
  context,
  mix,
  reportTimer,
  muted = false;
const voiceTrack = () => mix?.stream.getAudioTracks()[0] || null;
const screenTrack = () => display?.getVideoTracks()[0] || null;
// Rooms close connections that send too much at once, so joining a full room
// spreads its connection setup out.
const signals = {
  queue: [],
  credit: 100,
  last: 0,
  timer: null,
  send(peer, data) {
    this.queue.push({ peer, data });
    if (!this.timer) this.drain();
  },
  drain() {
    this.timer = null;
    const now = performance.now();
    this.credit = Math.min(100, this.credit + (now - this.last) * 0.04);
    this.last = now;
    while (this.queue.length && this.credit >= 1) {
      const { peer, data } = this.queue.shift();
      if (peer.pc.signalingState === "closed") continue;
      this.credit--;
      api.send({ type: "signal", to: peer.user.id, data });
    }
    if (this.queue.length) this.timer = setTimeout(() => this.drain(), 100);
  },
};
class Peer {
  constructor(user) {
    this.user = user;
    this.queue = Promise.resolve();
    this.ice = [];
    // Stays for the whole connection, also if the setting changes.
    this.hide = hidesIp();
    const pc = (this.pc = new RTCPeerConnection(iceConfig(this.hide)));
    pc.oniceconnectionstatechange = () => {
      clearTimeout(this.retryIce);
      if (
        me < user.id &&
        ["disconnected", "failed"].includes(pc.iceConnectionState)
      ) {
        const retry = () => {
          if (
            pc.signalingState === "closed" ||
            !["disconnected", "failed"].includes(pc.iceConnectionState)
          )
            return;
          if (pc.signalingState === "stable") {
            pc.restartIce();
            this.signal({ init: true }, true);
          }
          this.retryIce = setTimeout(retry, 12000);
        };
        this.retryIce = setTimeout(retry, 3000);
      }
    };
    this.wire = newWire(this);
    this.audio = new Audio();
    this.game = new Audio();
    this.level = this.streamLevel = 100;
    this.localMute = false;
    this.shoutLimit = 75;
    for (const node of [this.audio, this.game]) {
      node.autoplay = true;
      node.muted = true;
      setOutput(node, prefs.output).catch(() =>
        notice(tr("Output unavailable. Choose a device in Settings.")),
      );
    }
    pc.onicecandidate = (e) => {
      if (e.candidate && !this.hide) this.send({ ice: e.candidate.toJSON() });
    };
    pc.ontrack = ({ track, transceiver }) => {
      if (track.kind === "audio") {
        if (this.isGame(transceiver)) this.gameInput = track;
        else this.voiceInput = track;
      } else if (this.isCamera(transceiver)) this.webcam = track;
      else this.video = track;
      this.update();
    };
    pc.ondatachannel = ({ channel: c }) => {
      if (c.label === "rally") this.bind(c);
      else if (c.label === "sugar-file") incomingFile(this, c);
      else if (c.label === "sugar-clip") serveClip(this, c);
      else c.close();
    };
    if (me < user.id) {
      this.bind(pc.createDataChannel("rally"));
      for (const kind of user.gaming
        ? ["audio", "video", "audio", "video"]
        : ["audio", "video", "audio"])
        pc.addTransceiver(kind, { direction: "sendrecv" });
      this.signal({ init: true }, true);
    }
  }
  isCamera(t) {
    return (
      this.pc
        .getTransceivers()
        .filter((x) => x.receiver.track.kind === "video")[1] === t
    );
  }
  isGame(t) {
    return (
      this.pc
        .getTransceivers()
        .filter((x) => x.receiver.track.kind === "audio")[1] === t
    );
  }
  indicateCut(blocked) {
    this.cutOff = blocked;
    for (const row of document.querySelectorAll(".roomMember"))
      if (row.dataset.speaker === this.user.id)
        row.classList.toggle("cutOff", blocked);
  }
  disconnectVoice() {
    if (!this.guard) return;
    this.guard.port.onmessage = null;
    this.guard.port.postMessage("stop");
    this.guard.disconnect();
    this.remoteSource.disconnect();
    this.listen.stop();
    this.audio.srcObject?.getTracks().forEach((t) => t.stop());
    this.audio.srcObject = null;
    this.guard = this.remoteSource = this.guardedTrack = this.listen = null;
    this.indicateCut(false);
  }
  protectVoice() {
    if (!mic || !this.voiceInput || this.guardedTrack !== this.voiceInput)
      this.disconnectVoice();
    if (!mic || !this.voiceInput) return;
    if (!this.guard) {
      this.guardedTrack = this.voiceInput;
      this.remoteSource = context.createMediaStreamSource(
        new MediaStream([this.voiceInput]),
      );
      this.guard = new AudioWorkletNode(context, "voice-cutoff");
      this.guard.port.onmessage = (e) => this.indicateCut(e.data);
      const output = context.createMediaStreamDestination();
      this.remoteSource.connect(this.guard);
      this.listen = listenChain(context, this.guard);
      this.listen.output.connect(output);
      this.audio.srcObject = output.stream;
    }
    this.guard.parameters.get("limit").value = this.shoutLimit;
    this.listen.update(this);
  }
  levels() {
    this.protectVoice();
    const voice = sameZone(users.find((u) => u.id === this.user.id));
    this.audio.volume = (prefs.volume * this.level) / 10000;
    this.audio.muted = this.localMute || !mic || !voice || deaf;
    // An attached track holds an audio device open, even when it is silent. A
    // call needs that: Chromium only decodes voice while something plays.
    const needed = mic || (this.watching && this.sharing),
      playing = (needed && this.gameInput) || null;
    if (playing !== (this.game.srcObject?.getTracks()[0] || null))
      this.game.srcObject = playing ? new MediaStream([playing]) : null;
    this.game.muted = this.localMute || !this.watching || !this.sharing || deaf;
    this.game.volume = (prefs.streamVolume * this.streamLevel) / 10000;
  }
  send(data) {
    signals.send(this, data);
  }
  bind(dc) {
    this.dc = dc;
    dc.onopen = () => {
      privateChat.opened(this);
      tellRemoved(this);
      roster();
      this.state();
      announceClips(this);
    };
    dc.onclose = () => {
      this.secure = false;
      privateChat.refresh(this);
      startWatch(this, false);
      endNative(this);
      this.camLive = false;
      this.requested = this.sharing = this.watching = false;
      clearPreview(this);
      if (this.pc.signalingState !== "closed") this.update();
      roster();
    };
    dc.onmessage = ({ data }) => {
      if (typeof data !== "string" || data.length > 30000) return;
      try {
        const m = JSON.parse(data);
        if (privateChat.handle(this, m) || socialPacket(this, m)) return;
        if (clipPacket(this, m) || streamInvite(this, m)) return;
        handleVideo(this, m);
        if (m.type === "webcam") {
          this.camLive = m.active === true;
          this.update();
        }
        if (m.type === "watch" && display && m.stream === display.id) {
          this.requested = m.active === true;
          if (!this.requested) {
            endNative(this);
            syncEncoder();
            previewSoon();
          }
          this.report = null;
          this.update();
        }
        if (
          m.type === "quality" &&
          this.requested &&
          display &&
          m.stream === display.id &&
          [m.width, m.height, m.fps].every(
            (x) => Number.isFinite(x) && x >= 0 && x < 20000,
          )
        ) {
          this.report = {
            width: m.width,
            height: m.height,
            fps: m.fps,
            dropped:
              Number.isSafeInteger(m.dropped) && m.dropped >= 0
                ? m.dropped
                : null,
            time: performance.now(),
          };
          streamPanel();
        }
        if (m.type === "screen") {
          if (this.remoteStream !== m.stream || !m.active) {
            startWatch(this, false);
            this.watching = false;
            clearPreview(this);
          }
          this.streamAudio = typeof m.audio === "boolean" ? m.audio : null;
          this.remoteStream = m.stream;
          this.sharing = m.active === true;
          this.update();
        }
        if (m.type === "preview") receivePreview(this, m);
        if (m.type === "voicestate") voiceRings.receive(this, m);
        if (
          m.type === "chat" &&
          typeof m.text === "string" &&
          m.text.length <= 4000 &&
          typeof m.id === "string" &&
          m.id.length === 36 &&
          roleOf(this.user.id) !== "Reader" &&
          channels.includes(m.channel)
        )
          // Only plain text may skip the host. It checks everything else in a post.
          add({
            type: "chat",
            id: m.id,
            channel: m.channel,
            text: m.text,
            reply: m.reply,
            from: this.user.id,
            name: this.user.name,
            time: Date.now(),
          });
      } catch {}
    };
  }
  control(message) {
    if (this.dc?.readyState === "open") this.dc.send(JSON.stringify(message));
  }
  watch(active) {
    this.watching = active;
    this.control({ type: "watch", stream: this.remoteStream, active });
    startWatch(this, active);
    this.update();
  }
  state() {
    this.control({ type: "webcam", active: !!camera });
    this.control({
      type: "screen",
      active: !!display,
      stream: display?.id,
      audio: !!display?.getAudioTracks().length,
    });
    voiceRings.tell(this);
    if (this.previewStream !== display?.id) previewSoon();
  }
  // One side hides its address, so only the way through the host can work.
  get hosted() {
    return this.hide || this.relayed === true;
  }
  scheduleRoute() {
    clearTimeout(this.routeTimer);
    const pc = this.pc;
    if (pc.getConfiguration().iceTransportPolicy === "relay") return;
    this.routeTimer = setTimeout(
      async () => {
        const secret = (d) => d?.sdp.match(/^a=ice-pwd:(.+)$/m)?.[1];
        const remote = pc.remoteDescription,
          password = secret(remote);
        if (this.hosted) {
          // Each new pair of passwords needs a new route, and there is no other way.
          if (pc.signalingState !== "stable") return;
          const pair = password + " " + secret(pc.localDescription);
          if (pair === this.routePair) return;
          this.routePair = pair;
        } else if (
          ["closed", "connected", "completed"].includes(pc.iceConnectionState)
        )
          return;
        try {
          const sdpMid = remote?.sdp.match(/^a=mid:(.+)$/m)?.[1];
          if (!password || !sdpMid) return;
          const route = await api.mediaRoute({
            id: this.user.id,
            password,
            hide: this.hide ? secret(pc.localDescription) : undefined,
          });
          if (!route || pc.signalingState === "closed") return;
          this.route = route;
          await pc.addIceCandidate({
            candidate: `candidate:47092 1 udp 16777215 ${route.address} ${route.port} typ relay`,
            sdpMid,
          });
        } catch (e) {
          console.warn("Room media route", e.message);
        }
      },
      this.hosted ? 0 : 2500,
    );
  }
  signal(data, local = false) {
    this.queue = this.queue
      .then(async () => {
        const pc = this.pc;
        if (pc.signalingState === "closed") return;
        if (data.ice) {
          // Trying their address would show them this one.
          if (this.hide) return;
          if (!pc.remoteDescription) this.ice.push(data.ice);
          else await pc.addIceCandidate(data.ice);
          return;
        }
        if (!local) {
          this.relayed = data.relayed === true;
          // They can't be reached through this side's own relay, only through
          // the host. This address stays hidden there too.
          const switched =
            this.relayed &&
            pc.getConfiguration().iceTransportPolicy === "relay";
          if (switched) {
            this.hide = true;
            pc.setConfiguration(iceConfig(true));
          }
          await pc.setRemoteDescription(
            this.hide ? withoutAddresses(data.description) : data.description,
          );
          this.scheduleRoute();
          // A leftover from an earlier connection must not stop this one.
          for (const ice of this.ice.splice(0))
            await pc
              .addIceCandidate(ice)
              .catch((e) => console.warn("Peer address", e.message));
          if (data.description.type === "answer") {
            // The offer was made for the relay, so make another one.
            if (switched) {
              pc.restartIce();
              this.signal({ init: true }, true);
            }
            this.update();
            return;
          }
          for (const t of pc.getTransceivers()) t.direction = "sendrecv";
        }
        const codecs = await acceleration;
        preferVideo(pc, codecs, data.codecs);
        await describeLocal(pc);
        const description = pc.localDescription.toJSON();
        this.send(
          this.hide
            ? {
                codecs,
                relayed: true,
                description: withoutAddresses(description),
              }
            : { codecs, description },
        );
        if (this.hosted) this.scheduleRoute();
        this.update();
      })
      .catch((e) => console.warn("Peer negotiation", e.message));
  }
  update() {
    this.levels();
    cameraTile(this);
    for (const t of this.pc.getTransceivers()) {
      const video = t.receiver.track.kind === "video";
      // Re-read demand after each pending replaceTrack, including fast stop/restart.
      {
        const sender = t.sender;
        this.changes = (this.changes || Promise.resolve())
          .then(async () => {
            if (this.pc.signalingState === "closed") return;
            const next = this.isCamera(t)
              ? camera?.getVideoTracks()[0] || null
              : this.isGame(t)
                ? this.requested
                  ? display?.getAudioTracks()[0] || null
                  : null
                : video
                  ? this.requested && !this.native
                    ? screenTrack()
                    : null
                  : sameZone(users.find((u) => u.id === this.user.id))
                    ? voiceTrack()
                    : null;
            if (!video) await limitAudio(sender, this.isGame(t));
            if (sender.track === next) return;
            await sender.replaceTrack(next);
            if (video && next && !this.isCamera(t))
              await configure(sender, this.hosted);
          })
          .catch((e) => {
            console.warn("Media sender", e.message);
            notice(tr("Could not configure media for {0}", this.user.name));
          });
      }
    }
    if (this.sharing && this.watching && this.video && !this.remove)
      this.remove = playback(this);
    if ((!this.sharing || !this.watching) && this.remove) {
      this.remove();
      this.remove = null;
    }
    streamPanel();
  }
  close() {
    startWatch(this, false);
    this.requested = false;
    endNative(this);
    this.camLive = false;
    cameraTile(this);
    clearPreview(this);
    this.remove?.();
    this.disconnectVoice();
    this.gameInput = this.game.srcObject = null;
    clearTimeout(this.retryIce);
    clearTimeout(this.routeTimer);
    api.mediaRoute({ id: this.user.id }).catch(() => {});
    this.pc.close();
  }
}
// These cues go only to local playback, never the outbound voice mix.
async function voiceCue(notes) {
  if (!prefs.volume) return;
  const temporary = !context;
  let ac;
  try {
    ac = context || new AudioContext();
    if (temporary) {
      await setOutput(ac, prefs.output);
      await ac.resume();
    }
    const start = ac.currentTime;
    notes.forEach((f, i) => {
      const osc = ac.createOscillator(),
        gain = ac.createGain(),
        t = start + i * 0.085;
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(prefs.volume * 0.00085, t + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  } catch {
  } finally {
    if (temporary && ac) setTimeout(() => ac.close().catch(() => {}), 500);
  }
}
let indicating = false;
function updateMedia() {
  syncCallTimers();
  for (const p of peers.values()) {
    p.update();
    p.state();
  }
  streamPanel();
  $("voice").hidden = !mic;
  label(
    "mic",
    muted ? tr("Unmute mic") : tr("Mute mic"),
    muted ? "mic-off" : "mic",
  );
  label(
    "share",
    display ? tr("Stop sharing") : tr("Share screen"),
    "monitor-up",
  );
  $("mic").disabled = !mic;
  $("mic").classList.toggle("muted", !!mic && muted);
  $("mic").setAttribute("aria-pressed", String(!!mic && muted));
  if (indicating !== !!display) {
    indicating = !!display;
    api.liveDot(indicating).catch(() => {});
  }
  $("share").classList.toggle("active", !!display);
  $("voice").classList.toggle("active", !!mic);
  goLiveState();
}
function hangup() {
  voiceChain?.stop();
  voiceChain = null;
  localLevel = 0;
  mic?.getTracks().forEach((t) => t.stop());
  mic = null;
  registerMute();
  muted = false;
  holding = globalHold = false;
  $("micCut").hidden = true;
  context?.close();
  context = mix = null;
  applyVoice();
  if (me) api.send({ type: "voice", active: false });
  updateMedia();
}
$("voice").onclick = () => {
  if (mic) hangup();
};
async function joinVoice(quiet = false) {
  if (mic || $("voice").disabled) return;
  const session = me;
  $("voice").disabled = true;
  let stream, ac;
  try {
    await loadCleanup();
    stream = await openInput(prefs);
    if (session !== me) {
      tracksOff(stream);
      return;
    }
    // RNNoise works on 48 kHz audio, whatever the output device uses.
    ac = new AudioContext({ sampleRate: 48000 });
    await setOutput(ac, prefs.output);
    await ac.resume();
    await prepareVoice(ac);
    if (session !== me) {
      tracksOff(stream);
      ac.close();
      return;
    }
    context = ac;
    muted = prefs.joinMuted || quiet === true;
    mix = ac.createMediaStreamDestination();
    boardGain = ac.createGain();
    boardGain.connect(mix);
    boardGain.connect(ac.destination);
    connectInput(stream);
    registerMute();
    voiceCue([392, 587, 784]);
    api.send({ type: "voice", active: true, zone: $("zone").value });
    updateMedia();
  } catch (e) {
    tracksOff(stream);
    if (ac && ac !== context) ac.close();
    hangup();
    notice(tr("Check microphone permission and audio devices in Settings."));
  } finally {
    $("voice").disabled = false;
  }
}
$("mic").onclick = () => {
  muted = !muted;
  voiceCue(muted ? [622, 415] : [415, 622]);
  applyVoice();
  updateMedia();
};
function stopShare() {
  endAppSound();
  finishRecording(false);
  resetEncoder();
  clearInterval(reportTimer);
  stopPreviews();
  for (const p of peers.values()) {
    p.requested = false;
    endNative(p);
    p.report = null;
    p.info = "";
  }
  tracksOff(display);
  display = null;
  updateMedia();
}
function stopMedia() {
  stopGaming();
  deaf = false;
  hangup();
  stopShare();
}
function play(buffer) {
  if (!context) return;
  const src = context.createBufferSource(),
    gain = context.createGain();
  gain.gain.value = 0.45;
  src.buffer = buffer;
  src.connect(gain);
  gain.connect(boardGain);
  src.start();
}
function effect(notes, wave, ctx = context, output = boardGain) {
  notes.forEach((f, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + i * 0.16;
    osc.type = wave;
    osc.frequency.value = f;
    osc.frequency.exponentialRampToValueAtTime(f * 0.86, t + 0.22);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.31);
    osc.connect(gain);
    gain.connect(output);
    osc.start(t);
    osc.stop(t + 0.32);
  });
}
$("sounds").onclick = () => {
  if (!mic) return notice(tr("Click a voice room to play sounds."));
  const c = modal(tr("Soundboard"));
  c.append(
    el(
      "p",
      tr(
        "Sounds play for everyone in your voice channel, even with your mic muted.",
      ),
    ),
  );
  const g = el("div", null, "grid");
  c.append(g);
  for (const [name, notes, wave] of effects)
    button(g, name, () => {
      if (context) effect(notes, wave);
    });
  const file = el("input");
  file.type = "file";
  file.accept = "audio/*";
  file.hidden = true;
  c.append(file);
  button(
    c,
    tr("Add a meme clip from this computer"),
    () => file.click(),
    "plus",
  );
  file.onchange = async () => {
    const f = file.files[0];
    if (!f || !context) return;
    try {
      const buffer = await context.decodeAudioData(await f.arrayBuffer());
      await saveClip(f.name, f);
      clips.set(f.name, buffer);
      $("sounds").onclick();
    } catch {
      c.append(el("p", tr("Unable to open this audio file. Try WAV or MP3.")));
    }
  };
  for (const [name, b] of clips) button(g, name, () => playClip(b));
  if (prefs.boardKeys)
    Array.from(g.children)
      .slice(0, 9)
      .forEach((b, i) =>
        b.append(el("small", forKeys(tr(" Ctrl+Alt+{0}", i + 1)))),
      );
  for (const name of clips.keys())
    button(c, tr("Remove {0}", name), async () => {
      await saveClip(name, null);
      clips.delete(name);
      $("sounds").onclick();
    });
};
const clips = new Map();

const effects = [
  [tr("📯  Air horn"), [440, 440, 440, 660, 660], "sawtooth"],
  [tr("🎺  Sad trombone"), [390, 370, 350, 260], "triangle"],
  [tr("🪙  Power up"), [520, 660, 790, 1040], "square"],
  [tr("💥  Bass drop"), [130, 90, 58, 43], "sine"],
  [tr("👾  Game over"), [440, 330, 220, 110], "square"],
  [tr("🎉  Victory"), [392, 392, 392, 523, 659], "triangle"],
];
