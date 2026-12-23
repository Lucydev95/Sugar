"use strict";
// "Check my connection" and the diagnostic report. Nothing here runs or leaves
// this computer until the person presses a button.
const closedTexts = {
  address: tr(
    "No computer was found at the invite's address. Check the invite for typing mistakes, and that you are online.",
  ),
  refused: tr(
    "The host's computer answered, but no server is open on that port. Ask the host if Sugar is still hosting.",
  ),
  timeout: tr(
    "The host did not answer. Its computer may be off, or a firewall or router may be blocking the port. An internet invite avoids most router problems.",
  ),
  unreachable: tr(
    "This computer can't reach the host's network. Check that you are online, or on the same VPN or home network as the host.",
  ),
  certificate: tr(
    "The server at that address is not the one in this invite. Ask the host for a new invite.",
  ),
  notSugar: tr(
    "Something other than Sugar answered at that address. Check the port in the invite.",
  ),
  refusedInvite: tr(
    "The host did not accept this invite. It may have expired, been used up or been revoked. A very old version of Sugar can cause this too.",
  ),
  silent: tr(
    "The host answered but did not let you in within 12 seconds. It may be overloaded. Try again.",
  ),
  dropped: tr(
    "The connection was closed before it was ready. Ask the host if Sugar is still hosting, then try again.",
  ),
  lost: tr(
    "The connection to the host was lost. The host may have stopped, or one of you lost the network.",
  ),
};
const closedText = (reason) =>
  tr(
    "Disconnected. {0}",
    Object.hasOwn(closedTexts, reason)
      ? closedTexts[reason]
      : tr("Check the invite, host and firewall."),
  );

const checkTitles = {
  internet: tr("Internet"),
  udp: tr("Direct traffic (UDP)"),
  nat: tr("Your router"),
  turn: tr("Your TURN relay"),
  relay: tr("Internet invites"),
  ipv6: "IPv6",
  hosting: tr("Your server"),
  host: tr("Connection to the host"),
  peers: tr("Connections to people"),
};
// Turns measurements into rows. A missing measurement is still running, null
// means it does not apply. "bad" is a finding, "unknown" is not one.
function judgeConnection(f) {
  const rows = [];
  const row = (id, status, code, text, help) =>
    rows.push({ id, status, code, text, help });
  const wait = (id) => row(id, "pending", "", tr("Checking…"));
  const relays = f.relay?.reached > 0;
  const online =
    f.internet?.ok || f.udp?.answered > 0 || relays
      ? true
      : f.internet && f.udp && f.relay
        ? false
        : undefined;
  const offline = (id, what) =>
    row(
      id,
      "unknown",
      "offline",
      tr("Could not tell. {0} needs a working internet connection.", what),
    );

  if (f.internet?.ok) row("internet", "good", "online", tr("You are online."));
  else if (online === undefined && f.internet?.adapters !== false)
    wait("internet");
  else if (online)
    row(
      "internet",
      "note",
      "partly",
      tr("You are online, but github.com did not answer."),
      tr("Sugar's update checks may not work. Voice and chat don't need it."),
    );
  else if (f.internet.adapters === false)
    row(
      "internet",
      "bad",
      "no-network",
      tr("This computer is not connected to a network."),
      tr("Connect to Wi-Fi or plug in a network cable, then check again."),
    );
  else if (f.internet.why === "name")
    row(
      "internet",
      "bad",
      "no-names",
      tr("You seem to be offline. Internet addresses could not be looked up."),
      tr(
        "Open a website to compare. If that fails too, restart your router. People on your own network can still join you with a direct invite.",
      ),
    );
  else
    row(
      "internet",
      "bad",
      "no-answer",
      tr("You seem to be offline. Nothing on the internet answered."),
      tr(
        "Open a website to compare. If websites work, a firewall is stopping Sugar. Allow Sugar in it.",
      ),
    );

  if (!f.udp) wait("udp");
  else if (f.udp.answered)
    row(
      "udp",
      "good",
      "works",
      tr("Works. Voice and streams can travel directly."),
    );
  else if (online === undefined) wait("udp");
  else if (!online) offline("udp", tr("This check"));
  else if (f.udp.denied)
    row(
      "udp",
      "bad",
      "denied",
      tr("Blocked on this computer. The system refused to send it."),
      tr("Allow Sugar in this computer's firewall or security software."),
    );
  else if (f.udp.silent > 1)
    row(
      "udp",
      "bad",
      "blocked",
      tr(
        "Blocked. Other traffic works, but two separate servers got no answer this way.",
      ),
      tr(
        "This is common on work, school and hotel networks. Sugar sends voice and streams through the host instead, which adds delay. A TURN relay over TLS or another network can help.",
      ),
    );
  else
    row(
      "udp",
      "unknown",
      "unclear",
      tr("Could not tell. A test server could not be found."),
      tr("Try again in a minute."),
    );

  if (!f.udp) wait("nat");
  else if (f.udp.nat === "open")
    row(
      "nat",
      "good",
      "open",
      tr(
        "No router is changing your address. Direct connections should work, unless a firewall blocks them.",
      ),
    );
  else if (f.udp.nat === "easy")
    row(
      "nat",
      "good",
      "easy",
      tr(
        "Friendly to direct connections. Most people can connect to you directly.",
      ),
    );
  else if (f.udp.nat === "strict")
    row(
      "nat",
      "note",
      "strict",
      tr(
        "Strict. It uses a different port for every connection, so some people can't connect to you directly.",
      ),
      tr(
        "Sugar goes through the host for them. If calls lag, try another network, turn off a VPN, or set up a TURN relay.",
      ),
    );
  else
    row(
      "nat",
      "unknown",
      "unclear",
      f.udp.answered
        ? tr(
            "Could not tell. This compares answers from two servers, and only one arrived.",
          )
        : tr(
            "Could not tell. This compares answers from two servers, and none arrived.",
          ),
    );

  if (f.turn === undefined) wait("turn");
  else if (!f.turn)
    row(
      "turn",
      "skip",
      "none",
      tr("Not set up. This is optional, and most people don't need it."),
    );
  else if (f.turn.ok)
    row("turn", "good", "works", tr("Works. It accepted your login."));
  else if (f.turn.why === "login")
    row(
      "turn",
      "bad",
      "login",
      tr("It answered but refused your login."),
      tr("Check the username and password under Network & updates."),
    );
  else if (f.turn.why === "setup")
    row(
      "turn",
      "bad",
      "setup",
      tr("Sugar could not use these relay settings."),
      tr("Check the TURN URL under Network & updates."),
    );
  else if (online === undefined) wait("turn");
  else if (!online)
    row(
      "turn",
      "unknown",
      "offline",
      tr("It did not answer, but you also seem to be offline."),
    );
  else
    row(
      "turn",
      "bad",
      "no-answer",
      tr(
        "It did not answer. The address may be wrong, the relay may be off, or a firewall may block it.",
      ),
      tr(
        "Check the TURN URL. If the relay supports TLS, a turns: address gets through more firewalls.",
      ),
    );

  if (!f.relay) wait("relay");
  else if (relays)
    row(
      "relay",
      f.relay.reached === f.relay.total ? "good" : "note",
      f.relay.reached === f.relay.total ? "works" : "some",
      f.relay.reached === f.relay.total
        ? tr("Works. All relays for internet invites answered.")
        : tr(
            "Works. {0} of {1} relays for internet invites answered.",
            f.relay.reached,
            f.relay.total,
          ),
      f.relay.reached === f.relay.total
        ? undefined
        : tr("Invites from hosts that use another relay may not connect."),
    );
  else if (f.relay.why.includes("certificate"))
    row(
      "relay",
      "bad",
      "intercepted",
      tr(
        "Something on this network is opening encrypted traffic, so internet invites can't connect.",
      ),
      tr(
        "Security software or a work or school network can do this. Try another network.",
      ),
    );
  else if (online === undefined) wait("relay");
  else if (!online) offline("relay", tr("Reaching the relays"));
  else
    row(
      "relay",
      "bad",
      "no-answer",
      tr(
        "Internet invites won't work right now. You are online, but no relay answered.",
      ),
      tr(
        "A firewall is probably blocking them, or the service is down. Try another network, or use a direct invite.",
      ),
    );

  if (!f.ipv6) wait("ipv6");
  else if (f.ipv6.ok)
    row(
      "ipv6",
      "good",
      "works",
      tr("Works. This can help direct connections."),
    );
  else if (!f.ipv6.has)
    row(
      "ipv6",
      "skip",
      "none",
      tr(
        "Your network doesn't offer it. That is common, and Sugar works without it.",
      ),
    );
  else if (online === undefined) wait("ipv6");
  else if (!online) offline("ipv6", tr("This check"));
  else
    row(
      "ipv6",
      "note",
      "no-answer",
      tr(
        "You have an IPv6 address, but it didn't get an answer. Sugar works without it.",
      ),
    );

  if (f.hosting === undefined) wait("hosting");
  else if (f.hosting) {
    const { port, listening, lan } = f.hosting,
      open = lan.filter((a) => a.ok).map((a) => a.address);
    if (!listening)
      row(
        "hosting",
        "bad",
        "not-listening",
        tr("Your server is not answering on port {0}.", port),
        tr("Stop hosting and open the server again."),
      );
    else if (!lan.length)
      row(
        "hosting",
        "note",
        "no-lan",
        tr(
          "Your server is running, but this computer has no network address for others to join.",
        ),
        tr("Connect to a network, or people can't reach you."),
      );
    else if (!open.length)
      row(
        "hosting",
        "note",
        "lan-blocked",
        tr(
          "Your server is running, but your own network address did not answer on port {0}.",
          port,
        ),
        tr(
          "Allow Sugar in this computer's firewall. Internet invites can still work.",
        ),
      );
    else
      row(
        "hosting",
        "good",
        "listening",
        tr(
          "Your server is running on port {0}. Addresses on your own network or VPN: {1}.",
          port,
          open.join(", "),
        ),
        tr(
          "This can't show if your router lets people in from outside. Internet invites don't need that.",
        ),
      );
  }

  if (f.host === undefined) wait("host");
  else if (f.host) {
    const { ms, level } = f.host;
    if (ms === null)
      row(
        "host",
        "unknown",
        "no-answer",
        tr("Could not measure it. The host may use an older version of Sugar."),
      );
    else
      row(
        "host",
        level === "good" ? "good" : "note",
        level,
        level === "good"
          ? tr("Good, {0} ms.", Math.max(1, Math.round(ms)))
          : level === "fair"
            ? tr(
                "Fair, {0} ms. Chat may lag a little.",
                Math.max(1, Math.round(ms)),
              )
            : tr(
                "Slow, {0} ms. Chat and joining may lag.",
                Math.max(1, Math.round(ms)),
              ),
        level === "good"
          ? undefined
          : tr(
              "Use a cable instead of Wi-Fi if you can, and pause large downloads.",
            ),
      );
  }

  if (f.peers === undefined) wait("peers");
  else if (f.peers?.length) {
    const lost = f.peers.filter((p) => p.look === "none").length,
      weak = f.peers.filter((p) => p.look === "poor").length,
      hosted = f.peers.filter((p) => p.path === "host").length,
      pending = f.peers.filter((p) => p.look === "measuring").length;
    row(
      "peers",
      lost || weak || hosted ? "note" : pending ? "unknown" : "good",
      lost
        ? "lost"
        : weak
          ? "weak"
          : hosted
            ? "hosted"
            : pending
              ? "measuring"
              : "good",
      lost
        ? tr("Not everyone has a working voice and stream connection to you.")
        : weak
          ? tr("Some connections are weak.")
          : hosted
            ? tr(
                "Working. Some people connect through the host, which adds delay.",
              )
            : pending
              ? tr("Some connections are still being set up.")
              : tr("Everyone has a direct or relayed connection to you."),
      weak && weak < f.peers.length
        ? tr("Only some are weak, so the cause may be on their side.")
        : undefined,
    );
  }
  return rows;
}
function connectionSummary(rows) {
  const has = (id, ...codes) =>
    rows.some((r) => r.id === id && codes.includes(r.code));
  if (rows.some((r) => r.status === "pending"))
    return tr("Checking your connection…");
  if (has("internet", "no-network"))
    return tr("This computer is not connected to a network.");
  if (has("internet", "no-names", "no-answer"))
    return tr("You seem to be offline, so most checks could not finish.");
  if (has("hosting", "not-listening"))
    return tr("Your server is not answering, so nobody can join it.");
  if (has("udp", "blocked", "denied"))
    return has("turn", "works")
      ? tr(
          "Direct traffic is blocked here. Your TURN relay can carry voice and streams instead.",
        )
      : tr(
          "You are online, but direct traffic is blocked. Voice and streams go through the host.",
        );
  if (has("relay", "no-answer", "intercepted"))
    return tr(
      "You are online, but internet invites won't work on this network.",
    );
  if (has("turn", "login", "setup", "no-answer"))
    return tr("Your connection works, but your TURN relay doesn't.");
  if (has("host", "poor")) return tr("Your connection to the host is slow.");
  if (has("peers", "lost", "weak"))
    return tr(
      "Your network looks fine, but some connections to people are weak.",
    );
  if (has("nat", "strict"))
    return tr(
      "Your connection works. Your router is strict, so some calls go through the host.",
    );
  if (rows.some((r) => r.status === "bad"))
    return tr("Something needs attention. See below.");
  if (rows.some((r) => r.status === "unknown"))
    return tr("No problems found, but some checks could not finish.");
  return tr("Your connection looks good.");
}

// Asks the relay for an address of its own, which needs a correct login.
function checkTurn(server, signal, limit = 8000) {
  if (!server) return Promise.resolve(null);
  return new Promise((resolve) => {
    let pc,
      why = "silent";
    const end = (result) => {
      clearTimeout(timer);
      pc?.close();
      resolve(result);
    };
    const timer = setTimeout(() => end({ ok: false, why }), limit);
    signal.addEventListener("abort", () => end({ ok: false, why }));
    try {
      pc = new RTCPeerConnection({
        iceServers: [server],
        iceTransportPolicy: "relay",
      });
      pc.onicecandidateerror = (e) => {
        if ([400, 401, 403, 438, 441].includes(e.errorCode)) why = "login";
      };
      pc.onicecandidate = ({ candidate }) => {
        if (!candidate) end({ ok: false, why });
        else if (candidate.type === "relay") end({ ok: true });
      };
      pc.createDataChannel("check");
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => end({ ok: false, why: "setup" }));
    } catch {
      end({ ok: false, why: "setup" });
    }
  });
}
async function checkPeople() {
  if (!me) return null;
  return Promise.all(
    [...peers.values()].map(async (p) => {
      const s = await linkQuality.sample(p).catch(() => null),
        { look, text } = linkQuality.describe(s);
      return {
        name: p.user.name,
        look,
        text,
        path: s?.path || null,
        rtt: s?.rtt ?? null,
        loss: s?.loss ?? null,
      };
    }),
  );
}
// Kept for the report until Sugar closes or the next check.
let lastCheck = null;
const checkMarks = {
  pending: ["…", tr("Checking")],
  good: ["✓", tr("Good")],
  note: ["!", tr("Worth knowing")],
  bad: ["✕", tr("Problem")],
  unknown: ["?", tr("Could not tell")],
  skip: ["–", tr("Not needed")],
};
async function runCheck(root) {
  root.replaceChildren();
  const summary = el("p", tr("Checking your connection…"), "checkSummary"),
    list = el("div", null, "checkList");
  summary.setAttribute("role", "status");
  root.append(summary, list);
  const stop = new AbortController(),
    facts = {};
  const alive = () =>
    root.isConnected && $("modal").open && summary.parentNode === root;
  // Closing the dialog or moving on ends the check.
  const watch = setInterval(() => {
    if (!alive()) stop.abort();
  }, 250);
  stop.signal.addEventListener("abort", () => api.netCheckStop());
  function paint() {
    if (!alive()) return;
    const rows = judgeConnection(facts);
    const text = connectionSummary(rows);
    if (summary.textContent !== text) summary.textContent = text;
    list.replaceChildren(
      ...rows.map((r) => {
        const [mark, spoken] = checkMarks[r.status],
          item = el("section"),
          sign = el("i", mark);
        item.dataset.check = r.id;
        item.dataset.status = r.status;
        sign.setAttribute("role", "img");
        sign.setAttribute("aria-label", spoken);
        sign.title = spoken;
        const body = el("div");
        body.append(el("b", checkTitles[r.id]), el("p", r.text));
        if (r.id === "peers")
          for (const p of facts.peers || [])
            body.append(el("small", p.name + ": " + p.text + "."));
        if (r.help) body.append(el("small", r.help));
        item.append(sign, body);
        return item;
      }),
    );
    return rows;
  }
  paint();
  root.scrollIntoView();
  const step = async (key, job, fallback) => {
    try {
      facts[key] = await job();
    } catch {
      facts[key] = fallback;
    }
    if (!stop.signal.aborted) paint();
  };
  try {
    await api.netCheck("begin");
    await Promise.all([
      step("internet", () => api.netCheck("internet"), { ok: false }),
      step("udp", () => api.netCheck("udp"), { answered: 0 }),
      step("ipv6", () => api.netCheck("ipv6"), { has: false }),
      step("relay", () => api.netCheck("relay"), { reached: 0, why: [] }),
      step("hosting", () => api.netCheck("hosting"), null),
      step("turn", () => checkTurn(relay?.server, stop.signal), null),
      step(
        "host",
        async () => {
          if (!me || host) return null;
          const ms = await linkQuality.hostLatency();
          return { ms, level: linkQuality.rate({ rtt: ms }) };
        },
        null,
      ),
      step("peers", checkPeople, null),
    ]);
    if (stop.signal.aborted || !alive()) return;
    lastCheck = {
      rows: paint().map(({ id, status, code }) => ({ id, status, code })),
      host: facts.host?.ms ?? null,
      peers: (facts.peers || []).map(({ look, path, rtt, loss }) => ({
        look,
        path,
        rtt,
        loss,
      })),
    };
  } finally {
    clearInterval(watch);
  }
}

// Everything the report must never contain. The main process removes these
// from the finished text, in case something slipped in.
function privateWords() {
  const words = [
    $("nickname").value,
    $("server").textContent,
    $("title").value,
    ...channels,
    ...(meta?.voice || []),
    ...users.flatMap((u) => [u.name, u.id, u.status, u.zone]),
    ...[...$("zone").options].flatMap((o) => [o.textContent, o.value]),
    ...[relay?.server].flatMap((s) =>
      s ? [s.urls, s.username, s.credential] : [],
    ),
    prefs.input,
    prefs.output,
    host?.invite,
    lastInvite,
    lastPassword,
  ];
  return [...new Set(words)]
    .filter((w) => typeof w === "string" && w)
    .map((w) => w.slice(0, 400))
    .slice(0, 2000);
}
async function reportFacts() {
  const kinds = { audioinput: 0, audiooutput: 0, videoinput: 0 };
  const list = await devices.enumerateDevices().catch(() => []);
  for (const d of list)
    if (d.kind in kinds && !["default", "communications"].includes(d.deviceId))
      kinds[d.kind]++;
  return {
    room: me
      ? {
          members: users.length,
          text: channels.length,
          voice: meta?.voice?.length || 0,
          inVoice: !!mic,
          sharing: !!display,
        }
      : null,
    devices: kinds,
    settings: prefs,
    check: lastCheck,
    hide: [...privateWords(), ...list.map((d) => d.label).filter(Boolean)],
  };
}
async function showReport(root) {
  root.replaceChildren(el("p", tr("Collecting details…")));
  const holder = root.firstChild;
  let text;
  try {
    text = await api.report(await reportFacts());
  } catch {
    holder.textContent = tr("The report could not be made. Try again.");
    return;
  }
  if (holder.parentNode !== root) return;
  root.replaceChildren(
    el(
      "p",
      tr(
        "This is the whole report. Names, addresses, invites, messages and passwords are left out. Sugar does not send it anywhere.",
      ),
    ),
  );
  if (!lastCheck)
    root.append(
      el("small", tr("Run Check my connection first to include its results.")),
    );
  const view = el("pre", text, "reportText");
  view.id = "reportText";
  view.tabIndex = 0;
  view.setAttribute("role", "region");
  view.setAttribute("aria-label", tr("Report text"));
  const said = el("small");
  said.setAttribute("role", "status");
  const row = group(root, "checkActions");
  root.insertBefore(view, row);
  button(
    row,
    tr("Save report"),
    async () => {
      try {
        if (await api.saveReport()) said.textContent = tr("Report saved.");
      } catch {
        said.textContent = tr(
          "The report could not be saved. Try another folder.",
        );
      }
    },
    "check",
  ).id = "saveReport";
  button(
    row,
    tr("Copy report"),
    async () => {
      await api.copy(text);
      said.textContent = tr("Report copied.");
    },
    "copy",
  ).id = "copyReport";
  root.append(said);
  root.scrollIntoView();
}
// The two buttons, with their results in place so open settings stay as they are.
function connectionTools(root) {
  const box = group(root, "connectionTools");
  box.append(el("h4", tr("Connection help")));
  const row = group(box, "checkActions"),
    note = el(
      "small",
      tr(
        "The check contacts github.com, the STUN servers stun.l.google.com and stun.cloudflare.com, the four Iroh relays used for internet invites, and your TURN relay if you set one. They can see your IP address. It only runs when you press the button. The report stays on this computer.",
      ),
    ),
    result = el("div", null, "checkResult");
  const check = button(
    row,
    tr("Check my connection"),
    async () => {
      check.disabled = true;
      try {
        await runCheck(result);
      } catch {
        if (result.isConnected)
          result.replaceChildren(
            el("p", tr("The check could not finish. Try again.")),
          );
      } finally {
        check.disabled = false;
      }
    },
    "radio",
  );
  check.id = "checkConnection";
  button(row, tr("Diagnostic report"), () => showReport(result), "copy").id =
    "makeReport";
  box.append(note, result);
}
if (typeof module !== "undefined")
  module.exports = {
    judgeConnection,
    connectionSummary,
    closedText,
    closedTexts,
    checkTitles,
  };
