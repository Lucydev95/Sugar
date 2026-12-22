"use strict";
// Draws the package's logos from app/mark.svg. Needs Playwright.
// Usage: node store/logos.js <folder> [folder for the listing's own images]
const { chromium } = require("playwright"),
  fs = require("node:fs"),
  path = require("node:path");
const mark = fs.readFileSync(path.join(__dirname, "../app/mark.svg"), "utf8");
const [out, listing] = process.argv.slice(2);
const files = [];
// The mark takes this share of the shorter side.
const add = (name, width, height, share) =>
  files.push({ name, width, height, share });
for (const scale of [100, 125, 150, 200, 400]) {
  const tile = (name, w, h, share) =>
    add(
      `${name}.scale-${scale}.png`,
      Math.ceil((w * scale) / 100),
      Math.ceil((h * scale) / 100),
      share,
    );
  tile("StoreLogo", 50, 50, 1);
  tile("Square44x44Logo", 44, 44, 1);
  tile("Square71x71Logo", 71, 71, 0.6);
  tile("Square150x150Logo", 150, 150, 0.5);
  tile("Wide310x150Logo", 310, 150, 0.6);
  tile("Square310x310Logo", 310, 310, 0.5);
}
// The taskbar and the Start list use these, without a plate behind them.
for (const size of [16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256])
  for (const form of ["", "_altform-unplated", "_altform-lightunplated"])
    add(`Square44x44Logo.targetsize-${size}${form}.png`, size, size, 1);
(async () => {
  const browser = await chromium.launch(),
    page = await browser.newPage();
  async function draw(dir, { name, width, height, share, background = "" }) {
    const side = Math.round(Math.min(width, height) * share);
    await page.setViewportSize({ width, height });
    await page.setContent(
      `<style>html,body{margin:0;height:100%}body{display:grid;place-items:center;overflow:hidden;background:${background || "transparent"}}svg{width:${side}px;height:${side}px;display:block}</style>${mark}`,
    );
    await page.screenshot({
      path: path.join(dir, name),
      omitBackground: true,
    });
  }
  fs.mkdirSync(out, { recursive: true });
  for (const file of files) await draw(out, file);
  if (listing) {
    fs.mkdirSync(listing, { recursive: true });
    const background =
      "radial-gradient(ellipse at 50% 20%, #13566c, #061425 75%)";
    for (const [name, width, height, share] of [
      ["app-tile-300x300.png", 300, 300, 0.72],
      ["box-art-1080x1080.png", 1080, 1080, 0.62],
      ["poster-1440x2160.png", 1440, 2160, 0.7],
    ])
      await draw(listing, { name, width, height, share, background });
  }
  await browser.close();
  console.log(files.length + " logos in " + out);
})();
