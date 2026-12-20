require("electron").ipcRenderer.on("speakers", (_, lines) => {
  document.body.replaceChildren();
  for (const name of lines.slice(0, 7)) {
    const row = document.createElement("div");
    row.textContent = name;
    document.body.append(row);
  }
});
