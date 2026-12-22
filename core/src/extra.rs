// Storage and upkeep shared by voice messages, polls and events.
use super::*;

pub(super) struct Extra {
    // Polls and events, saved together in one small file.
    pub(super) data: V,
    // Checked content for the chat message that is being posted. Never set by a member.
    pub(super) attach: Option<V>,
    pub(super) notes: voice_notes::Notes,
    // Changes that a member may still make in a row, and when that was counted.
    pace: HashMap<String, (f64, Instant)>,
}
const BURST: f64 = 40.;
const REFILL: f64 = 1.;
// The posts that are loaded, and the pinned ones.
pub(super) fn known<'a>(meta: &'a V, posts: &'a VecDeque<V>) -> impl Iterator<Item = &'a V> {
    let pins = meta["changes"].as_object();
    let pins = pins.into_iter().flatten().map(|(_, c)| &c["snapshot"]);
    posts.iter().chain(pins.filter(|s| s.is_object()))
}
impl Extra {
    pub(super) fn load(
        vault: Arc<privacy::Vault>,
        id: &str,
        meta: &V,
        posts: &VecDeque<V>,
    ) -> Self {
        let path = format!("{id}.extra");
        let read = || -> Result<V> {
            let data: V = serde_json::from_slice(&vault.open("extra", &fs::read(&path)?)?)?;
            ensure!(data["polls"].is_object() && data["events"].is_array());
            Ok(data)
        };
        let mut data = json!({"polls":{},"events":[]});
        if std::path::Path::new(&path).exists() {
            match read() {
                Ok(saved) => data = saved,
                // Polls must not stop the whole server from opening. Keep the file for a look.
                Err(_) => {
                    eprintln!("The polls and events file is damaged. It was set aside.");
                    let _ = fs::rename(&path, format!("{path}.damaged"));
                }
            }
        }
        // Clean up after a crash between a channel change or deletion and this file.
        if let Some(polls) = data["polls"].as_object_mut() {
            polls.retain(|key, _| meta["changes"][key]["deleted"] != true);
            for post in known(meta, posts).filter(|p| p["poll"].is_object()) {
                if let Some(p) = polls.get_mut(&admin::post_key(post)) {
                    p["channel"] = post["channel"].clone();
                }
            }
        }
        for e in data["events"].as_array_mut().into_iter().flatten() {
            let voice = meta["voice"].as_array();
            if !voice.is_some_and(|l| l.contains(&e["voice"])) {
                e["voice"] = V::Null;
            }
        }
        Self {
            data,
            attach: None,
            notes: voice_notes::Notes::load(vault, id, meta, posts),
            pace: HashMap::new(),
        }
    }
    // Every change is saved and sent to everyone, so nobody may repeat them without limit.
    pub(super) fn slow_down(&mut self, uid: &str) -> Result<()> {
        let now = Instant::now();
        let (left, at) = self.pace.entry(uid.into()).or_insert((BURST, now));
        *left = (*left + at.elapsed().as_secs_f64() * REFILL).min(BURST);
        *at = now;
        ensure!(*left >= 1., "That was a lot at once. Try again in a moment");
        *left -= 1.;
        Ok(())
    }
}
pub(super) fn plain(text: &str, max: usize) -> bool {
    !text.is_empty() && text.chars().count() <= max && !text.chars().any(char::is_control)
}
impl Room {
    pub(super) fn features(&self) -> Vec<&str> {
        let mut list = vec![
            "search",
            "presence",
            "emoji",
            "polls",
            "events",
            // Moderators may delete channels. Before this, only the owner could.
            "moderator-delete",
        ];
        if self.extra.notes.ready() {
            list.push("voice-notes");
        }
        list.push("handover");
        list
    }
    pub(super) fn save_extra(&mut self, next: V) -> Result<()> {
        let bytes = serde_json::to_vec(&next)?;
        ensure!(bytes.len() <= 8_000_000, "Room storage full or unavailable");
        let sealed = self.vault.seal("extra", &bytes)?;
        let path = format!("{}.extra", self.id);
        if admin::write(&path, sealed.as_bytes()).is_err() {
            // Half a file would keep a full disk full.
            let _ = fs::remove_file(format!("{path}.tmp"));
            anyhow::bail!("Room storage full or unavailable");
        }
        self.extra.data = next;
        Ok(())
    }
    // Sends a chat message with extra content through the usual checks.
    pub(super) fn post_with(&mut self, uid: &str, mut chat: V, extra: V) -> bool {
        if self.taken(uid, field(&chat, "id")) {
            return false;
        }
        chat["type"] = json!("chat");
        self.extra.attach = Some(extra);
        self.dispatch(uid, chat.clone());
        self.extra.attach = None;
        self.posts
            .back()
            .is_some_and(|p| p["from"] == uid && p["id"] == chat["id"])
    }
    // Whether this member already used the ID for a post.
    pub(super) fn taken(&self, uid: &str, id: &str) -> bool {
        self.meta["changes"].get(format!("{uid}/{id}")).is_some()
            || self.posts.iter().any(|p| p["from"] == uid && p["id"] == id)
    }
    // Posts a member can open.
    pub(super) fn open_posts(&self, rank: u8) -> impl Iterator<Item = &V> {
        known(&self.meta, &self.posts)
            .filter(move |p| admin::can_view(&self.meta, rank, field(p, "channel")))
    }
    pub(super) fn extra_welcome(&self, uid: &str) {
        self.sync_polls(uid);
        self.sync_events(Some(uid));
        self.sync_notes(uid);
    }
    pub(super) fn extra_tick(&mut self) {
        self.poll_tick();
        self.event_tick();
        self.note_tick();
        let full = Duration::from_secs_f64(BURST / REFILL);
        self.extra.pace.retain(|_, (_, at)| at.elapsed() < full);
    }
    pub(super) fn extra_deleted(&mut self, key: &str) {
        self.forget_notes(|n| n.key == key);
        if self.extra.data["polls"].get(key).is_some() {
            let mut next = self.extra.data.clone();
            if let Some(polls) = next["polls"].as_object_mut() {
                polls.remove(key);
            }
            let _ = self.save_extra(next);
        }
    }
    // Follows channel changes, and shows members what a new role or permission opens.
    pub(super) fn extra_synced(&mut self, old: &V, moved: Option<(&str, &str, Option<&str>)>) {
        if let Some((kind, from, to)) = moved {
            let mut next = self.extra.data.clone();
            if kind == "text" {
                if let Some(polls) = next["polls"].as_object_mut() {
                    polls.retain(|_, p| to.is_some() || p["channel"] != from);
                    for p in polls.values_mut().filter(|p| p["channel"] == from) {
                        p["channel"] = json!(to);
                    }
                }
                self.move_notes(from, to);
            } else {
                for e in next["events"].as_array_mut().into_iter().flatten() {
                    if e["voice"] == from {
                        e["voice"] = json!(to);
                    }
                }
            }
            if next != self.extra.data && self.save_extra(next.clone()).is_err() {
                // The channel change itself is already saved.
                self.extra.data = next;
            }
        }
        if moved.is_some()
            || old["perms"] != self.meta["perms"]
            || old["roles"] != self.meta["roles"]
        {
            for uid in self.members.keys() {
                self.extra_welcome(uid);
            }
        }
    }
}
