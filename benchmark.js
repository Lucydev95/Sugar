"use strict";
// Measures startup, processor time and memory of the real app.
//   node benchmark.js                       this version, about two minutes
//   BASE=/path/to/other/app node benchmark.js   both versions, taking turns
// RUNS   starts per version and profile (default 7, 0 skips them)
// ROUNDS repeats of every scene (default 1, or 3 with BASE)
// SCENES names from the list below, separated by semicolons
// SECS   length of one processor time window (default 20)
// The app is driven from a small script loaded into it, not from a debugger,
// because an attached debugger has its own cost.
const net = require("node:net"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { spawn } = require("node:child_process");

/* ---- Inside the app, loaded with -r ---- */
function insideApp(address) {
  const { app } = require("electron");
  const out = net.connect(address),
    marks = { js: Date.now() };
  let win,
    text = "";
  const say = (m) => out.write(JSON.stringify(m) + "\n");
  out.on("error", () => {});
  app.once("browser-window-created", (_, w) => {
    win = w;
    marks.created = Date.now();
    // The window may already be visible, so look instead of only listening.
    const look = setInterval(() => {
      if (w.isDestroyed()) return clearInterval(look);
      if (!w.isVisible()) return;
      marks.shown = Date.now();
      clearInterval(look);
    }, 2);
    // Usable means: every script has run and the page has been painted.
    w.webContents.once("did-finish-load", async () => {
      Object.assign(
        marks,
        await w.webContents.executeJavaScript(`new Promise(async (ok) => {
          let paint;
          while (!(paint = performance.getEntriesByName("first-contentful-paint")[0]))
            await new Promise((r) => setTimeout(r, 5));
          const nav = performance.getEntriesByType("navigation")[0];
          const at = (n) => Math.round(performance.timeOrigin + n);
          ok({ page: at(0), scripts: at(nav.domContentLoadedEventEnd),
               painted: at(paint.startTime),
               usable: at(Math.max(nav.domContentLoadedEventEnd, paint.startTime)) });
        })`),
      );
      while (!marks.shown) await new Promise((r) => setTimeout(r, 5));
      say({ marks });
    });
  });
  out.setEncoding("utf8");
  out.on("data", async (d) => {
    text += d;
    const lines = text.split("\n");
    text = lines.pop();
    for (const line of lines) {
      const { id, page, main } = JSON.parse(line);
      try {
        const value = page
          ? await win.webContents.executeJavaScript(page, true)
          : await new Function("win", "app", "return (" + main + ")(win, app)")(
              win,
              app,
            );
        say({ id, value: value ?? null });
      } catch (e) {
        say({ id, error: String(e?.message || e) });
      }
    }
  });
}
if (process.versions.electron) return insideApp(process.env.BENCH_SOCKET);

/* ---- Outside ---- */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-bench-"));
const exe = process.env.EXE || path.resolve("linux/electron");
const versions = [["new", path.resolve("app")]];
if (process.env.BASE) versions.unshift(["old", path.resolve(process.env.BASE)]);
const secs = Number(process.env.SECS || 20),
  runs = Number(process.env.RUNS ?? 7),
  rounds = Number(process.env.ROUNDS || (process.env.BASE ? 3 : 1));
let count = 0;
const running = new Set();

async function launch(app, profile) {
  const socket = path.join(root, "s" + ++count);
  const waiting = new Map();
  let link,
    next = 0,
    text = "",
    started;
  const server = net.createServer((s) => {
    link = s;
    s.setEncoding("utf8");
    s.on("error", () => {});
    s.on("data", (d) => {
      text += d;
      const lines = text.split("\n");
      text = lines.pop();
      for (const line of lines) {
        const m = JSON.parse(line);
        if (m.marks) started(m.marks);
        else {
          const job = waiting.get(m.id);
          waiting.delete(m.id);
          m.error ? job.no(Error(m.error)) : job.ok(m.value);
        }
      }
    });
  });
  await new Promise((ok) => server.listen(socket, ok));
  const ready = new Promise((ok) => (started = ok));
  const at = Date.now();
  const child = spawn(
    exe,
    [
      "-r",
      __filename,
      app,
      "--no-sandbox",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + profile,
    ],
    { stdio: "ignore", env: { ...process.env, BENCH_SOCKET: socket } },
  );
  running.add(child);
  const gone = new Promise((ok) => child.once("exit", ok));
  child.once("exit", () => running.delete(child));
  const marks = await Promise.race([
    ready,
    wait(40000).then(() => {
      throw Error("The app did not start");
    }),
  ]);
  for (const k of Object.keys(marks)) marks[k] -= at;
  const ask = (what, code) =>
    new Promise((ok, no) => {
      const id = ++next;
      waiting.set(id, { ok, no });
      link.write(JSON.stringify({ id, [what]: String(code) }) + "\n");
    });
  const c = {
    pid: child.pid,
    marks,
    page: (code) => ask("page", code),
    main: (fn) => ask("main", fn),
    async until(code) {
      for (let i = 0; i < 300; i++) {
        if (await c.page("!!(" + code + ")")) return;
        await wait(100);
      }
      throw Error("Timed out: " + code);
    },
    async close() {
      child.kill("SIGTERM");
      const done = await Promise.race([gone.then(() => 1), wait(5000)]);
      if (!done) child.kill("SIGKILL");
      await gone;
      server.close();
    },
  };
  return c;
}

/* ---- /proc ---- */
function tree(pid) {
  const parents = new Map();
  for (const p of fs.readdirSync("/proc"))
    if (/^\d+$/.test(p))
      try {
        const stat = fs.readFileSync("/proc/" + p + "/stat", "utf8");
        const f = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
        parents.set(+p, { parent: +f[1], cpu: +f[11] + +f[12] });
      } catch {}
  const out = new Map();
  const inside = (p) => {
    for (let i = 0; p > 1 && i < 20; i++, p = parents.get(p)?.parent)
      if (p === pid) return true;
    return false;
  };
  for (const [p, { cpu }] of parents)
    if (inside(p)) out.set(p, { cpu, kind: kindOf(p) });
  return out;
}
function kindOf(pid) {
  try {
    const cmd = fs.readFileSync("/proc/" + pid + "/cmdline", "utf8");
    if (cmd.includes("rally-core")) return "room";
    const type = /--type=([\w-]+)/.exec(cmd)?.[1] || "main";
    return type === "gpu-process"
      ? "draw"
      : type === "renderer"
        ? "page"
        : type === "main"
          ? "main"
          : "other";
  } catch {
    return "other";
  }
}
// Pages shared between processes are divided between them, so sums are honest.
function memory(pids) {
  const out = { all: 0 };
  for (const [p, { kind }] of pids)
    try {
      const text = fs.readFileSync("/proc/" + p + "/smaps_rollup", "utf8");
      const mb = +/^Pss:\s+(\d+)/m.exec(text)[1] / 1024;
      out.all += mb;
      out[kind] = (out[kind] || 0) + mb;
    } catch {}
  return out;
}
const tick = 100; // USER_HZ, fixed at 100 for programs on Linux.
async function sample(clients) {
  const before = clients.map((c) => tree(c.pid)),
    at = process.hrtime.bigint();
  await wait(secs * 1000);
  const after = clients.map((c) => tree(c.pid)),
    took = Number(process.hrtime.bigint() - at) / 1e9;
  const cpu = { all: 0 };
  after.forEach((pids, i) => {
    for (const [p, v] of pids) {
      const used =
        (((v.cpu - (before[i].get(p)?.cpu || 0)) / tick) * 1000) / took;
      cpu.all += used;
      cpu[v.kind] = (cpu[v.kind] || 0) + used;
    }
  });
  const ram = { all: 0 };
  for (const pids of after)
    for (const [k, v] of Object.entries(memory(pids)))
      ram[k] = (ram[k] || 0) + v;
  return { cpu, ram };
}

/* ---- Scenes ---- */
let port = 47700;
const face = (n) =>
  `(() => { const c = Object.assign(document.createElement("canvas"), { width: 96, height: 96 }), g = c.getContext("2d");
  g.fillStyle = "hsl(${n * 37} 70% 60%)"; g.fillRect(0, 0, 96, 96); g.fillStyle = "#fff"; g.fillRect(${n % 60}, 20, 30, 50);
  return c.toDataURL("image/webp", .8); })()`;
const scenes = {
  async home(open) {
    return [await open()];
  },
  async "home, in tray"(open) {
    const a = await open();
    await a.main((win) => win.hide());
    return [a];
  },
  async "room alone"(open) {
    return [await host(open)];
  },
  async "room alone, in tray"(open) {
    const a = await host(open);
    await a.main((win) => win.hide());
    return [a];
  },
  async "big room"(open) {
    const a = await host(open);
    await fill(a);
    return [a];
  },
  async "two people, no voice"(open) {
    return pair(open);
  },
  async "voice, both muted"(open) {
    const both = await voice(open);
    for (const c of both)
      await c.page(
        '$("mic").getAttribute("aria-pressed") !== "true" && $("mic").click()',
      );
    return both;
  },
  async "voice, both talking"(open) {
    return voice(open);
  },
  async "voice, in tray"(open) {
    const both = await voice(open);
    for (const c of both) await c.main((win) => win.hide());
    return both;
  },
};
async function host(open) {
  const a = await open();
  await a.page(
    `$("nickname").value = "Mira"; $("title").value = "Bench"; $("port").value = ${++port}; $("start").click()`,
  );
  await a.until('!$("room").hidden && users.length');
  return a;
}
async function pair(open) {
  const a = await host(open),
    b = await open();
  const link = await a.page(
    'host.invite.replace(/\\/\\/[^:]+/, "//127.0.0.1")',
  );
  await b.page(
    `$("nickname").value = "Nova"; $("join").click(); $("url").value = ${JSON.stringify(link)}; $("start").click()`,
  );
  for (const c of [a, b])
    await c.until('[...peers.values()][0]?.dc?.readyState === "open"');
  return [a, b];
}
async function voice(open) {
  const both = await pair(open);
  for (const c of both)
    await c.page(
      `prefs.denoise = false; document.querySelector('[data-room="Lounge"]').click()`,
    );
  for (const c of both)
    await c.until("!!mic && !![...peers.values()][0].guard");
  return both;
}
// Members and posts arrive the way the room sends them, without 30 real people.
async function fill(a) {
  const users = await a.page(
    `Promise.all([${Array.from({ length: 30 }, (_, i) => face(i))}]).then((faces) => [
      ...users, ...faces.map((avatar, i) => ({ id: String(i).padStart(64, "0"), name: "Member " + i, avatar, voice: false, zone: "" })) ])`,
  );
  await a.main(
    `(win) => { const say = (m) => win.webContents.send("event", m);
      say({ type: "users", users: ${JSON.stringify(users)} });
      for (let i = 0; i < 500; i++) say({ type: "post", channel: "general", id: "bench-" + i,
        from: String(i % 30).padStart(64, "0"), name: "Member " + (i % 30), text: "Line " + i + " of a long evening.", time: 1.7e12 + i * 6e4 }); }`,
  );
  await a.until("posts.length >= 500 && users.length > 30");
  // Nobody answers for these members, so do not count calling them.
  await a.page("for (const p of peers.values()) p.close()");
}

/* ---- Report ---- */
const sorted = (a) => [...a].sort((x, y) => x - y);
const median = (a) => {
  const s = sorted(a),
    m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const show = (a) =>
  a.length > 1
    ? `${median(a).toFixed(0)} (${Math.min(...a).toFixed(0)}-${Math.max(...a).toFixed(0)})`
    : (a[0] ?? NaN).toFixed(0);
function table(title, head, rows) {
  console.log("\n" + title);
  const wide = head.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => r[i].length)),
  );
  for (const r of [head, ...rows])
    console.log(r.map((x, i) => x.padEnd(wide[i])).join("  "));
}
async function startup() {
  const results = {};
  for (const kind of ["fresh", "used"])
    for (let i = 0; i < runs; i++)
      // Take turns, and swap who goes first, so a busy moment hits both.
      for (const [name, app] of i % 2 ? [...versions].reverse() : versions) {
        const profile = path.join(
          root,
          kind === "fresh" ? "fresh" + ++count : "used-" + name,
        );
        if (kind === "used" && !i) await prepare(app, profile);
        const c = await launch(app, profile);
        const before = [...tree(c.pid).values()];
        c.marks.work = before.reduce((s, p) => s + p.cpu, 0) * (1000 / tick);
        await c.close();
        const r = (results[kind + " / " + name] ??= {});
        for (const [k, v] of Object.entries(c.marks)) (r[k] ??= []).push(v);
        r.blank ??= [];
        r.blank.push(Math.max(0, c.marks.painted - c.marks.shown));
      }
  const keys = [
    "js",
    "created",
    "page",
    "shown",
    "painted",
    "scripts",
    "usable",
    "blank",
    "work",
  ];
  table(
    `Startup, ms after the process starts. Median (lowest-highest) of ${runs}`,
    ["profile / version", ...keys],
    Object.entries(results).map(([k, r]) => [
      k,
      ...keys.map((x) => show(r[x])),
    ]),
  );
  return results;
}
// A profile that has been used: eight saved rooms, caches and settings.
async function prepare(app, profile) {
  fs.mkdirSync(path.join(profile, "rooms"), { recursive: true });
  const first = await launch(app, profile);
  await first.page(
    `$("nickname").value = "Mira"; $("title").value = "Bench"; $("port").value = ${++port}; $("start").click()`,
  );
  await first.until('!$("room").hidden && users.length');
  await first.close();
  const dir = path.join(profile, "rooms");
  const file = fs.readdirSync(dir).find((f) => f.endsWith(".json"));
  const saved = JSON.parse(fs.readFileSync(path.join(dir, file)));
  for (let i = 0; i < 7; i++) {
    const id = require("node:crypto").randomUUID();
    fs.writeFileSync(
      path.join(dir, id + ".json"),
      JSON.stringify({ ...saved, id, title: "Room " + i }),
    );
  }
  // Two quiet starts fill the code cache.
  for (let i = 0; i < 2; i++) {
    const c = await launch(app, profile);
    await wait(1500);
    await c.close();
  }
}
async function idle() {
  const wanted = process.env.SCENES?.split(";").map((s) => s.trim());
  const names = Object.keys(scenes).filter(
    (s) => !wanted || wanted.includes(s),
  );
  const results = {};
  for (const name of names)
    for (let i = 0; i < rounds; i++)
      for (const [version, app] of i % 2 ? [...versions].reverse() : versions) {
        const clients = [];
        const open = async () => {
          const c = await launch(app, path.join(root, "p" + ++count));
          clients.push(c);
          return c;
        };
        try {
          await scenes[name](open);
          // Startup work and animations must be over.
          await wait(6000);
          const r = await sample(clients);
          (results[name + " / " + version] ??= []).push(r);
        } catch (e) {
          console.log(name, version, e.message);
          process.exitCode = 1;
        } finally {
          for (const c of clients.reverse()) await c.close();
        }
      }
  for (const [what, title] of [
    [
      "cpu",
      `Processor time, ms used per second over ${secs} s (1000 = one full core)`,
    ],
    ["ram", "Memory, MB (PSS)"],
  ]) {
    const kinds = ["all", "main", "page", "draw", "other", "room"];
    table(
      title + `. Median (lowest-highest) of ${rounds}`,
      ["scene / version", ...kinds],
      Object.entries(results).map(([k, list]) => [
        k,
        ...kinds
          .map((x) => list.map((r) => r[what][x] || 0))
          .map((a) =>
            what === "cpu"
              ? a.length > 1
                ? `${median(a).toFixed(1)} (${Math.min(...a).toFixed(1)}-${Math.max(...a).toFixed(1)})`
                : a[0].toFixed(1)
              : show(a),
          ),
      ]),
    );
  }
  return results;
}
const cleanUp = async () => {
  for (const c of running) c.kill("SIGKILL");
  await wait(300);
  fs.rmSync(root, { recursive: true, force: true });
};
module.exports = { launch, scenes, sample, tree, cleanUp, root, wait };
if (require.main === module)
  (async () => {
    console.log(
      "Load before:",
      os
        .loadavg()
        .map((n) => n.toFixed(1))
        .join(" "),
    );
    const start = runs ? await startup() : null;
    const scene = rounds && process.env.SCENES !== "" ? await idle() : null;
    console.log(
      "Load after:",
      os
        .loadavg()
        .map((n) => n.toFixed(1))
        .join(" "),
    );
    if (process.env.JSON_OUT)
      fs.writeFileSync(process.env.JSON_OUT, JSON.stringify({ start, scene }));
  })()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(async () => {
      await cleanUp();
      process.exit();
    });
