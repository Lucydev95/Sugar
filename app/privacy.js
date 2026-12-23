"use strict";
let creation = {};
$("url").addEventListener("input", () => {
  $("joinPassword").value = "";
});
function passwordBox(root, id, title, minimum = 0) {
  const label = el("label", title),
    field = el("input");
  field.type = "password";
  field.autocomplete = "off";
  field.maxLength = 120;
  field.id = id;
  field.minLength = minimum;
  label.append(field);
  root.append(label);
  return field;
}
function unlockRoom(room) {
  const root = modal(tr("Unlock {0}", room.title)),
    pw = passwordBox(root, "unlock", tr("History passphrase"), 10);
  const go = button(
    root,
    tr("Unlock & host"),
    () => {
      if (!pw.value) return pw.focus();
      $("modal").close();
      start({ id: room.id, passphrase: pw.value });
      pw.value = "";
    },
    "server",
  );
  pw.onkeydown = (e) => {
    if (e.key === "Enter") go.click();
  };
  pw.focus();
}
function backupDialog(room) {
  const root = modal(
    room ? tr("Back up {0}", room.title) : tr("Restore server"),
  );
  root.append(
    el(
      "p",
      room
        ? tr(
            "Includes the room keys, public history and roles. Anyone with the backup and its password can host this server. Keep both private.",
          )
        : tr(
            "Choose a trusted Sugar backup. A restore keeps the room identity and requires fresh invites. Stop the old host first. An existing room is never overwritten.",
          ),
    ),
  );
  const pw = passwordBox(
    root,
    "archiveKey",
    tr("Backup password · 10+ characters"),
    10,
  );
  const confirm = room
    ? passwordBox(root, "confirmKey", tr("Confirm backup password"))
    : null;
  const status = el("small");
  const action = button(
    root,
    room ? tr("Save encrypted backup") : tr("Choose backup"),
    async () => {
      if (pw.value.length < 10 || (confirm && confirm.value !== pw.value)) {
        status.textContent = tr("Check password length and confirmation.");
        return;
      }
      try {
        action.disabled = true;
        status.textContent = tr("Working…");
        const done = await api.archive({ id: room?.id, pass: pw.value });
        if (done) {
          await saved();
          $("modal").close();
          notice(
            room
              ? tr("Encrypted backup saved")
              : tr("Server restored. Choose it under Host again."),
          );
        } else status.textContent = tr("Cancelled.");
      } catch (e) {
        status.textContent = tr.said(e.message.split("Error: ").pop());
      } finally {
        action.disabled = false;
      }
    },
  );
  root.append(status);
}
$("security").onclick = async () => {
  const root = modal(tr("Privacy & backups"));
  root.append(
    el("h4", tr("New server")),
    el(
      "p",
      tr(
        "Both fields are optional. Send the guest password separately. Keep the history passphrase to yourself. It cannot be recovered.",
      ),
    ),
  );
  const guest = passwordBox(
    root,
    "guestPassword",
    tr("Guest password · 8+ characters"),
  );
  const history = passwordBox(
    root,
    "historyKey",
    tr("Encrypt room history · 10+ characters"),
  );
  const confirm = passwordBox(
    root,
    "confirmHistory",
    tr("Confirm history passphrase"),
  );
  guest.value = creation.password || "";
  history.value = confirm.value = creation.passphrase || "";
  const error = el("small");
  root.append(error);
  button(
    root,
    tr("Apply to new server"),
    () => {
      if (
        (guest.value && guest.value.length < 8) ||
        (history.value && history.value.length < 10) ||
        history.value !== confirm.value ||
        (history.value && history.value === guest.value)
      ) {
        error.textContent = tr(
          "Use different passwords, check lengths and confirm the history passphrase.",
        );
        return;
      }
      creation = { password: guest.value, passphrase: history.value };
      $("secureHint").textContent = [
        guest.value && tr("Password"),
        history.value && tr("Encrypted history"),
      ]
        .filter(Boolean)
        .join(" · ");
      $("modal").close();
    },
    "check",
  );
  root.append(el("h4", tr("Backups & host migration")));
  button(root, tr("Restore a backup"), () => backupDialog());
  const { servers: rooms } = await api.list();
  if (!guest.isConnected) return;
  for (const room of rooms)
    button(root, tr("Back up {0}", room.title), () => backupDialog(room));
};
$("modal").addEventListener("close", () => {
  if (!$("modal").open)
    for (const e of $("content").querySelectorAll('input[type="password"]'))
      e.value = "";
});
