"use strict";
// Per-room non-exportable ECDH key. Trust on first use, then refuse changed keys.
const privateChat = (() => {
  const subtle = crypto.subtle,
    encode = (s) => new TextEncoder().encode(s);
  const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const decode = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
  const curve = { name: "ECDH", namedCurve: "P-256" };
  const cache = new Map();
  function request(req) {
    return new Promise((ok, no) => {
      req.onsuccess = () => ok(req.result);
      req.onerror = () => no(req.error);
    });
  }
  async function load(id) {
    const req = indexedDB.open("sugar-private-1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("keys");
    const db = await request(req);
    try {
      const saved = await request(
        db.transaction("keys").objectStore("keys").get(id),
      );
      if (saved) return saved;
      const pair = await subtle.generateKey(curve, false, ["deriveBits"]);
      const key = {
        privateKey: pair.privateKey,
        publicKey: b64(await subtle.exportKey("raw", pair.publicKey)),
      };
      await request(
        db.transaction("keys", "readwrite").objectStore("keys").add(key, id),
      );
      return key;
    } finally {
      db.close();
    }
  }
  function current(p) {
    return peers.get(p.user.id) === p && p.dc?.readyState === "open";
  }
  function refresh(p) {
    if ($("dmList") && chatWith === p.user.id) syncConversation();
  }
  function failed(p) {
    p.secure = false;
    p.securityError = tr(
      "Private chat unavailable. Check both versions and local storage.",
    );
    refresh(p);
  }
  function opened(p) {
    if (!cache.has(me)) cache.set(me, load(me));
    p.localKey = cache.get(me);
    p.challenge = b64(crypto.getRandomValues(new Uint8Array(24)));
    p.localKey
      .then((k) => {
        if (current(p))
          p.control({
            type: "dm-key",
            key: k.publicKey,
            challenge: p.challenge,
          });
      })
      .catch(() => failed(p));
  }
  async function agree(p, m) {
    if (
      p.remoteKey ||
      !p.localKey ||
      typeof m.key !== "string" ||
      m.key.length !== 88 ||
      typeof m.challenge !== "string" ||
      m.challenge.length !== 32
    )
      return;
    const key = await p.localKey;
    if (!current(p)) return;
    const remote = await subtle.importKey(
      "raw",
      decode(m.key),
      curve,
      false,
      [],
    );
    if (m.key === key.publicKey || !current(p)) return;
    const pin = "dm.pin." + me + "." + p.user.id;
    p.remoteKey = m.key;
    const pub = [key.publicKey, m.key].sort();
    const fingerprint = new Uint8Array(
      await subtle.digest("SHA-256", encode(JSON.stringify(pub))),
    );
    p.code = Array.from(fingerprint.slice(0, 16), (b) =>
      b.toString(16).padStart(2, "0"),
    )
      .join("")
      .match(/.{4}/g)
      .join(" ");
    if (!current(p)) return;
    if (localStorage[pin] && localStorage[pin] !== m.key) {
      p.changed = true;
      refresh(p);
      return;
    }
    localStorage[pin] = m.key;
    const material = await subtle.importKey(
      "raw",
      await subtle.deriveBits(
        { name: "ECDH", public: remote },
        key.privateKey,
        256,
      ),
      "HKDF",
      false,
      ["deriveKey"],
    );
    const salt = encode(JSON.stringify([p.challenge, m.challenge].sort()));
    async function derive(sender) {
      return subtle.deriveKey(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt,
          info: encode("sugar/dm/1/" + sender),
        },
        material,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
    }
    p.outKey = await derive(key.publicKey);
    p.inKey = await derive(m.key);
    p.sent = 0;
    p.received = 0;
    if (current(p)) {
      p.secure = true;
      refresh(p);
    }
  }
  async function send(p, text) {
    if (!p?.secure || !current(p)) return false;
    const seq = ++p.sent,
      iv = crypto.getRandomValues(new Uint8Array(12));
    const body = await subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encode(String(seq)) },
      p.outKey,
      encode(text),
    );
    if (!current(p)) return false;
    p.dc.send(
      JSON.stringify({ type: "dm-box", iv: b64(iv), seq, body: b64(body) }),
    );
    return true;
  }
  async function receive(p, m) {
    if (!current(p)) return;
    if (m.type === "dm-key") return agree(p, m);
    if (
      !p.secure ||
      !Number.isSafeInteger(m.seq) ||
      m.seq <= p.received ||
      typeof m.body !== "string" ||
      typeof m.iv !== "string" ||
      m.iv.length !== 16
    )
      return;
    const clear = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv: decode(m.iv),
        additionalData: encode(String(m.seq)),
      },
      p.inKey,
      decode(m.body),
    );
    if (!current(p)) return;
    p.received = m.seq;
    socialPacket(
      p,
      { type: "private", text: new TextDecoder().decode(clear) },
      true,
    );
  }
  function handle(p, m) {
    if (m.type === "private") return true;
    if (!["dm-key", "dm-box"].includes(m.type)) return false;
    p.cryptoQueue = (p.cryptoQueue || Promise.resolve())
      .then(() => receive(p, m))
      .catch(() => {
        if (m.type === "dm-key") failed(p);
        else notice(tr("Unable to authenticate a private message."));
      });
    return true;
  }
  return { opened, handle, send, refresh };
})();
