const assert = require("node:assert/strict"),
  vm = require("node:vm"),
  fs = require("node:fs");
const { args } = require("./app/encoder");
const ctx = { api: { onPacket: () => {} }, console, tr: require("./app/lang") };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync("app/hardware.js", "utf8"), ctx);
let list = [];
for (const driver of ["nvenc", "amf", "qsv"])
  for (const codec of ["av1", "h264"]) {
    const pair = { driver, codec };
    list.push(pair);
    const a = args({
      ...pair,
      w: 1920,
      h: 1080,
      fps: 60,
      mbps: 30,
      format: "I420",
    });
    assert(
      a.includes(codec + "_" + driver) &&
        a.includes("1920x1080") &&
        a.includes("60") &&
        a.includes("30M"),
    );
    assert.equal(a.at(-1), "pipe:1");
    assert.throws(() =>
      args({
        ...pair,
        w: 1920,
        h: 1080,
        fps: 60,
        mbps: "30 -f flv",
        format: "I420",
      }),
    );
  }
let n = 0;
for (const encoder of ["auto", "nvenc", "amf", "qsv", "webrtc"])
  for (const codec of ["auto", "av1", "h264"])
    for (let mask = 0; mask < 64; mask++)
      for (let a = 0; a < 3; a++)
        for (let h = 0; h < 3; h++) {
          const available = list.filter((_, i) => mask & (1 << i));
          const ranked = ctx.choices(available, { encoder, codec }, [
            { caps: { av1: a, h264: h } },
          ]);
          const expected = available.filter(
            (c) =>
              (encoder === "auto" || encoder === c.driver) &&
              (codec === "auto" || codec === c.codec) &&
              (c.codec === "av1" ? a : h),
          );
          assert.equal(ranked.length, expected.length);
          for (const candidate of ranked) assert(expected.includes(candidate));
          n++;
        }
const auto = { encoder: "auto", codec: "auto" };
for (const [caps, codec] of [
  [{ av1: 2, h264: 2 }, "av1"],
  [{ av1: 1, h264: 2 }, "h264"],
  [{ av1: 1, h264: 1 }, "h264"],
]) {
  const best = ctx.choices(list, auto, [{ caps }])[0];
  assert.equal(best.driver, "nvenc");
  assert.equal(best.codec, codec);
}
vm.runInContext('tried.add("nvencav1");tried.add("nvench264")', ctx);
assert.equal(ctx.choices(list, auto, [{ caps: { h264: 1 } }])[0].driver, "amf");
console.log(
  n,
  "simulated compatibility combinations and priority checks passed",
);
