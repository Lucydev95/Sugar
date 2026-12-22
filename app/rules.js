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
function reportForm(root, about = {}) {
  root.append(
    el(
      "p",
      "This opens an email to the makers of Sugar in your mail app. Nothing is sent until you send it there.",
    ),
  );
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
  button(
    row,
    "Write the email",
    () => api.mailReport({ to: reportAddress, text: text() }).catch(copy),
    "send",
  ).classList.add("primary");
  button(row, "Copy instead", copy, "copy");
  root.append(
    el(
      "small",
      "Servers run on the computers of their owners, so we cannot see or delete what is in them. We can tell you what to do, and act on what we host ourselves. For problems in one server, tell its owner or a moderator too. If someone is in danger, call your local emergency number.",
    ),
  );
}
