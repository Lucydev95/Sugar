"use strict";
const fileJobs = new Set();
const transfers = el("div");
transfers.id = "transfers";
$("feed").after(transfers);
function resetFiles() {
  for (const stop of [...fileJobs]) stop();
}
function card(c, title, size) {
  const row = el("section"),
    label = el("span", title),
    status = el("small");
  transfers.prepend(row);
  row.append(label, status);
  let url;
  const stop = () => {
    c.close();
    if (url) URL.revokeObjectURL(url);
    row.remove();
    fileJobs.delete(stop);
  };
  fileJobs.add(stop);
  function progress(n) {
    status.textContent =
      Math.floor((100 * n) / (size || 1)) +
      "% · " +
      size.toLocaleString(tr.locale) +
      " B";
  }
  progress(0);
  button(row, "", stop, "x").title = tr("Cancel or dismiss");
  function preview(blob) {
    const video = /^video\/(mp4|webm|ogg)$/.test(blob.type);
    if (!video && !/^image\/(webp|jpeg|png|gif)$/.test(blob.type)) return;
    const view = el(video ? "video" : "img");
    view.controls = true;
    view.src = url = URL.createObjectURL(blob);
    row.append(view);
  }
  return { row, status, progress, preview };
}
function offer(p, file) {
  const c = p.pc.createDataChannel("sugar-file"),
    ui = card(c, tr("To {0} · {1}", p.user.name, file.name), file.size);
  let pos = 0,
    done = false,
    busy = false;
  ui.preview(file);
  c.onopen = () =>
    c.send(
      JSON.stringify({ name: file.name, size: file.size, type: file.type }),
    );
  c.onclose = () => {
    if (!done) ui.status.textContent = tr("Declined or interrupted");
  };
  c.onmessage = async ({ data }) => {
    if (busy || done) return;
    if (data === "saved" && pos === file.size) {
      done = true;
      ui.status.textContent = tr("Saved by recipient");
      c.close();
      return;
    }
    if (data !== "next") return;
    busy = true;
    try {
      if (pos === file.size) c.send("end");
      else {
        const buf = await file.slice(pos, pos + 32768).arrayBuffer();
        if (!buf.byteLength) throw Error();
        c.send(buf);
        pos += buf.byteLength;
        ui.progress(pos);
      }
    } catch {
      c.close();
    } finally {
      busy = false;
    }
  };
}
function incomingFile(p, c) {
  c.binaryType = "arraybuffer";
  let ui,
    accept,
    meta,
    token,
    bytes = 0,
    busy = false,
    done = false;
  const parts = [];
  c.onclose = () => {
    if (!done && token)
      api.transfer({ op: "cancel", id: token }).catch(() => {});
    if (!done && ui) ui.status.textContent = tr("Transfer interrupted");
    accept?.remove();
  };
  c.onmessage = async ({ data }) => {
    if (busy || done) {
      c.close();
      return;
    }
    busy = true;
    try {
      if (!meta) {
        if (
          typeof data !== "string" ||
          data.length > 2048 ||
          roleOf(p.user.id) === "Reader"
        )
          throw Error();
        meta = JSON.parse(data);
        if (
          !Number.isSafeInteger(meta.size) ||
          meta.size < 0 ||
          typeof meta.name !== "string" ||
          typeof meta.type !== "string"
        )
          throw Error();
        ui = card(c, p.user.name + " · " + meta.name, meta.size);
        accept = button(ui.row, tr("Save file"), async () => {
          accept.disabled = true;
          try {
            token = await api.transfer({
              op: "save",
              name: meta.name,
              size: meta.size,
            });
            if (!token) {
              c.close();
              return;
            }
            if (c.readyState !== "open") {
              await api.transfer({ op: "cancel", id: token });
              return;
            }
            accept.remove();
            c.send("next");
          } catch {
            c.close();
          }
        });
        return;
      }
      if (!token) throw Error();
      if (data === "end" && bytes === meta.size) {
        if (!(await api.transfer({ op: "finish", id: token }))) throw Error();
        done = true;
        ui.status.textContent = tr("Saved");
        if (parts.length) ui.preview(new Blob(parts, { type: meta.type }));
        parts.length = 0;
        c.send("saved");
        return;
      }
      if (
        !(data instanceof ArrayBuffer) ||
        !data.byteLength ||
        data.byteLength > 32768 ||
        bytes + data.byteLength > meta.size
      )
        throw Error();
      if (!(await api.transfer({ op: "write", id: token, chunk: data })))
        throw Error();
      bytes += data.byteLength;
      if (meta.size <= 64 * 1024 * 1024 && /^(image|video)\//.test(meta.type))
        parts.push(data);
      ui.progress(bytes);
      c.send("next");
    } catch {
      c.close();
    } finally {
      busy = false;
    }
  };
}
function shareFiles(files) {
  if (!files.length || !me) return;
  if (roleOf(me) === "Reader") return notice(tr("Read-only role"));
  const root = modal(tr("Send files"));
  root.append(
    el("p", files.map((f) => f.name).join(", ")),
    el(
      "small",
      tr(
        "Only the chosen peer receives this transfer. Keep both apps connected until saved.",
      ),
    ),
  );
  const ready = [...peers.values()].filter((p) => p.dc?.readyState === "open");
  if (!ready.length) root.append(el("p", tr("No connected recipients yet.")));
  for (const p of ready)
    button(
      root,
      tr("Send to {0}", p.user.name),
      () => {
        if (p.dc?.readyState === "open")
          for (const file of files) offer(p, file);
        $("modal").close();
      },
      "send",
    );
}
$("attach").onclick = () => {
  const input = el("input");
  input.type = "file";
  input.multiple = true;
  input.onchange = () => shareFiles([...input.files]);
  input.click();
};
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => {
  e.preventDefault();
  if (!$("modal").open) shareFiles([...e.dataTransfer.files]);
});
