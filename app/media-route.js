"use strict";
// One local ICE candidate per peer. Only learn a return socket from a
// binding check signed with Chromium's ephemeral ICE credentials.
const { createSocket } = require("node:dgram");
const { networkInterfaces } = require("node:os");
const { createHmac, timingSafeEqual } = require("node:crypto");
const { crc32 } = require("node:zlib");
const MAGIC = 0x2112a442;
const sign = (password, input) =>
  createHmac("sha1", password).update(input).digest();
function validCheck(b, password) {
  if (
    b.length < 44 ||
    b.readUInt16BE() !== 1 ||
    b.readUInt32BE(4) !== MAGIC ||
    b.readUInt16BE(2) !== b.length - 20
  )
    return false;
  for (let i = 20; i + 4 <= b.length; ) {
    const n = b.readUInt16BE(i + 2);
    if (i + 4 + n > b.length) return false;
    if (b.readUInt16BE(i) === 8 && n === 20) {
      const input = Buffer.from(b.subarray(0, i));
      input.writeUInt16BE(i + 4, 2);
      return timingSafeEqual(sign(password, input), b.subarray(i + 4, i + 24));
    }
    i += 4 + Math.ceil(n / 4) * 4;
  }
  return false;
}
// Answers to a binding check repeat the address the check came from, which here
// is this computer's own. Put a documentation address there and sign the answer
// again with this side's password. Null means the packet must not leave.
function mask(b, password) {
  // Anything that starts higher is encrypted media or data.
  if (b[0] > 3) return b;
  if (
    b.length < 20 ||
    b.readUInt32BE(4) !== MAGIC ||
    b.readUInt16BE(2) !== b.length - 20
  )
    return null;
  const out = Buffer.from(b);
  let changed = false;
  for (let i = 20; i < b.length; ) {
    if (i + 4 > b.length) return null;
    const type = b.readUInt16BE(i),
      n = b.readUInt16BE(i + 2);
    if (i + 4 + n > b.length) return null;
    // MAPPED-ADDRESS and XOR-MAPPED-ADDRESS
    if (type === 1 || type === 0x20) {
      if (n !== 8 || b[i + 5] !== 1) return null;
      const xor = type === 0x20 ? MAGIC : 0;
      out.writeUInt16BE((9 ^ (xor >>> 16)) & 0xffff, i + 6);
      out.writeUInt32BE((0xc0000201 ^ xor) >>> 0, i + 8);
      changed = true;
    } else if (changed && type === 8) {
      if (n !== 20) return null;
      const input = Buffer.from(out.subarray(0, i));
      input.writeUInt16BE(i + 4, 2);
      sign(password, input).copy(out, i + 4);
    } else if (changed && type === 0x8028) {
      if (n !== 4) return null;
      const input = Buffer.from(out.subarray(0, i));
      input.writeUInt16BE(i - 12, 2);
      out.writeUInt32BE((crc32(input) ^ 0x5354554e) >>> 0, i + 4);
    }
    i += 4 + Math.ceil(n / 4) * 4;
  }
  return out;
}
const own = () =>
  Object.values(networkInterfaces())
    .flat()
    .filter((i) => !i.internal && i.family === "IPv4")
    .map((i) => i.address);
const usable = (password) =>
  typeof password === "string" && /^[a-zA-Z0-9+/]{22,256}$/.test(password);
function routes(send) {
  const sockets = new Map();
  function remove(id) {
    const r = sockets.get(id);
    if (r) {
      sockets.delete(id);
      try {
        r.socket.close();
      } catch {}
    }
  }
  // "hide" is this side's own password, for someone who hides their address.
  function open({ id, password, hide }) {
    remove(id);
    if (!usable(password) || (hide !== undefined && !usable(hide))) return null;
    const [address] = own();
    if (!address) return null;
    const socket = createSocket("udp4"),
      r = { socket };
    sockets.set(id, r);
    socket.on("message", (b, src) => {
      if (b.length > 2048 || sockets.get(id) !== r) return;
      if (!r.port) {
        // With several network adapters, checks can come from any of them.
        if (!own().includes(src.address) || !validCheck(b, password)) return;
        r.port = src.port;
        r.address = src.address;
      }
      if (r.port !== src.port || r.address !== src.address) return;
      const packet = hide ? mask(b, hide) : b;
      if (packet)
        send({ type: "media", to: id, packet: packet.toString("base64") });
    });
    return new Promise((resolve) => {
      socket.once("close", () => resolve(null));
      socket.on("error", () => {
        if (sockets.get(id) === r) remove(id);
        resolve(null);
      });
      socket.bind(0, address, () =>
        resolve({ address, port: socket.address().port }),
      );
    });
  }
  function receive({ from, packet }) {
    const r = sockets.get(from);
    if (!r?.port || typeof packet !== "string" || packet.length > 2732) return;
    const b = Buffer.from(packet, "base64");
    if (b.length && b.length <= 2048)
      r.socket.send(b, r.port, r.address, () => {});
  }
  return {
    open,
    receive,
    close() {
      for (const id of sockets.keys()) remove(id);
    },
  };
}
module.exports = { routes, mask, validCheck };
