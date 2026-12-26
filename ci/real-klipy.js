// Temporary: two installed apps against the real KLIPY, with the key that ships.
const { _electron } = require("playwright"), path = require("node:path"), assert = require("node:assert/strict");
const apps = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(i) {
  const app = await _electron.launch({ executablePath: process.env.EXE, args: ["--no-sandbox", "--user-data-dir=" + path.resolve("tmpk" + i)], timeout: 60000 });
  apps.push(app); const p = await app.firstWindow(); p.setDefaultTimeout(40000);
  p.on("pageerror", (e) => { console.log(i, e.stack); process.exitCode = 1; }); await p.fill("#nickname", ["", "Mira", "Nova"][i]); return p;
}
(async () => {
  const a = await open(1), b = await open(2);
  await a.fill("#title", "The Hideout"); await a.fill("#port", "47961"); await a.click("#start"); await a.waitForSelector("#room");
  const link = await a.evaluate(() => host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"));
  await b.click("#join"); await b.fill("#url", link); await b.click("#start"); await b.waitForSelector("#room");
  await a.click("#library"); await a.click("#gifsOn");
  const ready = () => a.waitForFunction(() => [...document.querySelectorAll(".gifCell img")].filter((i) => i.complete && i.naturalWidth).length >= 6);
  await ready(); console.log("OK trending");
  await a.click("#emojiSearch"); await a.keyboard.type("facepalm", { delay: 100 }); await wait(4000); await ready(); console.log("OK search");
  await a.locator(".gifCell").nth(2).click();
  const shown = (p) => p.waitForFunction(() => { const i = document.querySelector("#posts .klipyGif img"); return i?.complete && i.naturalWidth > 0; });
  await shown(a); console.log("OK sent");
  await b.waitForSelector("#posts article"); await wait(1500); assert.equal(await b.locator("#posts .klipyGif img").count(), 0); console.log("OK nothing loads before a yes");
  await b.evaluate(() => allowGifs(true)); await shown(b); console.log("OK the other person sees it");
  console.log("cookies", await apps[1].evaluate(async ({ session }) => (await session.defaultSession.cookies.get({})).map((c) => c.domain)));
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => { await Promise.race([Promise.all(apps.map((x) => x.close().catch(() => {}))), wait(6000)]); process.exit(); });
