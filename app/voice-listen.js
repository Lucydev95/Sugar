"use strict";
// Incoming voice shaping for one member, after their loud voice cutoff.
function listenChain(ac, input) {
  const output = ac.createGain();
  input.connect(output);
  return {
    output,
    update(peer) {},
    stop() {
      output.disconnect();
    },
  };
}
