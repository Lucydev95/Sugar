// Temporary: setup and the uninstaller in Hungarian and Polish. These two builds force the language that Windows would choose.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), { spawn, spawnSync } = require("node:child_process");
const dir = path.join(process.env.LOCALAPPDATA, "Programs", "-Sugar-"), exe = path.join(dir, "-Sugar-.exe"), un = path.join(dir, "Uninstall.exe"), data = path.join(process.env.APPDATA, "-Sugar-");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const click = (text, button) => {
  const r = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "ci\\click.ps1", text, button], { encoding: "utf8" });
  console.log("  [" + button + "] " + r.stdout.trim().replace(/\s+/g, " ").slice(0, 1500)); assert.equal(r.status, 0); };
const kill = () => { for (const n of ["-Sugar-.exe", "rally-core.exe"]) spawnSync("taskkill", ["/F", "/T", "/IM", n]); };
const closeUn = () => spawnSync("powershell", ["-NoProfile", "-Command", "Get-Process | Where-Object { $_.Name -like 'Un*' -or $_.Name -like 'Au_*' } | Stop-Process -Force"]);
const words = {
  hu: { next: ["Üdvözöl a -Sugar-", "Tovább >"], install: ["Válaszd ki, hogy legyen-e", "Telepítés"], finish: ["A Sugar készen áll", "Befejezés"], remove: ["Eltávolítás", "Eltávolítás"], keep: "Megtartod a csevegéseidet", erase: "Végleg törölsz mindent" },
  pl: { next: ["Witaj w -Sugar-", "Dalej >"], install: ["Wybierz, czy na pulpicie", "Zainstaluj"], finish: ["Sugar jest gotowy", "Zakończ"], remove: ["Odinstaluj", "Odinstaluj"], keep: "Czy chcesz zachować czaty", erase: "Usunąć wszystko na zawsze" },
};
(async () => {
  for (const [name, w] of Object.entries(words)) {
    spawn(path.resolve("out", `lang-${name}.exe`), [], { detached: true, stdio: "ignore" }).unref();
    click(...w.next); click(...w.install); click(...w.finish);
    assert(fs.existsSync(exe)); for (let i = 0; i < 60 && !fs.existsSync(path.join(data, "Local State")); i++) await wait(500);
    await wait(4000); kill(); await wait(1500); assert(fs.existsSync(data), "Finish opened Sugar"); console.log("OK setup in " + name);
    const start = () => spawn(un, [], { detached: true, stdio: "ignore" }).unref();
    start(); click(...w.remove); click(w.keep, "No"); click(w.erase, "No"); closeUn(); await wait(1500); assert(fs.existsSync(exe) && fs.existsSync(data));
    start(); click(...w.remove); click(w.keep, "No"); click(w.erase, "Yes");
    for (let i = 0; i < 120 && (fs.existsSync(exe) || fs.existsSync(data)); i++) await wait(500);
    assert(!fs.existsSync(exe) && !fs.existsSync(data)); closeUn(); await wait(1500); console.log("OK uninstaller in " + name);
  }
  console.log("LANGUAGES PASSED"); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
