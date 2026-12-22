use super::*;
use base64::{engine::general_purpose::STANDARD, Engine};

struct Check {
    id: String,
    by: String,
    ends: Instant,
    done: bool,
    answers: HashMap<String, bool>,
}
impl Check {
    fn running(&self) -> bool {
        !self.done && self.ends > Instant::now()
    }
}
struct Game {
    id: String,
    name: String,
    by: String,
    votes: Vec<String>,
}
struct Clip {
    id: String,
    name: String,
    by: String,
    size: usize,
    // Serialized once, so repeated fetches share it.
    line: Arc<String>,
}
struct Upload {
    id: String,
    name: String,
    parts: u64,
    next: u64,
    data: String,
}
struct Party {
    id: String,
    title: String,
    members: Vec<String>,
    empty: Option<Instant>,
    messages: VecDeque<V>,
    check: Option<Check>,
    open: bool,
    winner: Option<String>,
    tied: bool,
    games: Vec<Game>,
    clips: Vec<Clip>,
    // Clip ID and poster. The video itself stays with the members.
    reel: Vec<(String, String)>,
    uploads: HashMap<String, Upload>,
    played: HashMap<String, Instant>,
}
impl Party {
    fn zone(&self) -> String {
        format!("Party: {}", self.title)
    }
    fn has(&self, uid: &str) -> bool {
        self.members.iter().any(|m| m == uid)
    }
    fn leads(&self, uid: &str) -> bool {
        self.members.first().is_some_and(|m| m == uid)
    }
    fn settle(&mut self) {
        let members = &self.members;
        if let Some(c) = self.check.as_mut().filter(|c| !c.done) {
            c.done = !members.is_empty() && members.iter().all(|m| c.answers.get(m) == Some(&true));
        }
    }
    fn state(&self) -> V {
        let check = self.check.as_ref().map(|c| {
            let left = if c.done {
                Duration::ZERO
            } else {
                c.ends.saturating_duration_since(Instant::now())
            };
            json!({"id":c.id,"by":c.by,"remaining":left.as_millis() as u64,"done":c.done,"answers":c.answers})
        });
        let games: Vec<_> = self
            .games
            .iter()
            .map(|g| json!({"id":g.id,"name":g.name,"by":g.by,"votes":g.votes}))
            .collect();
        let clips: Vec<_> = self
            .clips
            .iter()
            .map(|c| json!({"id":c.id,"name":c.name,"by":c.by,"size":c.size}))
            .collect();
        let reel: Vec<_> = self
            .reel
            .iter()
            .map(|(id, by)| json!({"id":id,"by":by}))
            .collect();
        json!({"type":"party","party":{"id":self.id,"title":self.title,"zone":self.zone(),"leader":self.members.first(),"members":self.members,"check":check,"vote":{"open":self.open,"winner":self.winner,"tied":self.tied,"games":games},"clips":clips,"reel":reel}})
    }
}
pub(super) struct Parties {
    list: Vec<Party>,
    limit: Duration,
}
impl Parties {
    pub(super) fn new() -> Self {
        // Tests shorten the ready check and the empty grace period.
        let seconds = std::env::var("RALLY_PARTY_SECONDS")
            .ok()
            .and_then(|v| v.parse().ok())
            .filter(|n| (1..=3600).contains(n))
            .unwrap_or(60);
        Self {
            list: Vec::new(),
            limit: Duration::from_secs(seconds),
        }
    }
    pub(super) fn summary(&self) -> V {
        json!({"type":"parties","parties":self.list.iter().map(|p|json!({"id":p.id,"title":p.title,"zone":p.zone(),"leader":p.members.first(),"members":p.members})).collect::<Vec<_>>()})
    }
    pub(super) fn allows(&self, uid: &str, zone: &str) -> bool {
        self.list.iter().any(|p| p.has(uid) && p.zone() == zone)
    }
}
fn label(m: &V, key: &str, max: usize) -> Option<String> {
    let s = field(m, key);
    (!s.is_empty() && s.chars().count() <= max && !s.chars().any(char::is_control))
        .then(|| s.to_owned())
}
fn uuid(m: &V) -> Option<String> {
    let s = m["id"].as_str()?;
    (Uuid::parse_str(s).ok()?.to_string() == s).then(|| s.to_owned())
}
impl Room {
    fn tell(&self, uid: &str, m: V) {
        if let Some(p) = self.members.get(uid) {
            let _ = p.tx.try_send(Arc::new(m.to_string()));
        }
    }
    fn refuse(&self, uid: &str, message: &str) {
        self.tell(uid, json!({"type":"error","message":message}));
    }
    fn tell_party(&self, p: &Party, m: V) {
        let line = Arc::new(m.to_string());
        for peer in p.members.iter().filter_map(|uid| self.members.get(uid)) {
            let _ = peer.tx.try_send(line.clone());
        }
    }
    fn announce(&self) {
        self.publish(self.parties.summary());
    }
    fn hush(&mut self, uids: &[String], zone: &str) {
        let mut moved = false;
        for uid in uids {
            if let Some(p) = self.members.get_mut(uid) {
                if p.user["zone"] == zone {
                    p.user["voice"] = json!(false);
                    p.user["zone"] = json!("Lounge");
                    moved = true;
                }
            }
        }
        if moved {
            self.roster();
        }
    }
    pub(super) fn leave_party(&mut self, uid: &str, dropped: bool) {
        let Some(at) = self.parties.list.iter().position(|p| p.has(uid)) else {
            return;
        };
        let p = &mut self.parties.list[at];
        let zone = p.zone();
        p.members.retain(|m| m != uid);
        p.uploads.remove(uid);
        if let Some(c) = &mut p.check {
            c.answers.remove(uid);
        }
        if p.members.is_empty() && dropped {
            // Votes stay too, so a dropped connection loses nothing.
            p.empty = Some(Instant::now());
        } else if p.members.is_empty() {
            self.parties.list.remove(at);
        } else {
            if p.open {
                for g in &mut p.games {
                    g.votes.retain(|v| v != uid);
                }
            }
            p.settle();
            let p = &self.parties.list[at];
            self.tell_party(p, p.state());
        }
        self.tell(uid, json!({"type":"party","party":null}));
        self.hush(&[uid.to_owned()], &zone);
        self.announce();
    }
    fn enter_party(&mut self, uid: &str, id: &str) {
        self.leave_party(uid, false);
        let Some(p) = self.parties.list.iter_mut().find(|p| p.id == id) else {
            return;
        };
        p.members.push(uid.to_owned());
        p.empty = None;
        let history = json!({"type":"party-history","party":p.id,"messages":p.messages});
        let state = p.state();
        if let Some(p) = self.parties.list.iter().find(|p| p.id == id) {
            self.tell_party(p, state);
        }
        self.tell(uid, history);
        self.announce();
    }
    pub(super) fn party_tick(&mut self) {
        let now = Instant::now();
        let limit = self.parties.limit;
        let before = self.parties.list.len();
        self.parties
            .list
            .retain(|p| !p.empty.is_some_and(|t| now.duration_since(t) >= limit));
        if self.parties.list.len() != before {
            self.announce();
        }
        let mut late = Vec::new();
        for (at, p) in self.parties.list.iter_mut().enumerate() {
            if let Some(c) = p.check.as_mut().filter(|c| !c.done && c.ends <= now) {
                c.done = true;
                late.push(at);
            }
        }
        for at in late {
            let p = &self.parties.list[at];
            self.tell_party(p, p.state());
        }
    }
    pub(super) fn party(&mut self, uid: &str, m: &V) {
        if !self.members.contains_key(uid) {
            return;
        }
        let role = self.role(uid);
        let admin = matches!(role, "Owner" | "Moderator");
        let can_write = role != "Reader";
        let action = field(m, "action");
        match action {
            "start" if can_write => {
                let Some(title) = label(m, "title", 40) else {
                    return;
                };
                let list = &self.parties.list;
                let same = title.to_lowercase();
                if list.iter().any(|p| p.title.to_lowercase() == same) {
                    return self.refuse(uid, "A party with that name is already running");
                }
                if list.len() >= 8 {
                    return self.refuse(uid, "This server already has 8 parties");
                }
                let key = id();
                self.parties.list.push(Party {
                    id: key.clone(),
                    title,
                    members: Vec::new(),
                    empty: None,
                    messages: VecDeque::new(),
                    check: None,
                    open: true,
                    winner: None,
                    tied: false,
                    games: Vec::new(),
                    clips: Vec::new(),
                    reel: Vec::new(),
                    uploads: HashMap::new(),
                    played: HashMap::new(),
                });
                return self.enter_party(uid, &key);
            }
            "join" => {
                let key = field(m, "id");
                match self.parties.list.iter().find(|p| p.id == key) {
                    Some(p) if p.has(uid) => {}
                    Some(_) => self.enter_party(uid, key),
                    None => self.refuse(uid, "That party has ended"),
                }
                return;
            }
            "leave" => return self.leave_party(uid, false),
            "end" => {
                let at = self.parties.list.iter().position(|p| match &m["party"] {
                    V::Null => p.has(uid),
                    key => *key == p.id,
                });
                let Some(at) = at.filter(|at| admin || self.parties.list[*at].leads(uid)) else {
                    return;
                };
                let p = self.parties.list.remove(at);
                self.tell_party(&p, json!({"type":"party","party":null,"ended":true}));
                self.hush(&p.members, &p.zone());
                return self.announce();
            }
            _ => {}
        }
        let limit = self.parties.limit;
        let Some(at) = self.parties.list.iter().position(|p| p.has(uid)) else {
            return;
        };
        let name = self.members[uid].user["name"].clone();
        let p = &mut self.parties.list[at];
        let boss = admin || p.leads(uid);
        // Every arm that falls out of the match changed the state members see.
        match action {
            "say" if can_write => {
                let text = field(m, "text");
                let Some(key) = uuid(m) else { return };
                if text.is_empty()
                    || text.chars().count() > 2000
                    || p.messages.iter().any(|v| v["id"] == key.as_str())
                {
                    return;
                }
                let post = json!({"id":key,"from":uid,"name":name,"text":text,"time":SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64});
                p.messages.push_back(post.clone());
                if p.messages.len() > 200 {
                    p.messages.pop_front();
                }
                let p = &self.parties.list[at];
                self.tell_party(
                    p,
                    json!({"type":"party-message","party":p.id,"message":post}),
                );
                return;
            }
            "check" => {
                if p.check.as_ref().is_some_and(Check::running) {
                    return;
                }
                p.check = Some(Check {
                    id: id(),
                    by: uid.to_owned(),
                    ends: Instant::now() + limit,
                    done: false,
                    answers: HashMap::from([(uid.to_owned(), true)]),
                });
                p.settle();
            }
            "answer" => {
                let Some(ready) = m["ready"].as_bool() else {
                    return;
                };
                let Some(c) = p.check.as_mut().filter(|c| c.running()) else {
                    return;
                };
                c.answers.insert(uid.to_owned(), ready);
                p.settle();
            }
            "propose" if can_write && p.open => {
                let Some(name) = label(m, "name", 60) else {
                    return;
                };
                let same = name.to_lowercase();
                if p.games.iter().any(|g| g.name.to_lowercase() == same) {
                    return self.refuse(uid, "That game is already on the list");
                }
                if p.games.len() >= 20 {
                    return self.refuse(uid, "The vote already has 20 games");
                }
                p.games.push(Game {
                    id: id(),
                    name,
                    by: uid.to_owned(),
                    votes: vec![uid.to_owned()],
                });
            }
            "vote" if p.open => {
                let Some(active) = m["active"].as_bool() else {
                    return;
                };
                let Some(g) = p.games.iter_mut().find(|g| m["game"] == g.id.as_str()) else {
                    return;
                };
                if g.votes.iter().any(|v| v == uid) == active {
                    return;
                }
                if active {
                    g.votes.push(uid.to_owned());
                } else {
                    g.votes.retain(|v| v != uid);
                }
            }
            "drop" if p.open => {
                let count = p.games.len();
                p.games
                    .retain(|g| m["game"] != g.id.as_str() || !(boss || g.by == uid));
                if p.games.len() == count {
                    return;
                }
            }
            "pick" if boss && p.open => {
                let top = p.games.iter().map(|g| g.votes.len()).max().unwrap_or(0);
                if top == 0 {
                    return self.refuse(uid, "Nobody has voted yet");
                }
                let best: Vec<_> = p.games.iter().filter(|g| g.votes.len() == top).collect();
                // The low bits of a v4 UUID are random.
                let n = Uuid::new_v4().as_u128() as u32 as usize % best.len();
                p.winner = Some(best[n].id.clone());
                p.tied = best.len() > 1;
                p.open = false;
            }
            "revote" if boss => {
                p.games.iter_mut().for_each(|g| g.votes.clear());
                p.winner = None;
                p.tied = false;
                p.open = true;
            }
            "clip" if can_write => {
                let (Some(key), Some(name), Some(part), Some(parts), Some(data)) = (
                    uuid(m),
                    label(m, "name", 40),
                    m["part"].as_u64(),
                    m["parts"].as_u64(),
                    m["data"].as_str(),
                ) else {
                    return;
                };
                if part == 0 {
                    p.uploads.remove(uid);
                    if parts == 0 || p.clips.iter().any(|c| c.id == key) {
                        return;
                    }
                    if p.clips.len() >= 12 {
                        return self.refuse(uid, "The soundboard is full");
                    }
                    p.uploads.insert(
                        uid.to_owned(),
                        Upload {
                            id: key.clone(),
                            name,
                            parts,
                            next: 0,
                            data: String::new(),
                        },
                    );
                }
                let Some(mut up) = p.uploads.remove(uid) else {
                    return;
                };
                if up.id != key || up.next != part || up.parts != parts || data.is_empty() {
                    return;
                }
                if data.len() > 90_000 || up.data.len() + data.len() > 700_000 {
                    return self.refuse(uid, "That sound is too large");
                }
                up.data.push_str(data);
                up.next += 1;
                if up.next < up.parts {
                    p.uploads.insert(uid.to_owned(), up);
                    return;
                }
                let Ok(bytes) = STANDARD.decode(&up.data) else {
                    return self.refuse(uid, "That sound could not be read");
                };
                // Someone else may have finished an upload in the meantime.
                if p.clips.iter().any(|c| c.id == up.id) {
                    return;
                }
                if p.clips.len() >= 12 {
                    return self.refuse(uid, "The soundboard is full");
                }
                p.clips.push(Clip {
                    line: Arc::new(
                        json!({"type":"party-clip","clip":up.id,"data":up.data}).to_string(),
                    ),
                    id: up.id,
                    name: up.name,
                    by: uid.to_owned(),
                    size: bytes.len(),
                });
            }
            "unclip" => {
                let count = p.clips.len();
                p.clips
                    .retain(|c| m["clip"] != c.id.as_str() || !(boss || c.by == uid));
                if p.clips.len() == count {
                    return;
                }
            }
            "highlight" if can_write => {
                let Some(key) = uuid(m) else { return };
                if p.reel.iter().any(|(id, _)| *id == key) {
                    return;
                }
                if p.reel.len() >= 50 {
                    return self.refuse(uid, "The highlight reel is full");
                }
                p.reel.push((key, uid.to_owned()));
            }
            "unhighlight" => {
                let count = p.reel.len();
                p.reel
                    .retain(|(id, by)| m["id"] != id.as_str() || !(boss || by == uid));
                if p.reel.len() == count {
                    return;
                }
            }
            "fetch" => {
                if let Some(c) = p.clips.iter().find(|c| m["clip"] == c.id.as_str()) {
                    let _ = self.members[uid].tx.try_send(c.line.clone());
                }
                return;
            }
            "play" => {
                let clip = m["clip"].as_str().unwrap_or("");
                let known = ["fx:0", "fx:1", "fx:2", "fx:3", "fx:4", "fx:5"].contains(&clip)
                    || p.clips.iter().any(|c| c.id == clip);
                p.played.retain(|_, t| t.elapsed() < Duration::from_secs(1));
                if !known || p.played.contains_key(uid) {
                    return;
                }
                p.played.insert(uid.to_owned(), Instant::now());
                let p = &self.parties.list[at];
                self.tell_party(
                    p,
                    json!({"type":"party-play","party":p.id,"clip":clip,"from":uid}),
                );
                return;
            }
            _ => return,
        }
        let p = &self.parties.list[at];
        self.tell_party(p, p.state());
    }
}
