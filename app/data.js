"use strict";
// Settings: what stays on this computer, and how to delete it.
function dataFields(root) {
  root.append(el("h4", tr("Your data")));
  const text = el("p"),
    where = el("small"),
    row = group(root, "row");
  text.id = "dataText";
  where.id = "dataFolder";
  row.before(text);
  row.after(where);
  button(
    row,
    tr("Open folder"),
    () =>
      api.openData().catch(() => notice(tr("The folder could not be opened."))),
    "external-link",
  );
  const failed = () => notice(tr("That did not work. Nothing was deleted."));
  button(
    row,
    tr("Delete everything…"),
    () => api.eraseData().catch(failed),
    "trash-2",
  ).id = "eraseData";
  api
    .dataInfo()
    .then((info) => {
      where.textContent = info.folder;
      text.textContent = info.store
        ? tr(
            "Your chats, servers and settings stay on this computer when you uninstall SugarChat, and come back when you install it again. Windows does not let Store apps ask about this. To leave nothing behind, choose Delete everything first, then uninstall.",
          )
        : api.windows
          ? tr(
              "Your chats, servers and settings are in a folder on this computer. When you uninstall Sugar, it asks if you want to keep them. Kept chats come back when you install Sugar again.",
            )
          : tr(
              "Your chats, servers and settings are in a folder in your home. They stay there when you uninstall Sugar, and come back when you install it again.",
            );
      if (info.removable)
        button(
          row,
          tr("Uninstall Sugar…"),
          () => api.uninstall().catch(failed),
          "log-out",
        ).id = "uninstall";
    })
    .catch(() => {});
}
