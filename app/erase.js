"use strict";
// Windows only: started by data-main.js as a plain Node program. Waits until
// Sugar has closed, then deletes the data folder.
const fs = require("node:fs");
const [pid, folder] = [Number(process.argv[2]), process.argv[3]];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const open = () => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};
(async () => {
  if (!(pid > 0) || !folder) process.exit(2);
  for (let n = 0; open(); n++) {
    if (n === 300) process.exit(1);
    await wait(200);
  }
  // The room server and Chromium's helpers close a moment later.
  for (let n = 0; n < 40; n++) {
    try {
      fs.rmSync(folder, { recursive: true, force: true });
      return;
    } catch {
      await wait(500);
    }
  }
  process.exitCode = 1;
})();
