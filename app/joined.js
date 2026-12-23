"use strict";
// The joined servers on the start screen, and the green dot on every server
// where somebody is online.
const joinedServers = (() => {
  const EVERY = 60000,
    AT_ONCE = 3;
  // Servers with somebody online, by key. See glance() in joined-main.js.
  const lit = new Set();
  let timer,
    round = 0;
  const watched = () => [...document.querySelectorAll("#home [data-glance]")];

  function mark(b) {
    const on = prefs.serverDots && lit.has(b.dataset.glance);
    let dot = b.querySelector(".onlineDot");
    if (on === !!dot) return;
    if (!on) return dot.remove();
    dot = el("i", null, "onlineDot");
    dot.title = tr("Someone is online");
    dot.setAttribute("role", "img");
    dot.setAttribute("aria-label", dot.title);
    b.append(dot);
  }
  function watch(b, key) {
    b.dataset.glance = key;
    mark(b);
  }
  // Only while somebody can see the start screen.
  async function refresh() {
    clearTimeout(timer);
    const turn = ++round;
    const list = watched();
    list.forEach(mark);
    if (!prefs.serverDots || tucked || $("home").hidden) return;
    const keys = [...new Set(list.map((b) => b.dataset.glance))];
    async function ask() {
      for (let key; turn === round && (key = keys.shift()); ) {
        const online = await api.glance(key).catch(() => false);
        if (turn !== round) return;
        lit[online ? "add" : "delete"](key);
        for (const b of watched()) if (b.dataset.glance === key) mark(b);
      }
    }
    await Promise.all(Array.from({ length: AT_ONCE }, ask));
    if (turn === round) timer = setTimeout(refresh, EVERY);
  }
  async function enter({ key }) {
    if ($("start").disabled || installingLinux) return;
    if (!$("nickname").value.trim())
      return notice(tr("Enter your display name"));
    mode(true);
    $("start").disabled = true;
    $("start").textContent = tr("Connecting…");
    const invite = await api.savedInvite(key).catch(() => null);
    $("start").disabled = false;
    mode(true);
    if (invite) start({ invite });
  }
  function remove({ key, title }) {
    const c = modal(tr("Remove {0} from the list?", title));
    c.append(
      el(
        "p",
        tr(
          "Only this list changes. To come back later, you need an invite again.",
        ),
      ),
    );
    button(c, tr("Cancel"), () => $("modal").close());
    button(c, tr("Remove"), async () => {
      await api.forgetServer(key);
      $("modal").close();
      saved();
    }).classList.add("danger");
  }
  function draw(list) {
    const box = $("joined");
    box.replaceChildren();
    box.hidden = !list.length;
    if (list.length) box.append(el("h4", tr("Your servers")));
    for (const s of list) {
      const row = el("div", null, "joinedServer");
      watch(
        button(row, s.title, () => enter(s), "users"),
        s.key,
      );
      const x = button(row, "", () => remove(s), "x");
      x.title = tr("Remove from the list");
      x.setAttribute("aria-label", x.title);
      box.append(row);
    }
    refresh();
  }
  api.onShown(() => refresh());
  return { draw, watch, refresh };
})();
