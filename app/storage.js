"use strict";
const path = require("node:path"),
  fs = require("node:fs"),
  crypto = require("node:crypto");
const active = new Map();
function identity(root, route) {
  const pin = route.split("/")[3];
  if (!/^[A-F0-9]{64}$/.test(pin)) throw Error("Invalid invite");
  const file = path.join(root, "identity-" + pin);
  if (!fs.existsSync(file))
    fs.writeFileSync(file, crypto.randomBytes(32).toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
  return fs.readFileSync(file, "utf8");
}
async function cancel(id) {
  const job = active.get(id);
  if (!job) return;
  active.delete(id);
  await job.file.close().catch(() => {});
  await fs.promises.unlink(job.tmp).catch(() => {});
}
let generation = 0;
function clear() {
  generation++;
  for (const id of active.keys()) cancel(id);
}
async function transfer(win, dialog, { op, id, name, size, chunk }) {
  if (op === "save") {
    const session = generation;
    if (!Number.isSafeInteger(size) || size < 0) throw Error("Invalid size");
    const safe = [
      ...String(name).replace(/[\p{C}\p{Zl}\p{Zp}<>:"/\\|?*]/gu, "_"),
    ].slice(0, 160);
    // File systems limit names to 255 bytes.
    while (Buffer.byteLength(safe.join("")) > 200) safe.pop();
    let { filePath, canceled } = await dialog.showSaveDialog(win, {
      title: "Save file from Sugar",
      defaultPath: "Sugar-" + safe.join(""),
    });
    if (session !== generation || canceled || !filePath) return null;
    // The dialog can't warn about a file that is still arriving.
    const { dir, name: base, ext } = path.parse(filePath);
    for (
      let n = 2;
      [...active.values()].some((j) => j.filePath === filePath);
      n++
    )
      filePath = path.join(dir, base + " (" + n + ")" + ext);
    const token = crypto.randomUUID(),
      tmp = path.join(path.dirname(filePath), ".sugar-" + token + ".part");
    const file = await fs.promises.open(tmp, "wx", 0o600);
    active.set(token, { tmp, file, filePath, size, bytes: 0 });
    if (session !== generation) {
      await cancel(token);
      return null;
    }
    return token;
  }
  const job = active.get(id);
  if (!job) throw Error("Transfer ended");
  try {
    if (
      op === "write" &&
      chunk instanceof ArrayBuffer &&
      chunk.byteLength <= 65536 &&
      job.bytes + chunk.byteLength <= job.size
    ) {
      const b = Buffer.from(chunk);
      let pos = 0;
      while (pos < b.length) {
        const { bytesWritten } = await job.file.write(b, pos, b.length - pos);
        if (!bytesWritten) throw Error("Disk full");
        pos += bytesWritten;
      }
      job.bytes += b.length;
      return true;
    }
    if (op === "finish" && job.bytes === job.size) {
      await job.file.close();
      await fs.promises.rename(job.tmp, job.filePath);
      active.delete(id);
      return true;
    }
    await cancel(id);
    return false;
  } catch (e) {
    await cancel(id);
    throw e;
  }
}
module.exports = { transfer, identity, clear };
