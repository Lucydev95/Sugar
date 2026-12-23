"use strict";
// The servers this person joined, for the start screen, and whether somebody is
// online there. Invite secrets are not kept: members get in with their identity.
const fs = require("node:fs");
const { pack, unpack } = require("./internet"),
  { NOBODY } = require("./handover-main");
const MOST = 50,
  WAIT = 12000;
const isPin = (v) => typeof v === "string" && /^[A-F0-9]{64}$/.test(v);

// The address in an invite, without its secret.
function placeOf(invite) {
  const text = String(invite || "").trim(),
    peer = unpack(text);
  if (peer) return pack(peer, `sugar://-:0/${peer.pin}/${NOBODY}`);
  const at =
    /^(?:sugar|rally):\/\/([\w.-]{1,253}:\d{1,5})\/([A-F0-9]{64})\/[a-f0-9]{64}$/.exec(
      text,
    );
  return at ? `sugar://${at[1]}/${at[2]}/${NOBODY}` : null;
}
const followed = (invite) =>
  (unpack(invite)?.secret ?? String(invite).trim().slice(-64)) === NOBODY;
// Routes come from the host, so only what search() needs is kept.
const routeOf = (r) => ({
  id: String(r?.id || "").slice(0, 64),
  addresses: (Array.isArray(r?.addresses) ? r.addresses : [])
    .filter((a) => typeof a === "string" && /^[\d.]{7,15}$/.test(a))
    .slice(0, 6),
  port: Number.isInteger(r?.port) && r.port > 0 && r.port < 65536 ? r.port : 0,
  key: /^[a-f0-9]{64}$/.test(r?.key) ? r.key : "",
  relay: Number.isInteger(r?.relay) ? r.relay : null,
});

function joined({ file, handover, identity }) {
  let entries = [];
  try {
    entries = JSON.parse(fs.readFileSync(file, "utf8")).filter(
      (e) => isPin(e?.pin) && placeOf(e.invite) && typeof e.title === "string",
    );
    for (const e of entries)
      e.routes = (Array.isArray(e.routes) ? e.routes : []).map(routeOf);
  } catch {}
  const find = (pin) => entries.find((e) => e.pin === pin);
  function save() {
    try {
      fs.writeFileSync(file + ".part", JSON.stringify(entries), {
        mode: 0o600,
      });
      fs.renameSync(file + ".part", file);
    } catch (e) {
      console.warn("Could not save the server list", e.message);
    }
  }
  return {
    remember(pin, title, invite) {
      const old = find(pin),
        place = placeOf(invite);
      if (!isPin(pin) || !(place || old)) return;
      const entry = {
        pin,
        title: String(title || "").slice(0, 50) || "Server",
        // Following a server to a stand-in must not replace the owner's address.
        invite: old && (!place || followed(invite)) ? old.invite : place,
        routes: old?.routes || [],
      };
      // The last one used comes first.
      entries = [entry, ...entries.filter((e) => e !== old)].slice(0, MOST);
      save();
    },
    routes(pin, list) {
      const entry = find(pin),
        next = (Array.isArray(list) ? list : []).slice(0, 4).map(routeOf);
      if (!entry || JSON.stringify(entry.routes) === JSON.stringify(next))
        return;
      entry.routes = next;
      save();
    },
    // Without the servers that are listed under "Host again" or "You stand in for".
    list() {
      const here = new Set(handover.kept().map((k) => k.pin));
      return entries
        .filter((e) => !here.has(e.pin))
        .map(({ pin, title }) => ({ key: pin, title }));
    },
    forget(pin) {
      entries = entries.filter((e) => e.pin !== pin);
      save();
    },
    // Whether someone else is online. The key is from list(), or the ID of a
    // server whose files are here.
    async glance(key) {
      const entry =
        find(key) || handover.kept().find((k) => k.id === key && k.routes[0]);
      if (!entry) return false;
      const found = await handover.locate(
        entry.routes,
        entry.pin,
        WAIT,
        entry.invite,
        { status: true, identity: identity(entry.pin) },
      );
      return found?.answer.online === true;
    },
    // Where the server is right now. A stand-in can host it on another computer.
    async invite(key) {
      const entry = find(key);
      if (!entry) return null;
      if (!entry.routes.length) return entry.invite;
      return (
        (await handover.search(entry.routes, entry.pin, WAIT, entry.invite)) ||
        entry.invite
      );
    },
  };
}
module.exports = { joined, placeOf };
