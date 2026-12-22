use super::*;
pub(super) fn initial() -> V {
    json!({"text":["general","gaming","off-topic"],"voice":["Lounge"],"roles":{},"assets":{},"icon":"","background":"","changes":{}})
}
fn image(s: &str) -> bool {
    s.is_empty()
        || (s.len() < 87000
            && [
                "data:image/webp;base64,",
                "data:image/gif;base64,",
                "data:image/jpeg;base64,",
                "data:image/png;base64,",
            ]
            .iter()
            .any(|p| s.starts_with(p)))
}
impl Room {
    pub(super) fn role(&self, uid: &str) -> &str {
        if self.members[uid].user["host"] == true {
            return "Owner";
        }
        self.meta["roles"][uid].as_str().unwrap_or("Member")
    }
    pub(super) fn social(&mut self, uid: &str, m: &V) {
        let owner = self.role(uid) == "Owner";
        let admin = owner || self.role(uid) == "Moderator";
        let can_write = self.role(uid) != "Reader";
        let kind = field(m, "type");
        if kind == "profile" {
            let u = &mut self.members.get_mut(uid).unwrap().user;
            for key in ["avatar", "banner"] {
                let val = field(m, key);
                if image(val) && val.len() < 43500 {
                    u[key] = json!(val)
                }
            }
            u["status"] = json!(field(m, "status").chars().take(80).collect::<String>());
            self.show(uid, self.hidden(uid));
            return;
        }
        let mut next = self.meta.clone();
        let mut log = None;
        let key = field(m, "key");
        let val = field(m, "value");
        match kind {
            "role" => {
                if !owner
                    || !matches!(val, "Moderator" | "Member" | "Reader")
                    || !(self.is_member(key) || self.meta["roles"].get(key).is_some())
                    || key == uid
                    || self.rank_of(key) == 3
                {
                    self.refuse(uid, "You cannot change that role");
                    return;
                }
                next["roles"][key] = json!(val);
                log = Some(self.audited(uid, "role", key, "", val));
            }
            "channel" if admin && matches!(key, "voice" | "text") && admin::valid_name(val) => {
                let list = next[key].as_array_mut().unwrap();
                // The name may belong to a channel this member cannot see.
                let problem = if list.contains(&json!(val)) {
                    "That channel name is not available"
                } else if list.len() >= 64 {
                    "This server has the maximum number of channels"
                } else {
                    ""
                };
                if !problem.is_empty() {
                    self.refuse(uid, problem);
                    return;
                }
                list.push(json!(val));
                log = Some(self.audited(uid, "channel.create", &format!("{key}/{val}"), val, ""));
            }
            "music"
                if admin
                    && m["value"].is_boolean()
                    && next["voice"]
                        .as_array()
                        .is_some_and(|l| l.contains(&json!(key))) =>
            {
                if !next["music"].is_object() {
                    next["music"] = json!({});
                }
                let map = next["music"].as_object_mut().unwrap();
                if m["value"] == true {
                    map.insert(key.into(), json!(true));
                } else {
                    map.remove(key);
                }
                let state = if m["value"] == true { "On" } else { "Off" };
                log = Some(self.audited(uid, "music", &format!("voice/{key}"), key, state));
            }
            "theme" if owner && matches!(key, "icon" | "background") && image(val) => {
                next[key] = json!(val);
                log = Some(self.audited(uid, "theme", key, key, ""));
            }
            "asset"
                if can_write
                    && matches!(field(m, "kind"), "emoji" | "sticker" | "gif")
                    && !key.is_empty()
                    && key.len() <= 28
                    && key
                        .chars()
                        .all(|c| c.is_ascii_alphanumeric() || "-_".contains(c))
                    && image(val)
                    && !val.is_empty()
                    && next["assets"].get(key).is_none() =>
            {
                next["assets"][key] = json!({"kind":m["kind"],"src":val});
            }
            "delete" | "pin" | "edit" | "react" => {
                let requested = format!("{}/{}", field(m, "from"), field(m, "id"));
                let Some(post) = self
                    .posts
                    .iter()
                    .find(|p| p["id"] == m["id"] && p["from"] == m["from"])
                    .or_else(|| self.meta["changes"][&requested].get("snapshot"))
                else {
                    return;
                };
                let rank = self.rank_of(uid);
                let channel = field(post, "channel");
                if !admin::can_view(&self.meta, rank, channel) {
                    return;
                }
                let id = admin::post_key(post);
                let change = &mut next["changes"][&id];
                match kind {
                    "delete" if owner => {
                        *change = json!({"deleted":true});
                        let (from, name) = (field(post, "from"), field(post, "name"));
                        log = Some(self.audited(uid, "message.delete", from, name, channel));
                    }
                    "pin" if admin => {
                        let pin = change["pinned"] != true;
                        change["pinned"] = json!(pin);
                        if pin {
                            change["snapshot"] = post.clone()
                        } else if let Some(obj) = change.as_object_mut() {
                            obj.remove("snapshot");
                        }
                    }
                    "edit"
                        if can_write
                            && admin::can_send(&self.meta, rank, channel)
                            && post["from"] == uid
                            && !polls::fixed(post)
                            && !val.is_empty()
                            && val.chars().count() <= 4000 =>
                    {
                        change["edited"] = json!(val)
                    }
                    "react" if can_write && ["👍", "❤️", "😂", "🔥", "🎉", "👀"].contains(&val) =>
                    {
                        let flag = change["reactions"][val][uid] != true;
                        change["reactions"][val][uid] = json!(flag);
                    }
                    _ => return,
                }
            }
            _ => return,
        }
        let audited = log.is_some();
        let mut next = admin::Next::new(Some(next), log);
        // Full artwork storage must not block chat changes, and moderation must always work.
        next.limit = match kind {
            "asset" | "theme" => Some(6_000_000),
            "delete" | "role" => None,
            _ => Some(12_000_000),
        };
        if let Err(e) = self.apply(next) {
            self.refuse(uid, &e.to_string());
            return;
        }
        // Only drop the live copy once the durable deletion marker is committed.
        if kind == "delete" {
            self.posts
                .retain(|p| p["from"] != m["from"] || p["id"] != m["id"]);
            self.extra_deleted(&format!("{}/{}", field(m, "from"), field(m, "id")));
        }
        if audited {
            self.send_admin(uid);
        }
    }
}
