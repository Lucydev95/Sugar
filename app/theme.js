"use strict";
// Pure logic, also loaded by theme-test.js in plain node.
const themeLogic = (() => {
  // "" in an optional color means "work it out from the other colors".
  const required = ["accent", "baseColor"],
    optional = [
      "backColor",
      "panelColor",
      "chatColor",
      "textColor",
      "mutedColor",
    ],
    numbers = { radius: [0, 160], fontSize: [12, 18], glass: [0, 55] },
    keys = [...required, ...optional, ...Object.keys(numbers), "oled"],
    personal = {
      density: ["compact", "spacious"],
      reduceMotion: ["system", "on", "off"],
      wallpaperArea: ["room", "feed", "off"],
      wallpaperDim: [72, 95],
      wallpaperBlur: [0, 30],
    },
    switches = [
      "gamingMode",
      "highContrast",
      "largerText",
      "reduceTransparency",
      "focusAlways",
      "stateCues",
    ];
  const longest = 2000,
    limit = 24,
    hex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
  const clamp = (v, [min, max]) => Math.min(max, Math.max(min, Math.round(v)));
  const plain = (v) => !!v && typeof v === "object" && !Array.isArray(v);

  function cleanName(v) {
    return typeof v === "string"
      ? [
          ...v
            .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, " ")
            .replace(/\s+/g, " ")
            .trim(),
        ]
          .slice(0, 32)
          .join("")
          .trim()
      : "";
  }
  // Repairs stored settings, so a damaged value never reaches the page.
  function repair(prefs, defaults) {
    // "Animate avatars and transitions" became "Reduce motion" in 1.0.
    if (prefs.motion === false && prefs.reduceMotion === "system")
      prefs.reduceMotion = "on";
    delete prefs.motion;
    for (const k of required) if (!hex(prefs[k])) prefs[k] = defaults[k];
    for (const k of optional) if (!hex(prefs[k])) prefs[k] = "";
    for (const [k, range] of [
      ...Object.entries(numbers),
      ...Object.entries(personal),
    ])
      if (typeof range[0] === "string") {
        if (!range.includes(prefs[k])) prefs[k] = defaults[k];
      } else
        prefs[k] = Number.isFinite(prefs[k])
          ? clamp(prefs[k], range)
          : defaults[k];
    for (const k of [...switches, "oled"])
      if (typeof prefs[k] !== "boolean") prefs[k] = defaults[k];
  }
  const colorsOf = (v) =>
    [...required, ...optional].every(
      (k) => hex(v[k]) || (optional.includes(k) && v[k] === ""),
    );
  // A theme from a friend is untrusted. Unknown keys are refused, not ignored.
  function check(v) {
    if (!plain(v) || v.sugarTheme !== 1)
      throw Error("That is not a Sugar theme.");
    const known = ["sugarTheme", "name", ...keys];
    if (Object.keys(v).some((k) => !known.includes(k)))
      throw Error(
        "This theme has parts Sugar does not know. It was not added.",
      );
    const theme = { name: cleanName(v.name) };
    if (!theme.name) throw Error("This theme has no name.");
    for (const k of optional) theme[k] = "";
    Object.assign(theme, { radius: 100, fontSize: 14, glass: 29, oled: false });
    for (const k of keys) if (Object.hasOwn(v, k)) theme[k] = v[k];
    if (!colorsOf(theme))
      throw Error("This theme has a color Sugar cannot read.");
    for (const k in numbers) {
      if (!Number.isFinite(theme[k]))
        throw Error("This theme has a number Sugar cannot read.");
      theme[k] = clamp(theme[k], numbers[k]);
    }
    if (typeof theme.oled !== "boolean")
      throw Error("This theme has a setting Sugar cannot read.");
    return theme;
  }
  function parse(text) {
    if (typeof text !== "string" || !text.trim())
      throw Error("Paste a theme first.");
    if (text.length > longest) throw Error("That is too long to be a theme.");
    let v;
    try {
      v = JSON.parse(text);
    } catch {
      throw Error("That is not a Sugar theme.");
    }
    return check(v);
  }
  function pick(look, name) {
    const theme = { sugarTheme: 1, name: cleanName(name) };
    for (const k of keys) theme[k] = look[k];
    return theme;
  }
  function readList(text) {
    let list;
    try {
      list = JSON.parse(text || "[]");
    } catch {}
    const themes = [];
    for (const v of Array.isArray(list) ? list.slice(0, limit) : [])
      try {
        const theme = check(v);
        if (!find(themes, theme.name)) themes.push(theme);
      } catch {}
    return themes;
  }
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const find = (themes, name) => themes.find((t) => same(t.name, name));
  function freeName(name, taken) {
    let next = name;
    for (let n = 2; taken.some((t) => same(t, next)); n++)
      next = [...name].slice(0, 28).join("") + " " + n;
    return next;
  }

  /* Colors are [r, g, b] from 0 to 1. */
  const rgb = (h) =>
    [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const toHex = (c) =>
    "#" +
    c
      .map((v) =>
        Math.round(Math.min(1, Math.max(0, v)) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  const mix = (a, b, share) => a.map((v, i) => v * share + b[i] * (1 - share));
  const luminance = (c) => {
    const [r, g, b] = c.map((v) =>
      v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  function contrast(a, b) {
    const x = luminance(a) + 0.05,
      y = luminance(b) + 0.05;
    return Math.max(x, y) / Math.min(x, y);
  }
  function hue([r, g, b]) {
    const max = Math.max(r, g, b),
      size = max - Math.min(r, g, b);
    if (!size) return 0;
    const h =
      max === r
        ? ((g - b) / size) % 6
        : max === g
          ? (b - r) / size + 2
          : (r - g) / size + 4;
    return (h * 60 + 360) % 360;
  }
  return {
    keys,
    optional,
    numbers,
    personal,
    longest,
    limit,
    hex,
    cleanName,
    repair,
    check,
    parse,
    pick,
    readList,
    find,
    freeName,
    rgb,
    toHex,
    mix,
    luminance,
    contrast,
    hue,
  };
})();
if (typeof module !== "undefined") module.exports = themeLogic;

if (typeof window !== "undefined") {
  themeLogic.repair(prefs, defaults);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  calm.addEventListener("change", () => applyLook(shownLook));
}
let shownLook;
// Everything a theme changes is a class or a custom property on the root
// element, so a pop-out window only has to copy those two attributes.
function applyTheme(d) {
  shownLook = d;
  const t = themeLogic,
    root = document.documentElement,
    set = (key, value) =>
      value
        ? root.style.setProperty(key, value)
        : root.style.removeProperty(key),
    color = (key) => (t.hex(d[key]) ? d[key] : ""),
    flag = (name, on) => root.classList.toggle(name, !!on);
  const evilBase = d.baseColor === "#120e13",
    evil =
      evilBase &&
      !d.oled &&
      !d.highContrast &&
      !t.optional.some((key) => color(key)),
    light =
      !d.oled &&
      t.luminance(
        t.rgb(color("panelColor") || color("baseColor") || "#000000"),
      ) > 0.3;
  flag("evil", evil);
  flag("evilMark", evilBase);
  flag("lightTheme", light);
  flag("oled", d.oled);
  flag("highContrast", d.highContrast);
  flag("focusAlways", d.focusAlways);
  flag("stateCues", d.stateCues);
  flag(
    "quiet",
    d.gamingMode ||
      d.reduceMotion === "on" ||
      (d.reduceMotion !== "off" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches),
  );
  const flat = d.oled || d.highContrast || d.reduceTransparency || d.gamingMode;
  flag("flat", flat);
  const wall = !flat && wallpaper.draw(d);

  // On a light theme the accent gets darker until it can be read.
  const darkened = (c, bg) => {
    const least = d.highContrast ? 12 : wall ? 9 : 5.6;
    let share = 1;
    while (share > 0 && t.contrast(t.mix(c, [0, 0, 0], share), bg) < least)
      share -= 0.05;
    return t.mix(c, [0, 0, 0], Math.max(0, share));
  };
  const accent = t.rgb(color("accent") || defaults.accent),
    aqua = light
      ? darkened(accent, t.rgb(color("panelColor") || color("baseColor")))
      : t.mix(accent, [1, 1, 1], d.highContrast ? 0.5 : 0.78),
    dark = [0.02, 0.15, 0.23],
    darkInk = t.contrast(aqua, dark) >= t.contrast(aqua, [1, 1, 1]);
  set("--accent", color("accent") || defaults.accent);
  set("--base", color("baseColor") || defaults.baseColor);
  // The Evil look brings its own shades.
  set("--aqua", !evil && t.toHex(aqua));
  set("--on-accent", darkInk ? "#05273a" : "#ffffff");
  set("--on-accent-icon", darkInk ? "none" : "invert(1)");
  // Icons are black pictures, so a filter gives them the accent color.
  const turn = Math.round(t.hue(accent) - 172),
    gray = Math.max(...accent) - Math.min(...accent) < 0.15;
  set(
    "--picked-icon",
    light || gray
      ? "var(--icon)"
      : "invert(84%) sepia(46%) saturate(538%) hue-rotate(" +
          (117 + turn) +
          "deg)",
  );
  const surface = (key) => !d.oled && color(key);
  set("--back", surface("backColor"));
  set("--panel", surface("panelColor"));
  set("--deep", surface("panelColor"));
  set("--chat", surface("chatColor"));
  set("--text", color("textColor"));
  set(
    "--muted",
    color("mutedColor") ||
      (color("textColor") &&
        "color-mix(in srgb, var(--text) 74%, var(--panel))"),
  );
  set("--round", d.radius / 100);
  if (!d.radius) set("--round", "0");
  set("--text-zoom", Math.max(d.fontSize, d.largerText ? 17 : 0) / 14);

  flag("wall", wall);
  flag("wallFeed", wall && d.wallpaperArea === "feed");
  // A picture behind the panels needs more cover than a soft gradient.
  set("--solid", 100 - d.glass * (wall ? 20 / 55 : 1) + "%");
  set("--dim", wall && d.wallpaperDim + "%");
}

/* The server's picture, a built-in one, or one kept on this device. */
const wallpaper = (() => {
  if (typeof document === "undefined") return;
  const builtIn = ["tide", "aurora", "dusk", "graphite"],
    layer = el("div"),
    picture = el("div");
  layer.id = "wallpaper";
  layer.setAttribute("aria-hidden", "true");
  layer.append(picture);
  document.body.prepend(layer);
  // undefined until something is picked in Settings.
  let draft,
    drawn = "";
  const slot = () => "wallpaper." + me;
  const valid = (v) => builtIn.includes(v) || safeImg(v);
  function own() {
    if (draft !== undefined) return draft;
    const saved = me && localStorage[slot()];
    return saved && valid(saved) ? saved : "";
  }
  const served = () =>
    typeof meta !== "undefined" && safeImg(meta?.background)
      ? meta.background
      : "";
  return {
    builtIn,
    own,
    served,
    // Returns whether there is something to show.
    draw(d) {
      const source = me && d.wallpaperArea !== "off" ? own() || served() : "";
      if (source !== drawn) {
        drawn = source;
        const named = builtIn.includes(source);
        if (named) picture.dataset.wall = source;
        else delete picture.dataset.wall;
        picture.style.backgroundImage =
          source && !named ? 'url("' + source + '")' : "";
      }
      picture.style.filter = d.wallpaperBlur
        ? "blur(" + d.wallpaperBlur + "px)"
        : "";
      picture.style.inset = -2 * d.wallpaperBlur + "px";
      return !!source;
    },
    refresh: () => applyLook(shownLook),
    choose(value) {
      draft = value;
    },
    revert() {
      draft = undefined;
    },
    commit() {
      if (draft === undefined) return;
      if (me)
        try {
          if (draft) localStorage[slot()] = draft;
          else delete localStorage[slot()];
        } catch {
          throw Error(
            "Sugar has no space left on this device for your picture. Remove your picture from another server, or use a built-in wallpaper.",
          );
        }
      draft = undefined;
    },
  };
})();

const builtInThemes = [
  ["Lagoon", "#54e8d5", "#0b2038"],
  ["Glacier", "#79caff", "#112944"],
  ["Reef", "#6cf5af", "#062f30"],
  ["Evil", "#ff4056", "#120e13"],
  ["Ember", "#ffbb78", "#302327"],
];
// Turns any color expression into [r, g, b, alpha] the way the page shows it.
function readColor(probe, value) {
  probe.style.color = value;
  const text = getComputedStyle(probe).color,
    n = (text.match(/-?[\d.]+(e-?\d+)?/gi) || []).map(Number);
  const scale = text.startsWith("color(") ? 1 : 255;
  return [n[0] / scale, n[1] / scale, n[2] / scale, n[3] ?? 1];
}

function themeFields(c, d) {
  const t = themeLogic,
    inputs = {},
    probe = el("i");
  probe.hidden = true;
  let themes = t.readList(localStorage.sugarThemes),
    chosen = "";

  function section(title, id) {
    const box = el("details", null, "lookSection");
    box.id = id;
    box.append(el("summary", title));
    c.append(box);
    return box;
  }
  function note(root, text) {
    const n = el("small", text);
    root.append(n);
    return n;
  }
  function range(root, id, title, unit) {
    const l = el("label", title),
      n = el("span"),
      r = el("input"),
      [min, max] = t.numbers[id] || t.personal[id];
    r.type = "range";
    r.id = id;
    Object.assign(r, { min, max, value: d[id] });
    n.textContent = r.value + unit;
    r.oninput = () => {
      d[id] = Number(r.value);
      n.textContent = r.value + unit;
      changed();
    };
    l.append(n, r);
    root.append(l);
    inputs[id] = r;
  }
  function colorField(root, id, title) {
    const l = el("label", title),
      i = el("input");
    i.type = "color";
    i.id = id;
    i.value = d[id];
    i.oninput = () => {
      d[id] = i.value;
      changed();
    };
    l.append(i);
    inputs[id] = i;
    if (!t.optional.includes(id)) return root.append(l);
    const cell = group(root, "autoColor"),
      auto = button(cell, "Auto", () => {
        d[id] = "";
        changed();
      });
    cell.prepend(l);
    auto.setAttribute("aria-label", "Automatic " + title.toLowerCase());
    i.auto = auto;
  }

  /* preview */
  const shelf = group(c, "lookStage"),
    stage = group(shelf, "lookPreview");
  stage.setAttribute("aria-hidden", "true");
  const side = group(stage, "lookSide"),
    talk = group(stage, "lookChat");
  side.append(
    el("b", "Campfire"),
    el("span", "# hangout", "on"),
    el("span", "# plans"),
    el("small", "Quiet text"),
  );
  const line = group(talk, "lookLine"),
    words = el("div");
  words.append(
    el("b", "Juno"),
    el("small", "20:14"),
    el("p", "This is how messages look."),
  );
  line.append(avatar("Juno"), words);
  const foot = group(talk, "lookFoot");
  foot.append(el("span", "Write here", "field"), el("span", "Button", "go"));
  const warning = el("small", "");
  warning.id = "contrastNote";
  warning.setAttribute("role", "status");
  c.append(warning, probe);

  /* themes */
  c.append(el("h4", "Theme"));
  const palettes = group(c, "palettes"),
    mine = group(c, "palettes");
  mine.id = "myThemes";
  function chip(root, name, theme, use) {
    const b = button(root, "", use);
    b.append(el("span", name));
    b.title = name;
    b.style.setProperty("--chip", theme.accent);
    b.style.setProperty("--swatch", theme.baseColor);
    b.style.setProperty(
      "--swatch-text",
      t.luminance(t.rgb(theme.baseColor)) > 0.3 ? "#0d1c2b" : "#eefaff",
    );
    return b;
  }
  for (const [name, accent, baseColor] of builtInThemes)
    chip(palettes, name, { accent, baseColor }, () => {
      for (const key of t.optional) d[key] = "";
      Object.assign(d, { accent, baseColor });
      chosen = "";
      changed();
    }).same = () =>
      d.accent === accent &&
      d.baseColor === baseColor &&
      t.optional.every((key) => !d[key]);
  function drawThemes() {
    mine.replaceChildren();
    mine.hidden = !themes.length;
    for (const theme of themes)
      chip(mine, theme.name, theme, () => use(theme)).same = () =>
        t.keys.every((key) => d[key] === theme[key]);
  }
  function use(theme) {
    for (const key of t.keys) d[key] = theme[key];
    chosen = theme.name;
    name.value = theme.name;
    changed();
  }
  const main = group(c);
  colorField(main, "accent", "Accent");
  colorField(main, "baseColor", "Panel tint");
  inputs.oled = toggle(c, "oled", "OLED black · pure black, no glass", d);

  const more = section("Colors, corners and text size", "lookColors"),
    extra = group(more, "pair");
  for (const [id, title] of [
    ["backColor", "Background"],
    ["panelColor", "Panels"],
    ["chatColor", "Message area"],
    ["textColor", "Text"],
    ["mutedColor", "Quiet text"],
  ])
    colorField(extra, id, title);
  note(more, "Auto works a color out from the accent and panel tint.");
  const sizes = group(more);
  range(sizes, "radius", "Corner roundness", "%");
  range(sizes, "fontSize", "Text size", " px");

  /* save and share */
  const keep = section("Save and share themes", "lookShare"),
    nameLabel = el("label", "Theme name"),
    name = el("input");
  name.id = "themeName";
  name.maxLength = 32;
  name.placeholder = "Midnight tide";
  nameLabel.append(name);
  keep.append(nameLabel);
  const keepRow = group(keep, "lookRow"),
    save = button(keepRow, "Save theme", saveTheme),
    rename = button(keepRow, "Rename", renameTheme),
    remove = button(keepRow, "Delete", deleteTheme);
  save.id = "themeSave";
  rename.id = "themeRename";
  remove.id = "themeDelete";
  const paste = el("textarea"),
    pasteLabel = el("label", "Theme from a friend"),
    file = el("input");
  paste.id = "themeText";
  paste.rows = 2;
  paste.maxLength = t.longest + 1;
  paste.placeholder = "Paste theme text here";
  pasteLabel.append(paste);
  file.type = "file";
  file.id = "themeFile";
  file.accept = ".json,application/json";
  file.hidden = true;
  const give = group(keep, "lookRow");
  button(give, "Copy theme text", async () => {
    await api.copy(JSON.stringify(shared()));
    said("Theme text copied. Send it to a friend.");
  }).id = "themeCopy";
  button(give, "Save as file", () => {
    const link = el("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(shared(), null, 2)], {
        type: "application/json",
      }),
    );
    link.download =
      "Sugar theme " +
      shared().name.replace(/[^\p{L}\p{N} _-]/gu, "") +
      ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }).id = "themeExport";
  keep.append(pasteLabel);
  const take = group(keep, "lookRow");
  button(take, "Add theme", () => addTheme(paste.value)).id = "themeAdd";
  button(take, "Open a file", () => file.click());
  keep.append(file);
  const status = note(keep, "");
  status.id = "themeNote";
  status.setAttribute("role", "status");
  const said = (text) => (status.textContent = text);
  const shared = () => t.pick(d, name.value || chosen || "My theme");
  file.onchange = async () => {
    const f = file.files[0];
    file.value = "";
    if (!f) return;
    if (f.size > t.longest * 4) return said("That is too long to be a theme.");
    addTheme(await f.text().catch(() => ""));
  };
  function store(next) {
    try {
      localStorage.sugarThemes = JSON.stringify(
        next.map((theme) => ({ sugarTheme: 1, ...theme })),
      );
    } catch {
      said("Sugar has no space left on this device. Delete a theme first.");
      return false;
    }
    themes = next;
    drawThemes();
    return true;
  }
  const reserved = (v) =>
    t.find(
      builtInThemes.map(([name]) => ({ name })),
      v,
    );
  function wanted() {
    const v = t.cleanName(name.value);
    if (!v) said("Give the theme a name first.");
    else if (reserved(v))
      said("A built-in theme uses that name. Pick another.");
    else return v;
    name.focus();
  }
  function saveTheme() {
    const v = wanted();
    if (!v) return;
    const old = t.find(themes, v);
    if (!old && themes.length >= t.limit)
      return said("You have " + t.limit + " themes. Delete one first.");
    const theme = t.check(t.pick(d, v));
    if (
      !store(
        old ? themes.map((x) => (x === old ? theme : x)) : [...themes, theme],
      )
    )
      return;
    chosen = theme.name;
    changed();
    said(
      (old ? "Theme replaced. " : "Theme saved. ") +
        "Save settings to keep using it.",
    );
  }
  function renameTheme() {
    const v = wanted(),
      old = t.find(themes, chosen),
      other = v && t.find(themes, v);
    if (!v || !old) return;
    if (other && other !== old)
      return said("You already have a theme with that name.");
    const theme = { ...old, name: v };
    if (!store(themes.map((x) => (x === old ? theme : x)))) return;
    chosen = v;
    changed();
    said("Theme renamed.");
  }
  function deleteTheme() {
    if (!remove.sure) {
      remove.sure = true;
      remove.textContent = "Really delete?";
      return;
    }
    if (!store(themes.filter((x) => x.name !== chosen))) return;
    chosen = name.value = "";
    changed();
    said("Theme deleted.");
    name.focus();
  }
  const unsure = () => {
    remove.sure = false;
    remove.textContent = "Delete";
  };
  remove.onblur = unsure;
  function addTheme(text) {
    let theme;
    try {
      theme = t.parse(text);
    } catch (e) {
      return said(e.message);
    }
    if (themes.length >= t.limit)
      return said("You have " + t.limit + " themes. Delete one first.");
    theme.name = t.freeName(theme.name, [
      ...themes.map((x) => x.name),
      ...builtInThemes.map(([n]) => n),
    ]);
    if (!store([...themes, theme])) return;
    paste.value = "";
    use(theme);
    said("Added “" + theme.name + "”. Save settings to keep using it.");
  }
  name.oninput = buttons;
  function buttons() {
    unsure();
    const custom = !!t.find(themes, chosen);
    save.textContent = t.find(themes, t.cleanName(name.value))
      ? "Replace theme"
      : "Save theme";
    rename.disabled = remove.disabled = !custom;
  }

  /* glass and layout */
  c.append(el("h4", "Glass and layout"));
  // One column: a controller can only leave a slider up or down.
  const layout = group(c, "lookLayout");
  range(layout, "glass", "Panel transparency", "%");
  selectField(
    layout,
    "density",
    "Spacing",
    [
      ["compact", "Compact"],
      ["spacious", "Spacious"],
    ],
    d,
  );
  layoutFields(c);

  /* wallpaper */
  const wall = section("Server wallpaper", "lookWallpaper"),
    area = group(wall);
  selectField(
    area,
    "wallpaperArea",
    "Show wallpaper",
    [
      ["room", "Behind the whole room"],
      ["feed", "Behind messages only"],
      ["off", "Hidden"],
    ],
    d,
  );
  const tune = group(wall);
  range(tune, "wallpaperDim", "Dim", "%");
  range(tune, "wallpaperBlur", "Blur", " px");
  const plain = note(wall, "");
  const here = el("div");
  wall.append(here);
  here.append(el("h4", "Wallpaper for this server"));
  const choices = group(here, "walls"),
    pictureNote = el("small"),
    pictureFile = el("input");
  pictureNote.setAttribute("role", "status");
  pictureNote.id = "wallpaperNote";
  pictureFile.type = "file";
  pictureFile.accept = "image/*";
  pictureFile.id = "wallpaperFile";
  pictureFile.hidden = true;
  function wallChoice(title, value) {
    const b = button(choices, "", () => {
      wallpaper.choose(value);
      changed();
    });
    b.append(el("span", title));
    b.value = value;
    if (value) b.dataset.wall = value;
    return b;
  }
  const servers = wallChoice("Server", "");
  for (const v of wallpaper.builtIn)
    wallChoice(v[0].toUpperCase() + v.slice(1), v);
  const upload = wallChoice("My picture", "file");
  delete upload.dataset.wall;
  upload.id = "wallpaperPick";
  upload.onclick = () => pictureFile.click();
  here.append(pictureFile, pictureNote);
  if (!me) {
    here.replaceChildren(
      el("small", "Join or host a server to pick a wallpaper for it."),
    );
  }
  pictureFile.onchange = async () => {
    const f = pictureFile.files[0],
      server = me;
    pictureFile.value = "";
    if (!f) return;
    pictureNote.textContent = "Processing…";
    try {
      const data = await picture(f, 1280, 720).catch(() =>
        picture(f, 960, 540),
      );
      if (!here.isConnected || !$("modal").open || me !== server) return;
      wallpaper.choose(data);
      changed();
      pictureNote.textContent =
        "Only you see this picture. It stays on this device.";
    } catch (e) {
      pictureNote.textContent =
        e.name === "InvalidStateError"
          ? "Sugar cannot open that picture. Try another one."
          : e.message;
    }
  };

  /* accessibility */
  const access = section("Accessibility", "lookAccess");
  selectField(
    group(access),
    "reduceMotion",
    "Reduce motion",
    [
      ["system", "Follow system"],
      ["on", "On · no animations"],
      ["off", "Off · always animate"],
    ],
    d,
  );
  const aids = group(access, "pair switches");
  for (const [id, title] of [
    ["highContrast", "High contrast"],
    ["largerText", "Larger text"],
    ["reduceTransparency", "Reduce transparency"],
    ["focusAlways", "Always outline the focused control"],
    ["stateCues", "Mark states without color"],
  ])
    toggle(aids, id, title, d);
  note(
    access,
    "Marks add words, lines and underlines for who is talking, muted, unread and selected.",
  );

  /* gaming */
  c.append(el("h4", "Gaming and controller"));
  toggle(
    c,
    "gamingMode",
    "Gaming mode · hide member sidebar and minimize effects",
    d,
  );
  const pad = group(c, "pair switches");
  toggle(pad, "controller", "Navigate with a controller", d);
  toggle(pad, "controllerSwap", "Swap A and B · Nintendo layout", d);
  note(
    c,
    "Your look is saved on this device. Gaming mode keeps the voice controls and streams visible.",
  );

  function warn() {
    const back = readColor(probe, "var(--back)"),
      over = (value) => {
        const top = readColor(probe, value);
        return t.mix(top, back, top[3]).slice(0, 3);
      },
      chat = over("var(--chat-glass)"),
      side = over("var(--glass)"),
      weak = [];
    for (const [color, title] of [
      ["var(--text)", "Text"],
      ["var(--muted)", "Quiet text"],
      ["var(--aqua)", "Accent text"],
    ]) {
      const ink = readColor(probe, color).slice(0, 3),
        bad = [
          [side, "the panels"],
          [chat, "the message area"],
        ].filter(([bg]) => t.contrast(ink, bg) < 4.5);
      if (bad.length)
        weak.push(
          title +
            " is hard to read on " +
            bad.map((x) => x[1]).join(" and ") +
            ".",
        );
    }
    warning.textContent = weak.length
      ? weak.join(" ") + " Try a lighter or darker color."
      : "";
  }
  // Shows the draft everywhere: the app behind, the preview and the fields.
  function changed() {
    applyLook(d);
    for (const id of ["accent", "baseColor", ...t.optional]) {
      const i = inputs[id];
      i.value =
        d[id] ||
        t.toHex(
          readColor(
            probe,
            "var(--" +
              {
                backColor: "back",
                panelColor: "deep",
                chatColor: "chat",
                textColor: "text",
                mutedColor: "muted",
              }[id] +
              ")",
          ).slice(0, 3),
        );
      if (i.auto) i.auto.setAttribute("aria-pressed", String(!d[id]));
    }
    for (const id of ["radius", "fontSize", "glass"]) {
      const i = inputs[id];
      if (i.value === String(d[id])) continue;
      i.value = d[id];
      i.previousElementSibling.textContent =
        d[id] + { radius: "%", fontSize: " px", glass: "%" }[id];
    }
    inputs.oled.checked = d.oled;
    for (const b of c.querySelectorAll(".palettes button"))
      b.setAttribute("aria-pressed", String(b.same()));
    const own = wallpaper.own(),
      custom = own && !wallpaper.builtIn.includes(own);
    for (const b of choices.children)
      b.setAttribute(
        "aria-pressed",
        String(b === upload ? !!custom : b.value === own),
      );
    // A 100 KB style attribute is only worth writing when it changes.
    for (const [b, src] of [
      [upload, custom ? own : ""],
      [servers, wallpaper.served()],
    ])
      if (b.shown !== src) {
        b.shown = src;
        b.style.backgroundImage = src ? 'url("' + src + '")' : "";
      }
    const reason =
      (d.oled && "OLED black") ||
      (d.highContrast && "high contrast") ||
      (d.reduceTransparency && "reduced transparency") ||
      (d.gamingMode && "gaming mode");
    plain.textContent = reason
      ? "Wallpaper is off while " + reason + " is on."
      : "";
    plain.hidden = !reason;
    inputs.glass.disabled = !!reason;
    inputs.wallpaperDim.disabled = inputs.wallpaperBlur.disabled =
      !!reason || d.wallpaperArea === "off";
    for (const id of ["backColor", "panelColor", "chatColor"])
      inputs[id].disabled = inputs[id].auto.disabled = d.oled;
    buttons();
    warn();
  }
  drawThemes();
  c.addEventListener("change", (e) => {
    if (e.target !== name && e.target !== paste) changed();
  });
  c.addEventListener("lookreset", () => {
    wallpaper.choose("");
    chosen = name.value = "";
    changed();
  });
  changed();
}
