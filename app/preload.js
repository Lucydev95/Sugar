const { ipcRenderer: ipc, contextBridge } = require("electron");
contextBridge.exposeInMainWorld("bridge", {
  onPacket: (fn) => ipc.on("packet", (_, m) => fn(m)),
  onMute: (fn) => ipc.on("mute", () => fn()),
  windows: process.platform === "win32",
  ...Object.fromEntries(
    [
      "metrics",
      "updates",
      "download",
      "encodeStart",
      "encodeFrame",
      "encodeStop",
      "encoders",
      "hotkey",
      "list",
      "start",
      "stop",
      "sources",
      "select",
      "copy",
    ].map((k) => [k, (v) => ipc.invoke(k, v)]),
  ),
  send: (m) => ipc.send("send", m),
  listen: (fn) => ipc.on("event", (_, m) => fn(m)),
});
