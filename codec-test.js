const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const vp8 = { mimeType: "video/VP8" },
  h264 = { mimeType: "video/H264", sdpFmtpLine: "packetization-mode=1" },
  vp9 = { mimeType: "video/VP9" };
const context = {
  tr: require("./app/lang"),
  activeProfile: { priority: "detail", fps: 60, mbps: 30 },
  navigator: {},
  setTimeout,
  RTCRtpReceiver: { getCapabilities: () => ({ codecs: [vp8, h264, vp9] }) },
};
vm.runInNewContext(fs.readFileSync("app/stream.js", "utf8"), context);
function winner(local, remote) {
  let sorted;
  const t = {
    receiver: { track: { kind: "video" } },
    setCodecPreferences: (arr) => (sorted = arr),
  };
  context.preferVideo({ getTransceivers: () => [t] }, local, remote);
  return sorted[0];
}
assert.equal(winner({}, {}), h264);
const hw = (codec, encode, decode) => ({
  [context.key(codec)]: { encode, decode },
});
assert.equal(winner(hw(vp9, true, false), hw(vp9, false, true)), vp9);
assert.equal(winner(hw(vp8, false, true), hw(vp8, true, false)), vp8);
assert.equal(
  winner(
    { ...hw(h264, true, false), ...hw(vp9, true, true) },
    hw(vp9, true, true),
  ),
  vp9,
);
context
  .configure({
    getParameters: () => ({ encodings: [{}] }),
    setParameters: async (p) => {
      assert.equal(p.degradationPreference, "maintain-resolution");
      const e = p.encodings[0];
      assert.equal(e.maxBitrate, 30000000);
      assert.equal(e.maxFramerate, 60);
      assert.equal(e.scaleResolutionDownBy, 1);
    },
  })
  .then(() => console.log("Codec selection and encoding settings passed"));
