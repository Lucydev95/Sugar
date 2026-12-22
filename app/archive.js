"use strict";
// One authenticated streaming archive per stopped room. No client identities.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { pipeline } = require("node:stream/promises"),
  { promisify } = require("node:util");
const magic = Buffer.from("SUGAR08!"),
  ext = ["json", "jsonl", "social"];
const rootFile = (root, id) => {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))
    throw Error("Invalid room");
  return path.join(root, id);
};
async function key(pass, salt) {
  if (typeof pass !== "string" || pass.length < 10)
    throw Error("Use at least 10 characters for the backup password.");
  return promisify(crypto.scrypt)(pass, salt, 32, {
    N: 65536,
    r: 8,
    p: 1,
    maxmem: 128 * 1024 * 1024,
  });
}
async function save(root, id, file, pass, replace = false) {
  const base = rootFile(root, id),
    salt = crypto.randomBytes(16),
    iv = crypto.randomBytes(12);
  const sizes = ext.map((x) =>
    fs.existsSync(base + "." + x) ? fs.statSync(base + "." + x).size : 0,
  );
  if (!sizes[0]) throw Error("Missing room");
  const lengths = Buffer.alloc(24);
  sizes.forEach((v, i) => lengths.writeBigUInt64BE(BigInt(v), 8 * i));
  const header = Buffer.concat([magic, salt, iv, lengths]);
  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    await key(pass, salt),
    iv,
  );
  cipher.setAAD(header);
  async function* content() {
    yield header;
    for (let i = 0; i < ext.length; i++) {
      let left = sizes[i];
      if (!left) continue;
      for await (const data of fs.createReadStream(base + "." + ext[i])) {
        left -= data.length;
        yield cipher.update(data);
      }
      if (left !== 0) throw Error("Room changed during backup");
    }
    yield cipher.final();
    yield cipher.getAuthTag();
  }
  const tmp = file + "." + crypto.randomUUID() + ".partial";
  try {
    await pipeline(
      content(),
      fs.createWriteStream(tmp, { flags: "wx", mode: 0o600 }),
    );
    if (replace) await fs.promises.rename(tmp, file);
    else await fs.promises.copyFile(tmp, file, fs.constants.COPYFILE_EXCL);
  } finally {
    await fs.promises.unlink(tmp).catch(() => {});
  }
}
async function restore(root, file, pass) {
  const fh = await fs.promises.open(file, "r");
  const temporary = await fs.promises.mkdtemp(path.join(root, ".restore-"));
  const staged = ext.map((e) => path.join(temporary, e));
  const created = [];
  try {
    const size = (await fh.stat()).size;
    const header = Buffer.alloc(60),
      tag = Buffer.alloc(16);
    if (size < 77) throw Error("Incomplete backup");
    await fh.read(header, 0, 60, 0);
    await fh.read(tag, 0, 16, size - 16);
    const lengths = ext.map((_, i) =>
      Number(header.readBigUInt64BE(36 + 8 * i)),
    );
    if (
      !header.subarray(0, 8).equals(magic) ||
      lengths[0] > 1048576 ||
      lengths[0] < 2 ||
      lengths.reduce((x, y) => x + y, 76) !== size
    )
      throw Error("Invalid backup");
    const cipher = crypto.createDecipheriv(
      "aes-256-gcm",
      await key(pass, header.subarray(8, 24)),
      header.subarray(24, 36),
    );
    cipher.setAAD(header);
    cipher.setAuthTag(tag);
    let pos = 60;
    for (let i = 0; i < ext.length; i++) {
      const n = lengths[i];
      if (!n) continue;
      const stream = fh.createReadStream({
        start: pos,
        end: pos + n - 1,
        autoClose: false,
      });
      await pipeline(
        stream,
        async function* (source) {
          for await (const chunk of source) yield cipher.update(chunk);
        },
        fs.createWriteStream(staged[i], { flags: "wx", mode: 0o600 }),
      );
      pos += n;
    }
    try {
      cipher.final();
    } catch {
      throw Error("Wrong backup password or damaged backup");
    }
    const config = JSON.parse(await fs.promises.readFile(staged[0], "utf8"));
    const base = rootFile(root, config.id);
    if (
      typeof config.title !== "string" ||
      !Array.isArray(config.cert) ||
      !Array.isArray(config.key)
    )
      throw Error("Invalid room");
    if (ext.some((e) => fs.existsSync(base + "." + e)))
      throw Error(
        "This server already exists. Restore into an empty profile to avoid overwriting it.",
      );
    // Invalidate legacy direct invites on the destination. Preserve the certificate and member IDs.
    config.secret = crypto.randomBytes(32).toString("hex");
    await fs.promises.writeFile(staged[0], JSON.stringify(config));
    for (const i of [1, 2, 0])
      if (lengths[i]) {
        const dest = base + "." + ext[i];
        await fs.promises.copyFile(staged[i], dest, fs.constants.COPYFILE_EXCL);
        created.push(dest);
      }
    return config.id;
  } catch (e) {
    for (const dest of created) await fs.promises.unlink(dest).catch(() => {});
    throw e;
  } finally {
    await fh.close();
    await fs.promises.rm(temporary, { recursive: true, force: true });
  }
}
async function dialogAction(root, win, dialog, { id, pass }) {
  if (id) {
    const res = await dialog.showSaveDialog(win, {
      title: "Save encrypted server backup",
      defaultPath: id + ".sugarbackup",
      filters: [{ name: "Sugar backup", extensions: ["sugarbackup"] }],
    });
    if (res.canceled) return false;
    // The save dialog already asked before replacing a file.
    await save(root, id, res.filePath, pass, true);
  } else {
    const res = await dialog.showOpenDialog(win, {
      properties: ["openFile"],
      filters: [{ name: "Sugar backup", extensions: ["sugarbackup"] }],
    });
    if (res.canceled) return false;
    await restore(root, res.filePaths[0], pass);
  }
  return true;
}
module.exports = { save, restore, dialogAction };
