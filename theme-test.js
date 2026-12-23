// Theme editor, OLED, glass, wallpaper and accessibility in the real app.
globalThis.tr = require("./app/lang");
const { _electron } = require("playwright"),
  assert = require("node:assert"),
  fs = require("node:fs"),
  path = require("node:path");
const t = require("./app/theme.js");

/* Logic */
const good = {
  sugarTheme: 1,
  name: "  Sea\u202e \n glass ",
  accent: "#ABCDEF",
  baseColor: "#102030",
  radius: 9999,
  fontSize: 2,
};
{
  const theme = t.parse(JSON.stringify(good));
  assert.equal(theme.name, "Sea glass");
  assert.equal(theme.radius, 160);
  assert.equal(theme.fontSize, 12);
  assert.equal(theme.textColor, "");
  for (const bad of [
    "",
    "nope",
    "[]",
    "null",
    "7",
    " ".repeat(2001),
    JSON.stringify({ ...good, sugarTheme: 2 }),
    JSON.stringify({ ...good, css: "body{}" }),
    JSON.stringify({ ...good, wallpaper: "https://x.example/a.png" }),
    JSON.stringify({ ...good, accent: "red;background:url(//x)" }),
    JSON.stringify({ ...good, accent: ["#ffffff"] }),
    JSON.stringify({ ...good, accent: "" }),
    JSON.stringify({ ...good, textColor: "#fff" }),
    JSON.stringify({ ...good, textColor: null }),
    JSON.stringify({ ...good, radius: "12" }),
    JSON.stringify({ ...good, glass: null }),
    JSON.stringify({ ...good, oled: 1 }),
    JSON.stringify({ ...good, name: "\u200b" }),
    JSON.stringify({ ...good, name: 5 }),
    JSON.stringify(good).replace("{", '{"__proto__":{"oled":true},'),
  ])
    assert.throws(() => t.parse(bad), Error, bad);
  // Sharing and reading back changes nothing.
  assert.deepEqual(t.parse(JSON.stringify(t.pick(theme, theme.name))), theme);
  assert.deepEqual(t.readList("{broken"), []);
  assert.equal(
    t.readList(JSON.stringify([good, 4, { ...good, css: 1 }, good])).length,
    1,
  );
  assert.equal(t.freeName("Sea", ["sea", "Sea 2"]), "Sea 3");
  assert.equal(Math.round(t.contrast([0, 0, 0], [1, 1, 1])), 21);
  assert(Math.abs(t.contrast(t.rgb("#767676"), [1, 1, 1]) - 4.54) < 0.01);
}

const user = path.join(process.cwd(), "tmp" + process.pid);
let app, p;
const errors = [];
async function open(i) {
  const a = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + user + i,
    ],
    timeout: 30000,
  });
  const page = await a.firstWindow();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => errors.push(e.stack));
  return [a, page];
}
const root = (cls) =>
  p.evaluate((c) => document.documentElement.classList.contains(c), cls);
const cssVar = (name) =>
  p.evaluate(
    (n) => document.documentElement.style.getPropertyValue(n).trim(),
    name,
  );
const style = (sel, prop) =>
  p.evaluate(
    ([s, k]) => getComputedStyle(document.querySelector(s))[k],
    [sel, prop],
  );
const shot = async (name) => {
  await p.waitForTimeout(350);
  await p.screenshot({ path: name + ".png" });
};
async function look(open = "#options") {
  await p.click(open);
  await p.getByText("Appearance", { exact: true }).click();
}
const openPart = async (id) => {
  if (!(await p.evaluate((i) => $(i).open, id)))
    await p.click("#" + id + " summary");
};
const save = async () => {
  await p.click("#save");
  await p.waitForSelector("#modal", { state: "hidden" });
  await p.waitForTimeout(80);
};
const cancel = async () => {
  await p.click("#close");
  await p.waitForFunction(
    () => !$("modal").open && !$("modal").classList.contains("wide"),
  );
};
// Buttons a person can reach must have a name a screen reader can say.
const nameless = () =>
  p.evaluate(() =>
    [
      ...document.querySelectorAll(
        "button,summary,select,input,textarea,[role=button]",
      ),
    ]
      .filter((e) => e.checkVisibility() && e.type !== "file")
      .filter(
        (e) =>
          !(
            e.getAttribute("aria-label") ||
            e.title ||
            (e.labels?.length && e.labels[0].textContent.trim()) ||
            e.textContent.trim() ||
            e.placeholder
          ),
      )
      .map((e) => e.outerHTML.slice(0, 140)),
  );
// The lowest contrast of real text in the room, over its solid backgrounds.
const weakest = (area) =>
  p.evaluate((area) => {
    const probe = document.body.appendChild(document.createElement("i"));
    probe.hidden = true;
    const layer = (e) => {
      const c = getComputedStyle(e).backgroundColor;
      return readColor(probe, c);
    };
    let worst = { ratio: 99 };
    for (const e of document.querySelector(area).querySelectorAll("*")) {
      if (
        !e.checkVisibility({ opacityProperty: true }) ||
        ![...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) ||
        e.closest(
          ".hero,.avatar,:disabled,.liveBadge,.lookPreview,.palettes,.walls",
        )
      )
        continue;
      const stack = [];
      for (let n = e; n; n = n.parentElement) {
        stack.push(layer(n));
        if (stack.at(-1)[3] > 0.99) break;
      }
      let bg = readColor(probe, "var(--back)").slice(0, 3);
      for (const c of stack.reverse())
        bg = themeLogic.mix(c, bg, c[3]).slice(0, 3);
      const ink = readColor(probe, getComputedStyle(e).color),
        ratio = themeLogic.contrast(ink.slice(0, 3), bg);
      if (ratio < worst.ratio)
        worst = {
          ratio,
          text: e.textContent.trim().slice(0, 40),
          id: e.id,
          cls: e.className,
        };
    }
    probe.remove();
    return worst;
  }, area);
const readable = async (area, name, least = 4.5) => {
  await p.waitForTimeout(250);
  const worst = await weakest(area);
  assert(worst.ratio >= least, name + " " + area + " " + JSON.stringify(worst));
};

(async () => {
  // A damaged profile must still start.
  [app, p] = await open(1);
  await p.evaluate(() => {
    localStorage.sugarPrefs = JSON.stringify({
      motion: false,
      accent: "url(x)",
      baseColor: 5,
      glass: "lots",
      radius: null,
      fontSize: 900,
      textColor: "red",
      oled: "yes",
      wallpaperDim: {},
      density: 3,
    });
    localStorage.sugarThemes = "{oops";
  });
  await p.reload();
  await p.waitForSelector("#setupOptions");
  assert.deepEqual(
    await p.evaluate(() => [
      prefs.accent,
      prefs.baseColor,
      prefs.glass,
      prefs.fontSize,
      prefs.textColor,
      prefs.oled,
      prefs.density,
      prefs.reduceMotion,
      "motion" in prefs,
    ]),
    ["#54e8d5", "#0b2038", 29, 18, "", false, "spacious", "on", false],
  );
  assert(await root("quiet"), "Someone who turned animations off keeps that");
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForSelector("#setupOptions");

  // Motion follows the system unless told otherwise.
  assert(!(await root("quiet")));
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForFunction(() =>
    document.documentElement.classList.contains("quiet"),
  );
  await look("#setupOptions");
  await openPart("lookAccess");
  await p.selectOption("#reduceMotion", "off");
  assert(!(await root("quiet")));
  await cancel();
  assert(await root("quiet"));
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.waitForFunction(
    () => !document.documentElement.classList.contains("quiet"),
  );
  await shot("theme-home");
  await readable("#home", "default");

  await p.fill("#nickname", "Mira");
  await p.fill("#title", "Campfire");
  await p.fill("#port", "47931");
  await p.click("#start");
  await p.waitForSelector("#room:not([hidden])");
  for (const text of [
    "Anyone up for a round tonight?",
    "Give me ten minutes, making tea first",
    "Same squad as last week then",
  ]) {
    await p.fill("#message", text);
    await p.press("#message", "Enter");
    await p.getByText(text).waitFor();
  }
  assert.deepEqual(await nameless(), []);
  await shot("theme-default");
  for (const area of ["nav", "main", "aside"]) await readable(area, "default");

  // Every change shows at once, in the app and in the preview.
  await look();
  assert.deepEqual(await nameless(), []);
  await shot("theme-editor");
  await readable("#content", "default");
  const before = await style("#room nav", "backgroundColor");
  await p.fill("#glass", "55");
  assert.notEqual(await style("#room nav", "backgroundColor"), before);
  const strongest = await style("#modal", "backgroundColor");
  assert(/\/ 0\.7\d/.test(strongest), "Dialog is glass: " + strongest);
  assert((await style("#modal", "backdropFilter")).includes("blur"));
  await readable("#content", "clear glass");
  await openPart("lookColors");
  await p.fill("#chatColor", "#203040");
  await p.fill("#textColor", "#ffeecc");
  assert.equal(await cssVar("--text"), "#ffeecc");
  assert((await style(".lookChat", "backgroundColor")).includes("0.12549"));
  assert.equal(await style(".lookSide b", "color"), "rgb(255, 238, 204)");
  await p.focus("#radius");
  await p.keyboard.press("Home");
  assert.equal(await style("#compose", "borderRadius"), "0px");
  await p.keyboard.press("End");
  assert.equal(await style("#compose", "borderRadius"), "24px");
  const small = await p.evaluate(
    () => document.querySelector("#feed p").getBoundingClientRect().height,
  );
  await p.fill("#fontSize", "18");
  assert(
    (await p.evaluate(
      () => document.querySelector("#feed p").getBoundingClientRect().height,
    )) >
      small * 1.2,
  );
  await p.fill("#fontSize", "14");
  // Poor contrast is explained, and Auto fixes it.
  assert.equal(await p.innerText("#contrastNote"), "");
  await p.fill("#textColor", "#2a3a4a");
  assert.match(
    await p.innerText("#contrastNote"),
    /Text is hard to read on the panels and the message area/,
  );
  await shot("theme-contrast");
  await p.getByRole("button", { name: "Automatic text", exact: true }).click();
  assert.equal(await p.innerText("#contrastNote"), "");
  await p.fill("#textColor", "#ffeecc");

  // Save, replace, rename, share, delete.
  await openPart("lookShare");
  const note = () => p.innerText("#themeNote");
  await p.click("#themeSave");
  assert.match(await note(), /name first/);
  await p.fill("#themeName", "reef");
  await p.click("#themeSave");
  assert.match(await note(), /built-in/);
  await p.fill("#themeName", "Night shift");
  await p.click("#themeSave");
  await p.getByRole("button", { name: "Night shift", pressed: true }).waitFor();
  await p.fill("#accent", "#ffaa55");
  assert.equal(await p.innerText("#themeSave"), "Replace theme");
  await p.click("#themeSave");
  await p.fill("#themeName", "Late shift");
  await p.click("#themeRename");
  assert.equal(await p.innerText("#myThemes"), "Late shift");
  await shot("theme-share");
  await p.click("#themeCopy");
  await p.waitForFunction(() => $("themeNote").textContent.includes("copied"));
  const text = await app.evaluate(({ clipboard }) => clipboard.readText());
  assert.equal(t.parse(text).accent, "#ffaa55");
  const file = path.join(process.cwd(), "shared-theme.json");
  await app.evaluate(({ session }, file) => {
    session.defaultSession.once("will-download", (_, item) =>
      item.setSavePath(file),
    );
  }, file);
  await p.click("#themeExport");
  for (let i = 0; i < 50 && !fs.existsSync(file); i++)
    await p.waitForTimeout(100);
  await p.waitForTimeout(100);
  assert.deepEqual(t.parse(fs.readFileSync(file, "utf8")), t.parse(text));
  await p.fill("#themeText", text.replace("}", ',"css":"x"}'));
  await p.click("#themeAdd");
  assert.match(await note(), /does not know/);
  assert.equal(await p.locator("#myThemes button").count(), 1);
  await p.fill("#themeText", text.replace("#ffaa55", "#aa88ff"));
  await p.click("#themeAdd");
  assert.equal(await cssVar("--accent"), "#aa88ff");
  assert.deepEqual(await p.locator("#myThemes button").allInnerTexts(), [
    "Late shift",
    "Late shift 2",
  ]);
  await p.setInputFiles("#themeFile", file);
  await p.waitForFunction(() => $("myThemes").children.length === 3);
  await p.click("#themeDelete");
  assert.equal(await p.locator("#myThemes button").count(), 3);
  await p.click("#themeDelete");
  assert.equal(await p.locator("#myThemes button").count(), 2);
  // A built-in theme clears the extra colors. Cancel restores everything.
  await p.getByText("Ember", { exact: true }).click();
  assert.equal(await cssVar("--text"), "");
  await cancel();
  assert.equal(await cssVar("--accent"), "#54e8d5");
  assert.equal(await cssVar("--round"), "1");
  await look();
  await p.getByRole("button", { name: "Late shift", exact: true }).click();
  await save();
  await p.reload();
  await p.waitForSelector("#setupOptions");
  assert(
    await p.evaluate(
      () => prefs.accent === "#ffaa55" && prefs.textColor === "#ffeecc",
    ),
  );
  await look("#setupOptions");
  await p.click("#reset");
  assert.equal(await cssVar("--accent"), "#54e8d5");
  assert.equal(await p.inputValue("#radius"), "100");
  assert.notEqual(await p.inputValue("#textColor"), "#000000");
  await save();
  await p.waitForTimeout(1200);
  await p.locator("#saved button").first().click();
  await p.waitForSelector("#room:not([hidden])");

  // OLED: every main surface is pure black, with any accent.
  const setLook = async (v) => {
    await p.evaluate((v) => applyLook({ ...defaults, ...v }), v);
    // Buttons fade to their new color.
    await p.waitForTimeout(300);
  };
  for (const base of [{}, { accent: "#ff4056", baseColor: "#120e13" }]) {
    await setLook({ ...base, oled: true });
    for (const s of ["#room nav", "#room main", "#room aside", "#modal"])
      assert.equal(
        (await style(s, "backgroundColor")).replace(
          /color\(srgb 0 0 0\)/,
          "rgb(0, 0, 0)",
        ),
        "rgb(0, 0, 0)",
        s,
      );
    assert.equal(await style("#room", "backgroundImage"), "none");
    for (const area of ["nav", "main", "aside"]) await readable(area, "OLED");
  }
  await shot("theme-oled-red");
  await setLook({ oled: true });
  await shot("theme-oled");
  await p.click("#startParty");
  await p.fill("#partyTitle", "Friday raid");
  await p.click("#partyCreate");
  await p.waitForSelector("#partyView");
  await p.waitForSelector("#modal", { state: "hidden" });
  for (const [name, v] of [
    ["oled", { oled: true }],
    ["default", {}],
    ["light", { baseColor: "#e3ecf4", accent: "#0f8f86" }],
    ["contrast", { highContrast: true }],
  ]) {
    await setLook(v);
    await shot("theme-party-" + name);
    await readable("#partyView", "party " + name);
  }
  await p.click("#channels button");
  await setLook({ oled: true });
  await p.click("#manage");
  await shot("theme-admin-oled");
  await readable("#content", "admin OLED");
  await cancel();

  // Light, odd and high contrast.
  for (const [name, v] of [
    ["light", { baseColor: "#e3ecf4", accent: "#0f8f86" }],
    ["evil", { accent: "#ff4056", baseColor: "#120e13" }],
    ["ember", { accent: "#ffbb78", baseColor: "#302327" }],
    ["reef-clear", { accent: "#6cf5af", baseColor: "#062f30", glass: 55 }],
    ["contrast", { highContrast: true, stateCues: true }],
    ["contrast-light", { highContrast: true, baseColor: "#ffffff" }],
  ]) {
    await setLook(v);
    await shot("theme-" + name);
    for (const area of ["nav", "main", "aside"])
      await readable(area, name, name.startsWith("contrast") ? 7 : 4.5);
    await p.evaluate(() => {
      const d = { ...shownLook };
      settings();
      Object.assign(prefs, d);
      applyLook(prefs);
    });
    await p.getByText("Appearance", { exact: true }).click();
    await openPart("lookAccess");
    await readable("#content", name + " settings");
    await shot("theme-" + name + "-settings");
    await cancel();
  }

  await p.evaluate(() => {
    Object.assign(prefs, defaults);
    remember();
    applyLook(prefs);
  });

  // Wallpaper: from the owner, built in, and from this device.
  const picture = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 960;
    c.height = 540;
    const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 960, 540);
    ["#ffffff", "#ffcf70", "#e84a7a", "#2b2f9e"].forEach((v, i) =>
      g.addColorStop(i / 3, v),
    );
    x.fillStyle = g;
    x.fillRect(0, 0, 960, 540);
    return c.toDataURL("image/png");
  });
  const png = path.join(process.cwd(), "wall.png");
  fs.writeFileSync(png, Buffer.from(picture.split(",")[1], "base64"));
  assert(!(await root("wall")));
  await p.click("#manage");
  await p.click("#adminTab-look");
  await p.setInputFiles("#server-background", png);
  await p.waitForFunction(() =>
    document.documentElement.classList.contains("wall"),
  );
  await cancel();
  await shot("theme-wallpaper");
  // A white picture with the lightest cover is the hardest case for text.
  const ratios = await p.evaluate(() => {
    applyLook({ ...defaults, glass: 55, wallpaperDim: 72 });
    const probe = document.body.appendChild(document.createElement("i"));
    const out = [];
    for (const [bg, inks] of [
      ["--chat-glass", ["--text", "--muted", "--aqua", "--soft"]],
      ["--glass", ["--text", "--muted", "--aqua", "--soft"]],
    ]) {
      const c = readColor(probe, `var(${bg})`),
        flat = themeLogic.mix(c, [1, 1, 1], c[3]).slice(0, 3);
      for (const ink of inks)
        out.push([
          bg + ink,
          themeLogic.contrast(
            readColor(probe, `var(${ink})`).slice(0, 3),
            flat,
          ),
        ]);
    }
    probe.remove();
    applyLook(prefs);
    return out;
  });
  assert.deepEqual(
    ratios.filter(([, n]) => n < 4.5),
    [],
  );
  assert((await style("#room nav", "backdropFilter")).includes("blur"));
  assert(!(await style("#room main", "backdropFilter")).includes("blur"));
  await look();
  await openPart("lookWallpaper");
  assert.deepEqual(await nameless(), []);
  await p.selectOption("#wallpaperArea", "feed");
  assert.equal(await style("#room nav", "backdropFilter"), "none");
  await p.fill("#wallpaperBlur", "12");
  assert.equal(await style("#wallpaper div", "filter"), "blur(12px)");
  await p.selectOption("#wallpaperArea", "off");
  assert(!(await root("wall")));
  await p.selectOption("#wallpaperArea", "room");
  await p.getByRole("button", { name: "Aurora" }).click();
  await p.fill("#wallpaperDim", "72");
  await p.locator("#lookWallpaper").scrollIntoViewIfNeeded();
  await shot("theme-wallpaper-settings");
  await cancel();
  assert.equal(await p.getAttribute("#wallpaper div", "data-wall"), null);
  assert.equal(await style("#wallpaper div", "filter"), "none");
  await look();
  await openPart("lookWallpaper");
  await p.getByRole("button", { name: "Aurora" }).click();
  await save();
  await shot("theme-aurora");
  assert.equal(
    await p.evaluate(() => localStorage["wallpaper." + me]),
    "aurora",
  );
  await look();
  await openPart("lookWallpaper");
  await p.setInputFiles("#wallpaperFile", png);
  await p.waitForFunction(() =>
    $("wallpaperNote").textContent.includes("Only you"),
  );
  // A full device gets a clear message and keeps the dialog open.
  await p.evaluate(() => {
    let n = 1 << 21;
    for (let i = 0; n > 64; i++)
      try {
        localStorage["fill" + i] = "x".repeat(n);
      } catch {
        n >>= 1;
      }
  });
  await p.click("#save");
  await p.waitForFunction(() =>
    document.querySelector(".savebar .info").textContent.includes("no space"),
  );
  await p.evaluate(() => {
    for (const k of Object.keys(localStorage))
      if (k.startsWith("fill")) delete localStorage[k];
  });
  await save();
  assert(
    await p.evaluate(() =>
      localStorage["wallpaper." + me].startsWith("data:image/"),
    ),
  );
  await p.click("#exit");
  await p.getByRole("button", { name: "Stop server" }).click();
  await p.waitForSelector("#home:not([hidden])");
  assert(!(await p.isVisible("#wallpaper")));
  await p.waitForTimeout(1200);
  await p.locator("#saved button").first().click();
  await p.waitForSelector("#room:not([hidden])");
  assert(await root("wall"), "The personal picture came back");
  await p.evaluate(() => {
    localStorage["wallpaper." + me] = 'x");background:url(//evil';
    applyLook(prefs);
  });
  assert(await p.evaluate(() => wallpaper.own() === ""));
  for (const v of [
    { oled: true },
    { reduceTransparency: true },
    { gamingMode: true },
  ]) {
    await setLook(v);
    assert(!(await root("wall")));
    assert.equal(await style("#modal", "backdropFilter"), "none");
  }
  await setLook({});

  // Accessibility.
  await look();
  await openPart("lookAccess");
  for (const id of ["largerText", "focusAlways", "stateCues"])
    await p.check("#" + id);
  await p.selectOption("#reduceMotion", "on");
  await save();
  await p.click('[data-room="Lounge"]');
  await p.waitForSelector("#mic:not(:disabled)");
  // RNNoise removes the fake microphone's beeps.
  await p.evaluate(() => {
    prefs.denoise = false;
    applyVoice();
  });
  await p.waitForSelector(".roomMember.speaking");
  assert.equal(
    await p.evaluate(
      () =>
        getComputedStyle(
          document.querySelector(".roomMember.speaking"),
          "::after",
        ).content,
    ),
    '"Talking"',
  );
  await p.waitForTimeout(4500);
  await p.waitForSelector(".roomMember.speaking");
  await p.screenshot({ path: "theme-access.png" });
  await p.click("#mic");
  assert.equal(await style("#mic", "outlineStyle"), "dashed");
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setContentSize(900, 625),
  );
  await shot("theme-access-900");
  await p.focus("#options");
  assert.equal(await style("#options", "outlineStyle"), "solid");
  assert(
    await p.evaluate(() => {
      const h = document.querySelector("main header");
      return h.scrollWidth <= h.clientWidth + 1;
    }),
    "Header fits at the smallest size",
  );
  // Nothing in the side panels may spill sideways with the largest text.
  await p.evaluate(() => applyLook({ ...prefs, fontSize: 18 }));
  assert.deepEqual(
    await p.evaluate(() =>
      [...document.querySelectorAll("nav > *, aside > *, nav button")]
        .filter((e) => e.checkVisibility() && e.scrollWidth > e.clientWidth + 2)
        .map((e) => e.id || e.className || e.tagName),
    ),
    [],
  );
  await look();
  await shot("theme-editor-900");
  await p.keyboard.press("Escape");
  await p.waitForFunction(() => !$("modal").open);
  await p.evaluate(() => {
    Object.assign(prefs, defaults);
    applyLook(prefs);
  });
  await look();
  await shot("theme-editor-900-normal");
  await openPart("lookAccess");
  await p.locator("#stateCues").scrollIntoViewIfNeeded();
  await shot("theme-editor-900-access");
  assert.deepEqual(errors, []);
  console.log(
    "Theme editor, sharing, contrast, OLED, glass, wallpaper and accessibility passed",
  );
})()
  .catch(async (e) => {
    console.error(e, errors);
    await p?.screenshot({ path: "theme-failed.png" }).catch(() => {});
    process.exitCode = 1;
  })
  .finally(() => app?.close());
