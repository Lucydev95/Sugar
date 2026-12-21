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
        let u = &self.members[uid].user;
        if u["host"] == true {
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
            self.roster();
            return;
        }
        let mut next = self.meta.clone();
        let key = field(m, "key");
        let val = field(m, "value");
        match kind {
            "role"
                if owner
                    && matches!(val, "Moderator" | "Member" | "Reader")
                    && self.members.contains_key(key)
                    && key != uid =>
            {
                next["roles"][key] = json!(val);
            }
            "channel"
                if admin
                    && matches!(key, "voice" | "text")
                    && !val.is_empty()
                    && val.len() <= 26
                    && val.chars().all(|c| c.is_alphanumeric() || "-_".contains(c)) =>
            {
                let list = next[key].as_array_mut().unwrap();
                if list.contains(&json!(val)) || list.len() >= 64 {
                    return;
                }
                list.push(json!(val));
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
            }
            "theme" if owner && matches!(key, "icon" | "background") && image(val) => {
                next[key] = json!(val)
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
                let id = format!("{}/{}", field(post, "from"), field(post, "id"));
                let change = &mut next["changes"][&id];
                match kind {
                    "delete" if owner => *change = json!({"deleted":true}),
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
                            && post["from"] == uid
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
        let Ok(bytes) = serde_json::to_vec(&next) else {
            return;
        };
        let tmp = format!("{}.tmp", self.path);
        if bytes.len() > 6_000_000
            || self
                .vault
                .seal("social", &bytes)
                .and_then(|sealed| {
                    fs::write(&tmp, sealed)?;
                    fs::rename(tmp, &self.path)?;
                    Ok(())
                })
                .is_err()
        {
            let _ = self.members[uid].tx.try_send(Arc::new(
                json!({"type":"error","message":"Room storage full or unavailable"}).to_string(),
            ));
            return;
        }
        // Only drop the live copy once the durable deletion marker is committed.
        if kind == "delete" {
            self.posts
                .retain(|p| p["from"] != m["from"] || p["id"] != m["id"]);
        }
        self.meta = next;
        self.publish(json!({"type":"social","meta":self.meta}));
    }
}
