"use strict";
// The Microsoft Store version's own parts, without Windows.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  vm = require("node:vm");
const store = require("./app/store"),
  pages = require("./app/pages"),
  { installerFormat } = require("./app/platform");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-store-"));
const chosen = {};
const app = {
  commandLine: { hasSwitch: (name) => name === chosen.flag },
  getPath: (name) => chosen[name] || path.join(root, name),
  setPath: (name, value) => (chosen[name] = value),
};
(async () => {
  assert.equal(store.active(), false);
  assert.equal(installerFormat("win32"), "EXE");
  process.windowsStore = true;
  assert.equal(store.active(), true);
  assert.equal(installerFormat("win32"), "STORE");

  store.prepare(app, []);
  assert.equal(chosen.userData, path.join(root, "home", ".sugarchat"));
  assert(!fs.existsSync(chosen.userData));
  {
    // Data of 1.1.0 moves out of the package's folder, which Windows deletes.
    const put = (dir, text) => {
      fs.mkdirSync(path.join(dir, "rooms"), { recursive: true });
      fs.writeFileSync(path.join(dir, "rooms", "a.jsonl"), text);
    };
    const kept = path.join(root, "home", ".sugarchat"),
      chat = () => fs.readFileSync(path.join(kept, "rooms/a.jsonl"), "utf8");
    fs.mkdirSync(path.join(root, "home"), { recursive: true });
    process.env.LOCALAPPDATA = path.join(root, "local");
    const own = path.join(
      root,
      "local/Packages/Some.SugarChat_abc123/LocalCache/Roaming/SugarChat",
    );
    const exe =
      "C:\\Program Files\\WindowsApps\\Some.SugarChat_1.2.0.0_x64__abc123\\-Sugar-.exe";
    put(own, "first");
    assert.equal(store.profile(app, exe), kept);
    assert.equal(chat(), "first");
    assert(!fs.existsSync(own));
    // A later leftover never replaces what is already there.
    put(own, "other");
    assert.equal(store.profile(app, exe), kept);
    assert.equal(chat(), "first");
    fs.rmSync(kept, { recursive: true });
    fs.rmSync(own, { recursive: true });
    const seen = path.join(root, "appData", "SugarChat");
    put(seen, "second");
    assert.equal(store.profile(app, "C:\\else\\-Sugar-.exe"), kept);
    assert.equal(chat(), "second");
    fs.rmSync(kept, { recursive: true });
    // The app can be on another drive, where only copying works.
    const across = (broken) => ({
      ...fs,
      renameSync(a, b) {
        if (a === seen) throw Object.assign(Error("drive"), { code: "EXDEV" });
        fs.renameSync(a, b);
      },
      cpSync(...x) {
        fs.cpSync(...x);
        if (broken) throw Error("Disk full");
      },
    });
    put(seen, "third");
    assert.throws(() => store.move(seen, kept, across(true)), /Disk full/);
    assert.deepEqual(fs.readdirSync(path.join(root, "home")), []);
    assert(fs.existsSync(path.join(seen, "rooms/a.jsonl")));
    store.move(seen, kept, across(false));
    assert.equal(chat(), "third");
    assert(!fs.existsSync(seen));
  }
  chosen.flag = "user-data-dir";
  chosen.userData = root;
  store.prepare(app, []);
  assert.equal(chosen.userData, root);

  let task = { enabled: false, locked: false };
  const asked = [];
  const login = store.startup(app, async (action) => {
    asked.push(action);
    if (action !== "get" && !task.locked) task.enabled = action === "on";
    return { ...task };
  });
  const off = { enabled: false, hidden: false },
    argv = () => {
      const list = ["sugar.exe", store.SIGNED_IN];
      store.prepare(app, list);
      return list.includes("--hidden");
    };
  assert.deepEqual(await login.get(), off);
  assert.equal(argv(), false);
  const both = { enabled: true, hidden: true };
  assert.deepEqual(await login.set(both), both);
  assert.deepEqual(await login.get(), both);
  assert.equal(argv(), true);
  await login.set({ enabled: true, hidden: false });
  assert.equal(argv(), false);
  assert.deepEqual(await login.set({ enabled: false, hidden: true }), off);
  // Switched off in Task Manager, Windows does not let an app undo that.
  task = { enabled: false, locked: true };
  assert.deepEqual(await login.get(), { ...off, locked: true });
  await assert.rejects(login.set(both), /did not keep/);
  assert.deepEqual([...new Set(asked)], ["get", "on", "off"]);

  const opened = [],
    handlers = {};
  pages.install((name, fn) => (handlers[name] = fn), {
    openExternal: async (url) => opened.push(url),
  });
  await handlers.openPage("rules");
  assert.throws(() => handlers.openPage("https://example.com"), /Unknown page/);
  assert.throws(() => handlers.openPage("constructor"), /Unknown page/);
  await handlers.mailReport({
    to: "a@example.com",
    text: "a & b\nc?subject=x",
  });
  assert.equal(
    opened[1],
    "mailto:a@example.com?subject=Sugar%20report&body=a%20%26%20b%0D%0Ac%3Fsubject%3Dx",
  );
  for (const to of ["", "a@example.com?bcc=b@example.com", "a b@example.com"])
    assert.throws(() => pages.mail({ to, text: "" }), /Unknown address/);

  const page = vm.createContext({ tr: require("./app/lang") });
  vm.runInContext(fs.readFileSync("app/rules.js", "utf8"), page);
  const read = (code) => vm.runInContext(code, page);
  assert.equal(
    read(
      'reportText({ reason: "Spam", details: " ", name: "Nova", member: "123456789", message: "hi" })',
    ),
    "Reason: Spam\nAbout: Nova (12345678)\nMessage: hi\n\n(Please describe what happened)",
  );
  // The website shows the same rules and address as the app.
  const online = fs.readFileSync("docs/rules.html", "utf8");
  for (const rule of read("sharingRules")) assert(online.includes(rule), rule);
  for (const language of ["hu", "pl"]) {
    const book = require("./app/lang-" + language),
      own = fs.readFileSync(`docs/rules.${language}.html`, "utf8");
    for (const rule of read("sharingRules"))
      assert(own.includes(book[rule]), language + ": " + rule);
  }
  const contact = read("reportAddress");
  assert.match(contact, /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/, "Set the address");
  for (const file of [
    "docs/rules.html",
    "docs/privacy.html",
    "docs/rules.hu.html",
    "docs/privacy.hu.html",
    "docs/rules.pl.html",
    "docs/privacy.pl.html",
  ])
    assert(fs.readFileSync(file, "utf8").includes("mailto:" + contact));

  const manifest = fs.readFileSync("store/AppxManifest.xml", "utf8"),
    rust = fs.readFileSync("core/src/startup.rs", "utf8");
  assert(manifest.includes(`Parameters="${store.SIGNED_IN}"`));
  const id = /TaskId="(\w+)"/.exec(manifest)[1];
  assert(rust.includes(`h!("${id}")`));
  console.log("Store version passed");
})()
  .finally(() => fs.rmSync(root, { recursive: true, force: true }))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
