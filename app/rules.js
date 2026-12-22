"use strict";
// The rules for what people share, and reports about it.
const reportAddress = "SUGAR_CONTACT_EMAIL";
const sharingRules = [
  "Be kind. No harassment, threats, hate or bullying.",
  "Never share sexual content that involves minors. It is illegal and must be reported to the police.",
  "Do not share private information or intimate pictures of someone without their consent.",
  "No violent extremism, no encouraging self-harm, nothing illegal.",
  "No malware, scams or spam.",
  "Only share what you have the right to share.",
];
const reportReasons = [
  "Harassment or bullying",
  "Hate or threats",
  "Sexual content",
  "Content that harms children",
  "Violence or self-harm",
  "Spam, scam or malware",
  "Private information",
  "Something else",
];
function showRules() {
  const root = modal("Rules and safety"),
    list = el("ul");
  root.append(
    el(
      "p",
      "Messages, files, voice and streams in Sugar come from the people in each server, not from the makers of Sugar. These rules apply everywhere:",
    ),
  );
  for (const rule of sharingRules) list.append(el("li", rule));
  root.append(
    list,
    el(
      "p",
      "The owner and moderators of a server can remove people, and the owner can delete messages. You can also mute someone from their profile, or leave the server.",
    ),
  );
  const row = group(root, "row");
  button(row, "Report", () => reportForm(modal("Report")), "flag");
  button(row, "Read online", () => api.openPage("rules"), "external-link");
  button(row, "Privacy", () => api.openPage("privacy"), "external-link");
}
// What is needed to understand a report, for the person to check and send.
function reportText({ reason, details, name, member, message }) {
  const lines = ["Reason: " + reason];
  if (name)
    lines.push("About: " + name + (member ? ` (${member.slice(0, 8)})` : ""));
  if (message) lines.push("Message: " + message.slice(0, 700));
  lines.push("", details.trim() || "(Please describe what happened)");
  return lines.join("\n");
}
// The owner can act on a report, unless it is about the owner.
function reportOwner(member) {
  const owner = users.find((u) => roleOf(u.id) === "Owner");
  return owner && owner.id !== me && owner.id !== member ? owner : null;
}
// Goes as a private message, so owners with an older Sugar get it too.
async function tellOwner(owner, text) {
  const sent = await privateChat
    .send(peers.get(owner.id), "Report\n" + text)
    .catch(() => false);
  if (!sent) return false;
  contact(owner.id).messages.push({
    mine: true,
    text: "Report\n" + text,
    time: Date.now(),
  });
  saveBook();
  return true;
}
function reportForm(root, about = {}) {
  const owner = reportOwner(about.member);
  if (about.name) root.append(el("p", "About: " + about.name));
  const reason = el("select"),
    details = el("textarea"),
    model = { reportMessage: true };
  reason.id = "reportReason";
  for (const text of reportReasons) reason.add(new Option(text, text));
  details.id = "reportDetails";
  details.rows = 4;
  details.maxLength = 700;
  details.placeholder = "What happened?";
  const fields = group(root, "inviteOptions reportFields");
  for (const [title, field] of [
    ["Reason", reason],
    ["Details", details],
  ]) {
    const line = el("label", title);
    line.append(field);
    fields.append(line);
  }
  if (about.message)
    toggle(root, "reportMessage", "Include the message", model);
  const text = () =>
    reportText({
      ...about,
      message: model.reportMessage ? about.message : "",
      reason: reason.value,
      details: details.value,
    });
  function copy() {
    api.copy("To: " + reportAddress + "\n\n" + text());
    notice("Report copied. Send it to " + reportAddress);
  }
  const row = group(root, "row");
  if (owner) {
    const b = button(
      row,
      "Tell owner",
      async () => {
        b.disabled = true;
        const sent = await tellOwner(owner, text());
        b.disabled = false;
        notice(
          sent
            ? "Report sent to " + owner.name + "."
            : "Not sent. The owner may be offline. Try again later.",
        );
        if (sent) b.textContent = "Sent";
      },
      "send",
    );
    b.id = "reportOwner";
    b.className = "primary";
  }
  button(
    row,
    "Email Sugar",
    () => api.mailReport({ to: reportAddress, text: text() }).catch(copy),
    "external-link",
  );
  button(row, "Copy", copy, "copy");
  group(root, "reportNotes").append(
    el(
      "small",
      owner
        ? `${owner.name} owns this server and can delete messages and remove people. The report goes as a private message that includes your name.`
        : "To act yourself, mute the person in their profile or leave the server. An owner can delete messages and ban people.",
    ),
    el(
      "small",
      "The maker of Sugar cannot see, change or delete anything in a server, because it runs on its owner's computer. Email us about dangerous or illegal content, or problems with an owner, and we will help with what you can do. Your mail app opens first, so nothing is sent without you.",
    ),
    el("small", "If someone is in danger, call your local emergency number."),
  );
}
