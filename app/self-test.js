"use strict";
// "--self-test" starts the whole app once with a hidden window and an empty,
// throwaway profile, then exits with 0 if it works. Updates use it to check a
// new version before the old one is gone.
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const LIMIT = 60000;
const passed = (version) => "Sugar self-test passed " + version;

function start(app) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-self-test-"));
  app.setPath("userData", root);
  // main.js leaves an explicitly chosen profile alone. The single instance
  // lock belongs to the profile, so a running Sugar is not involved either.
  app.commandLine.appendSwitch("user-data-dir", root);
  app.disableHardwareAcceleration();
  app.dock?.hide();
  global.fetch = async () => {
    throw Error("Offline during the self-test");
  };
  let done = false;
  function finish(problem) {
    if (done) return;
    done = true;
    if (problem) console.error("Sugar self-test failed: " + problem);
    else console.log(passed(app.getVersion()));
    try {
      fs.rmSync(root, { recursive: true, force: true });
    } catch {}
    app.exit(problem ? 1 : 0);
  }
  const crashed = (e) => finish(e?.stack || String(e));
  process.on("uncaughtException", crashed);
  process.on("unhandledRejection", crashed);
  setTimeout(() => finish("no result in time"), LIMIT);
  app.on("web-contents-created", (_, page) => {
    page.on("console-message", ({ level, message, sourceId }) => {
      if (level === "error" && message.startsWith("Uncaught "))
        finish(message + " " + sourceId);
    });
    page.on("preload-error", (_, file, e) => crashed(e));
    page.on("render-process-gone", (_, { reason }) => finish(reason));
    page.on("did-fail-load", (_, code, text) => finish(text || code));
    page.on("did-finish-load", async () => {
      if (!page.getURL().endsWith("/index.html")) return;
      try {
        await inspect(page, app.getVersion());
        await core(root);
        finish();
      } catch (e) {
        crashed(e);
      }
    });
  });
}
async function inspect(page, version) {
  // Errors from work that starts after loading arrive a moment later.
  await new Promise((r) => setTimeout(r, 1500));
  const found = await page.executeJavaScript(
    `(async () => ({
      version: await bridge.version(),
      rooms: (await bridge.list()).servers.length,
      form: !!document.querySelector("#setup #start"),
      end: document.readyState,
      parts: [...document.querySelectorAll("script[src], link[href]")].map(
        (x) => x.getAttribute("src") || x.getAttribute("href"),
      ),
    }))()`,
  );
  if (
    found.version !== version ||
    found.rooms !== 0 ||
    !found.form ||
    found.end !== "complete"
  )
    throw Error("Unexpected page " + JSON.stringify(found));
  // The page says nothing about a script file that is not there.
  for (const part of found.parts) fs.accessSync(path.join(__dirname, part));
}
// The room server rejects an empty request. Only a working program gets as far
// as saying so. Hosting for real could bring up a firewall question.
function core(cwd) {
  const file = path.join(
    __dirname,
    process.platform === "win32" ? "rally-core.exe" : "rally-core",
  );
  return new Promise((resolve, reject) => {
    const child = require("node:child_process").spawn(file, [], {
      cwd,
      windowsHide: true,
      timeout: 15000,
    });
    let text = "";
    child.stderr.on("data", (d) => (text += d));
    child.stdin.on("error", () => {});
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 1 && text.startsWith("Error: ")) resolve();
      else reject(Error("Room server failed: " + code + " " + text));
    });
    child.stdin.end("{}\n");
  });
}

// Run by the old version. Resolves to true only if the program at this path
// passed as the expected version.
function check(executable, version, args = [], limit = LIMIT + 20000) {
  const { spawn } = require("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-check-"));
  const env = { ...process.env, TMPDIR: dir };
  delete env.ELECTRON_RUN_AS_NODE;
  return new Promise((resolve) => {
    let text = "",
      timer;
    const end = (ok) => {
      clearTimeout(timer);
      fs.rm(dir, { recursive: true, force: true, maxRetries: 3 }, () =>
        resolve(ok),
      );
    };
    const child = spawn(executable, [...args, "--self-test"], {
      cwd: "/",
      env,
      detached: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
    child.once("error", () => end(false));
    child.stdout.on("data", (d) => (text = (text + d).slice(-20000)));
    child.once("exit", (code) => {
      // Output can still be on its way. Leftover helpers may hold the pipe.
      setTimeout(() => {
        child.stdout.destroy();
        end(code === 0 && text.split(/\r?\n/).includes(passed(version)));
      }, 200);
    });
    timer = setTimeout(() => {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }, limit);
  });
}
module.exports = { start, check };
