"use strict";
// The rules for what people share, and reports about it.
const reportAddress = "sugarchat04@gmail.com";
const sharingRules = [
  tr("Be kind. No harassment, threats, hate or bullying."),
  tr(
    "Never share sexual content that involves minors. It is illegal and must be reported to the police.",
  ),
  tr(
    "Do not share private information or intimate pictures of someone without their consent.",
  ),
  tr("No violent extremism, no encouraging self-harm, nothing illegal."),
  tr("No malware, scams or spam."),
  tr("Only share what you have the right to share."),
];
const childReason = tr("Content that harms children");
const reportReasons = [
  tr("Harassment or bullying"),
  tr("Hate or threats"),
  tr("Sexual content"),
  childReason,
  tr("Violence or self-harm"),
  tr("Spam, scam or malware"),
  tr("Private information"),
  tr("Something else"),
];
function showRules() {
  const root = modal(tr("Rules and safety")),
    list = el("ul");
  root.append(
    el(
      "p",
      tr(
        "Messages, files, voice and streams in Sugar come from the people in each server, not from the makers of Sugar. These rules apply everywhere:",
      ),
    ),
  );
  for (const rule of sharingRules) list.append(el("li", rule));
  root.append(
    list,
    el(
      "p",
      tr(
        "The owner and moderators of a server can remove people, and the owner can delete messages. You can also mute someone from their profile, or leave the server.",
      ),
    ),
    el(
      "p",
      tr(
        "If you come across content that harms children, tell the police or a hotline in your country. Never save, screenshot or forward it, not even as proof.",
      ),
    ),
  );
  const row = group(root, "row");
  button(row, tr("Report"), () => reportForm(modal(tr("Report"))), "flag");
  button(row, tr("Hotlines"), () => api.openPage("hotlines"), "external-link");
  button(row, tr("Online"), () => api.openPage("rules"), "external-link");
  button(row, tr("Privacy"), () => api.openPage("privacy"), "external-link");
}
// What is needed to understand a report, for the person to check and send.
function reportText({ reason, details, name, member, message }) {
  const lines = [tr("Reason: {0}", reason)];
  if (name)
    lines.push(
      tr("About: {0}{1}", name, member ? ` (${member.slice(0, 8)})` : ""),
    );
  if (message) lines.push(tr("Message: {0}", message.slice(0, 700)));
  lines.push("", details.trim() || tr("(Please describe what happened)"));
  if (reason === childReason)
    lines.push(
      "",
      tr(
        "Do not add, forward or ask for the pictures, videos or links, not even as proof. The police or a hotline needs to know about this: inhope.org",
      ),
    );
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
    text: tr("Report\n{0}", text),
    time: Date.now(),
  });
  saveBook();
  return true;
}
function reportForm(root, about = {}) {
  const owner = reportOwner(about.member);
  const local = el(
    "p",
    tr(
      "Sugar runs on people's own computers. The maker of Sugar cannot see, change or delete anything in a server, or find out who someone is. If you think something is illegal, report it to the police.",
    ),
  );
  local.id = "reportLocal";
  root.append(local);
  if (about.name) root.append(el("p", tr("About: {0}", about.name)));
  const reason = el("select"),
    details = el("textarea"),
    model = { reportMessage: true },
    child = () => reason.value === childReason;
  reason.id = "reportReason";
  for (const text of reportReasons) reason.add(new Option(text, text));
  details.id = "reportDetails";
  details.rows = 4;
  details.maxLength = 700;
  details.placeholder = tr("What happened?");
  const fields = group(root, "inviteOptions reportFields");
  for (const [title, field] of [
    [tr("Reason"), reason],
    [tr("Details"), details],
  ]) {
    const line = el("label", title);
    line.append(field);
    fields.append(line);
  }
  const include = group(root, "reportInclude");
  if (about.message)
    toggle(include, "reportMessage", tr("Include the message"), model);
  // The police and hotlines can act on this. Nobody else may even hold a copy.
  const urgent = group(root, "reportUrgent");
  urgent.id = "reportUrgent";
  urgent.append(
    el("strong", tr("Tell the police or a hotline first")),
    el(
      "p",
      tr(
        "If a child is in danger now, call your emergency number (112 in the EU, 911 in the US). A hotline takes reports about pictures and videos, in many countries without your name.",
      ),
    ),
    el(
      "p",
      tr(
        "Never save, screenshot, attach or forward the content, not even as proof. That can be a crime too. Only describe in words where and when you saw it, and who shared it.",
      ),
    ),
  );
  button(
    group(urgent, "row"),
    tr("Find a hotline"),
    () => api.openPage("hotlines"),
    "external-link",
  ).className = "primary";
  const text = () =>
    reportText({
      ...about,
      message: model.reportMessage && !child() ? about.message : "",
      reason: reason.value,
      details: details.value,
    });
  const email = () =>
    tr(
      "Text only: please do not attach files or screenshots. Sugar runs on people's own computers, so its maker cannot see or delete anything there. Report anything illegal to the police.\n\n{0}",
      text(),
    );
  function copy() {
    api.copy(tr("To: {0}\n\n{1}", reportAddress, email()));
    notice(tr("Report copied. Send it to {0}", reportAddress));
  }
  const row = group(root, "row");
  if (owner) {
    const b = button(
      row,
      tr("Tell owner"),
      async () => {
        b.disabled = true;
        const sent = await tellOwner(owner, text());
        b.disabled = false;
        notice(
          sent
            ? tr("Report sent to {0}.", owner.name)
            : tr("Not sent. The owner may be offline. Try again later."),
        );
        if (sent) b.textContent = tr("Sent");
      },
      "send",
    );
    b.id = "reportOwner";
  }
  button(
    row,
    tr("Email Sugar"),
    () => api.mailReport({ to: reportAddress, text: email() }).catch(copy),
    "external-link",
  );
  button(row, tr("Copy"), copy, "copy");
  group(root, "reportNotes").append(
    el(
      "small",
      owner
        ? tr(
            "{0} owns this server and can delete messages and remove people. The report goes as a private message that includes your name.",
            owner.name,
          )
        : tr(
            "To act yourself, mute the person in their profile or leave the server. An owner can delete messages and ban people.",
          ),
    ),
    el(
      "small",
      tr(
        "An email to Sugar is text only, so please do not attach anything. We can only answer with what you can do yourself. Your mail app opens first, so nothing is sent without you.",
      ),
    ),
    el("small", tr("If someone is in danger, call your emergency number.")),
  );
  reason.onchange = () => {
    urgent.hidden = !child();
    include.hidden = child();
    if (owner) $("reportOwner").className = child() ? "" : "primary";
    details.placeholder = child()
      ? tr("Where and when did you see it? Only words, no links.")
      : tr("What happened?");
  };
  reason.onchange();
}
