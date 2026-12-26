// Stands in for the Spotify window: same kind of window, same way of naming the song.
const { app, BrowserWindow } = require("electron");
app.setPath("userData", require("node:path").join(require("node:os").tmpdir(), "player-profile"));
app.whenReady().then(() => new BrowserWindow({ width: 400, height: 300, title: "Beyoncé - Déjà Vu – Live" }));
