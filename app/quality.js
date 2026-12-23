"use strict";
// One measurement of each connection, shared by the signal icons, the Stats
// dialog and the connection check.
const linkQuality = (() => {
  const EVERY = 5000,
    WINDOW = 5000,
    order = ["poor", "fair", "good"];
  const words = { good: tr("Good"), fair: tr("Fair"), poor: tr("Weak") };
  const limits = { rtt: [90, 200], loss: [0.01, 0.04] };
  // ease below 1 asks for a clear improvement before calling it better.
  function rate({ rtt, loss }, ease = 1) {
    if (!Number.isFinite(rtt)) return null;
    const worst = (i) =>
      rtt > limits.rtt[i] * ease || (loss ?? 0) > limits.loss[i] * ease;
    return worst(1) ? "poor" : worst(0) ? "fair" : "good";
  }
  const median = (list) => {
    const s = [...list].sort((a, b) => a - b);
    return s.length % 2
      ? s[(s.length - 1) / 2]
      : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  // Keeps one odd sample from changing the grade. A new grade needs two
  // samples in a row, and getting better also needs some margin.
  function smoother(gap = EVERY * 0.8) {
    let recent = [],
      last = -Infinity,
      shown = null,
      rtt = null,
      doubt = 0;
    return (sample, time) => {
      if (Number.isFinite(sample.rtt) && time - last >= gap) {
        last = time;
        recent = [...recent, sample.rtt].slice(-3);
        rtt = median(recent);
        // One reading decides alone only when there is nothing to compare to.
        const seen = { rtt: sample.rtt, loss: sample.loss };
        let next = rate(seen);
        if (shown && order.indexOf(next) > order.indexOf(shown)) {
          next = rate(seen, 0.85);
          if (order.indexOf(next) < order.indexOf(shown)) next = shown;
        }
        if (!shown || next === shown) {
          shown = next;
          doubt = 0;
        } else if (++doubt >= 2) {
          shown = next;
          doubt = 0;
        }
      }
      return { level: shown, rtt };
    };
  }
  // Totals only ever grow, so recent loss is the difference over a few seconds.
  function recentLoss(history, now) {
    const { time, lost, got } = now,
      last = history.at(-1);
    if (last && (got < last.got || lost < last.lost - 50)) history.length = 0;
    history.push({ time, lost, got });
    while (history.length > 2 && history[1].time <= time - WINDOW)
      history.shift();
    const from = history[0],
      missing = Math.max(0, lost - from.lost),
      count = missing + got - from.got;
    // A handful of packets says nothing about loss.
    return count >= 20 ? missing / count : null;
  }
  function read(stats, route) {
    const vals = [...stats.values()];
    const chosen = vals.find(
      (v) => v.type === "transport",
    )?.selectedCandidatePairId;
    const pair =
      (chosen && stats.get(chosen)) ||
      vals.find(
        (v) =>
          v.type === "candidate-pair" && v.state === "succeeded" && v.nominated,
      );
    const rtp = vals.filter((v) => v.type === "inbound-rtp"),
      sum = (k) => rtp.reduce((s, v) => s + (v[k] || 0), 0);
    let path = null;
    if (pair) {
      const remote = stats.get(pair.remoteCandidateId);
      path =
        route && remote?.port === route.port && remote.address === route.address
          ? "host"
          : [pair.localCandidateId, pair.remoteCandidateId].some(
                (id) => stats.get(id)?.candidateType === "relay",
              )
            ? "turn"
            : "direct";
    }
    const rtt = pair?.currentRoundTripTime * 1000;
    return {
      vals,
      pair,
      path,
      rtt: Number.isFinite(rtt) ? rtt : null,
      lost: sum("packetsLost"),
      got: sum("packetsReceived"),
    };
  }
  const states = new WeakMap(),
    link = { grade: smoother(), rtt: null, level: null };
  async function sample(p) {
    const now = read(await p.pc.getStats(), p.route),
      time = performance.now();
    let s = states.get(p);
    if (!s)
      states.set(p, (s = { since: time, history: [], grade: smoother() }));
    const before = s.pair;
    s.pair = now.pair;
    const speed = (k) =>
      before?.id === now.pair?.id && now.pair?.timestamp > before?.timestamp
        ? ((now.pair[k] - before[k]) * 0.008) /
          (now.pair.timestamp - before.timestamp)
        : null;
    const loss = recentLoss(s.history, { time, ...now });
    if (["connected", "completed"].includes(p.pc.iceConnectionState)) {
      if (s.path && s.path !== now.path) s.grade = smoother();
      s.up = true;
      s.path = now.path;
      Object.assign(s, s.grade({ rtt: now.rtt, loss }, time));
    } else {
      if (s.up) s.since = time;
      s.up = false;
      s.level = s.path = null;
    }
    s.loss = loss;
    return {
      ...now,
      ...s,
      loss,
      up: speed("bytesSent"),
      down: speed("bytesReceived"),
    };
  }
  const delay = (ms) =>
    ms >= 4000 ? tr("over 4 seconds") : Math.max(1, Math.round(ms)) + " ms";
  // What the icon says for a person, or for you and the host.
  function describe(s, own, time = performance.now()) {
    if (own)
      return (
        s.level && {
          look: s.level,
          text: tr(
            "{0} connection to the host, {1}",
            words[s.level],
            delay(s.rtt),
          ),
        }
      );
    if (s?.level)
      return {
        look: s.level,
        hosted: s.path === "host",
        text: tr(
          "{0} connection{1}, {2}{3}",
          words[s.level],
          s.path === "host"
            ? tr(" through the host")
            : s.path === "turn"
              ? tr(" through your TURN relay")
              : "",
          delay(s.rtt),
          s.loss >= 0.005 ? tr(", {0}% lost", Math.round(s.loss * 100)) : "",
        ),
      };
    return s && !s.up && time - s.since > 20000
      ? {
          look: "none",
          text: tr(
            "No connection for voice or streams. Chat goes through the host",
          ),
        }
      : { look: "measuring", text: tr("Measuring the connection") };
  }
  const NS = "http://www.w3.org/2000/svg";
  // Filled bars count up. Dots mean measuring, a cross means no connection.
  function picture(look, hosted) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 16 12");
    const add = (tag, attrs) => {
      const e = document.createElementNS(NS, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      svg.append(e);
    };
    if (look === "measuring")
      for (const cx of [4, 8, 12]) add("circle", { cx, cy: 9, r: 1.4 });
    else if (look === "none")
      add("path", { class: "cross", d: "M4 2l8 8M12 2l-8 8" });
    else
      for (let i = 0; i < 3; i++)
        add("rect", {
          class: i <= order.indexOf(look) ? "on" : "off",
          x: 1.5 + i * 5,
          y: 8 - i * 3,
          width: 3,
          height: 3 + i * 3,
          rx: 1,
        });
    if (hosted) add("circle", { class: "hop", cx: 3, cy: 2.8, r: 1.8 });
    return svg;
  }
  function show(row, view) {
    let badge = row.querySelector(":scope > .signal");
    if (!view) return badge?.remove();
    if (!badge) {
      badge = el("span", null, "signal");
      badge.setAttribute("role", "img");
      row.append(badge);
    }
    const look = view.look + (view.hosted ? tr(" hosted") : "");
    if (badge.dataset.look !== look) {
      badge.dataset.look = look;
      badge.replaceChildren(picture(view.look, view.hosted));
    }
    if (badge.title !== view.text) {
      badge.title = view.text;
      badge.setAttribute("aria-label", view.text);
    }
  }
  function draw() {
    if (typeof document === "undefined") return;
    timer ??= setInterval(tick, EVERY);
    for (const row of document.querySelectorAll(
      "#people [data-speaker], #members [data-speaker]",
    )) {
      const id = row.dataset.speaker,
        p = peers.get(id);
      show(
        row,
        id === me
          ? !host && describe(link, true)
          : p && describe(states.get(p)),
      );
    }
  }
  let timer,
    busy = false,
    session = null;
  function forget() {
    Object.assign(link, { grade: smoother(), rtt: null, level: null });
  }
  async function tick() {
    if (!me) {
      clearInterval(timer);
      timer = undefined;
      session = null;
      return forget();
    }
    if (session !== me) {
      session = me;
      forget();
    }
    if (busy) return;
    busy = true;
    try {
      // This also asks the host for a new time. Its answer arrives below.
      if (!(await api.pulse())) return;
      await Promise.all(
        [...peers.values()].map((p) => sample(p).catch(() => {})),
      );
      if (me) draw();
    } catch {
    } finally {
      busy = false;
    }
  }
  const waiting = new Set();
  // The host's answer time, measured by the main process.
  function latency(ms) {
    if (!me || !Number.isFinite(ms) || ms < 0) return;
    Object.assign(link, link.grade({ rtt: ms, loss: 0 }, performance.now()));
    waiting.forEach((ok) => ok(ms));
    draw();
  }
  function hostLatency(limit = 5000) {
    return new Promise((resolve) => {
      const done = (ms) => {
        clearTimeout(t);
        waiting.delete(done);
        resolve(ms);
      };
      const t = setTimeout(() => done(null), limit);
      waiting.add(done);
      api.pulse(true).catch(() => done(null));
    });
  }
  return {
    rate,
    smoother,
    recentLoss,
    read,
    sample,
    describe,
    draw,
    tick,
    latency,
    hostLatency,
  };
})();
if (typeof module !== "undefined") module.exports = linkQuality;
