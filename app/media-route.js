"use strict";
// One local ICE candidate per peer. Only learn a return socket from a
// binding check signed with Chromium's ephemeral ICE credentials.
const { createSocket } = require("node:dgram");
const { networkInterfaces } = require("node:os");
const { createHmac, timingSafeEqual } = require("node:crypto");
function validCheck(b, password) {
  if (
    b.length < 44 ||
    b.readUInt16BE() !== 1 ||
    b.readUInt32BE(4) !== 0x2112a442 ||
    b.readUInt16BE(2) !== b.length - 20
  )
    return false;
  for (let i = 20; i + 4 <= b.length;) {
    const n = b.readUInt16BE(i + 2);
    if (i + 4 + n > b.length) return false;
    if (b.readUInt16BE(i) === 8 && n === 20) {
      const input = Buffer.from(b.subarray(0, i));
      input.writeUInt16BE(i + 4, 2);
      return timingSafeEqual(
        createHmac("sha1", password).update(input).digest(),
        b.subarray(i + 4, i + 24),
      );
    }
    i += 4 + Math.ceil(n / 4) * 4;
  }
  return false;
}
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
  function open({ id, password }) {
    remove(id);
    if (!password || !/^[a-zA-Z0-9+/]{22,256}$/.test(password)) return null;
    const address = Object.values(networkInterfaces())
      .flat()
      .find((i) => !i.internal && i.family === "IPv4")?.address;
    if (!address) return null;
    const socket = createSocket("udp4"),
      r = { socket };
    sockets.set(id, r);
    socket.on("message", (b, src) => {
      if (src.address !== address || b.length > 2048 || sockets.get(id) !== r)
        return;
      if (!r.port) {
        if (!validCheck(b, password)) return;
        r.port = src.port;
      }
      if (r.port === src.port)
        send({ type: "media", to: id, packet: b.toString("base64") });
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
      r.socket.send(b, r.port, r.socket.address().address, () => {});
  }
  return {
    open,
    receive,
    close() {
      for (const id of sockets.keys()) remove(id);
    },
  };
}
module.exports = { routes };
