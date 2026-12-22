"use strict";
// The entry point. It stays this small so that an update that breaks main.js
// can still be tested, noticed and undone.
const { app } = require("electron");
// The Microsoft Store undoes its own updates, but needs a profile of its own.
const store = process.windowsStore === true;
let start = () => require("./main");
if (app.commandLine.hasSwitch("self-test"))
  try {
    require("./self-test").start(app);
  } catch (e) {
    // Never fall through to the person's real profile.
    console.error(e);
    process.exit(1);
  }
else if (store) require("./store").prepare(app);
else
  try {
    start = require("./update-guard").guard(app, start);
  } catch (e) {
    console.warn("Update check skipped", e.message);
  }
start();
