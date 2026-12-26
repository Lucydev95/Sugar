// Temporary: what ordinary notifications and recovery do on Windows while Sugar is not in front.
const { _electron } = require("playwright");
(async () => {
  const app = await _electron.launch({ executablePath: process.env.EXE, args: ["--no-sandbox", "--user-data-dir=" + process.cwd() + "/notetest"] });
  await app.firstWindow();
  console.log(await app.evaluate(async ({ Notification, BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    const out = ["supported " + Notification.isSupported(), "focused " + w.isFocused()];
    try { const n = new Notification({ title: "Sugar", body: "x" }); n.on("failed", (_, e) => out.push("failed " + e)); n.on("show", () => out.push("show")); n.on("click", () => {}); n.show(); out.push("no throw"); } catch (e) { out.push("THROW " + e.message); }
    await new Promise((r) => setTimeout(r, 2000));
    return out;
  }));
  await app.close();
})().catch((e) => { console.log("CRASH", e.message); process.exit(0); });
