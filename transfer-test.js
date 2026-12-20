const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  crypto = require("node:crypto");
const { transfer, clear } = require("./app/storage");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-test-")),
  filePath = path.join(dir, "saved.bin");
const run = (v) =>
  transfer(null, { showSaveDialog: async () => ({ filePath }) }, v);
(async () => {
  const pending = transfer(
    null,
    { showSaveDialog: async () => ({ filePath }) },
    { op: "save", name: "stale", size: 9 },
  );
  clear();
  assert.equal(await pending, null);
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.equal(
    await transfer(
      null,
      { showSaveDialog: async () => ({ canceled: true }) },
      { op: "save", name: "no", size: 5 },
    ),
    null,
  );
  let id = await run({ op: "save", name: "cancel", size: 500 });
  assert(await run({ op: "write", id, chunk: new ArrayBuffer(300) }));
  await run({ op: "cancel", id });
  assert.deepEqual(fs.readdirSync(dir), []);
  id = await run({ op: "save", name: "overrun", size: 12 });
  assert.equal(
    await run({ op: "write", id, chunk: new ArrayBuffer(16) }),
    false,
  );
  assert.deepEqual(fs.readdirSync(dir), []);
  id = await run({ op: "save", name: "short", size: 10 });
  assert.equal(await run({ op: "finish", id }), false);
  assert.deepEqual(fs.readdirSync(dir), []);
  const size = 65 * 1024 * 1024 + 15;
  id = await run({ op: "save", name: "large", size });
  const digest = crypto.createHash("sha256");
  for (let i = 0; i < size; i += 32768) {
    const chunk = new ArrayBuffer(Math.min(32768, size - i));
    new DataView(chunk).setUint32(0, i);
    digest.update(new Uint8Array(chunk));
    assert(await run({ op: "write", id, chunk }));
  }
  assert(await run({ op: "finish", id }));
  const check = crypto.createHash("sha256");
  for await (const data of fs.createReadStream(filePath)) check.update(data);
  assert.equal(check.digest("hex"), digest.digest("hex"));
  assert.equal(fs.statSync(filePath).size, size);
  fs.unlinkSync(filePath);
  fs.rmdirSync(dir);
  console.log(
    "File cancellation, truncation, overrun and 65 MiB + 15 byte streaming digest passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(clear);
