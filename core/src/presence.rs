// Presence: online, idle, do not disturb or invisible, and the activity a member shares.
// An invisible member is left out of everything the others receive, as if they had left.
use super::*;

const INVISIBLE: &str = "invisible";
// Appearing sends the whole member list to everyone, so it cannot be repeated quickly.
const PAUSE: Duration = Duration::from_secs(3);
// The list holds everyone's pictures. Past this many in a row it goes out once a second, so
// that one member with quick changes cannot fill everybody's connection.
pub(super) const ROSTERS: f64 = 8.;
const DAYS: u64 = 30 * 86_400;

#[derive(Default)]
pub(super) struct Presence {
    // Understands the small update message.
    aware: bool,
    // Others have not heard about the latest change yet.
    dirty: bool,
    appeared: Option<Instant>,
    // The state to appear with once the pause is over.
    next: Option<&'static str>,
}
fn known(v: &V) -> Option<&'static str> {
    ["online", "idle", "dnd", INVISIBLE]
        .into_iter()
        .find(|s| v == s)
}
// The presence a connection asks for in its first message, so it never flashes online.
pub(super) fn greeting(hello: &V) -> (Presence, &'static str) {
    let state = known(&hello["presence"]).unwrap_or("online");
    let presence = Presence {
        aware: hello["presence"].is_string(),
        appeared: (state != INVISIBLE).then(Instant::now),
        ..Default::default()
    };
    (presence, state)
}
fn text(v: &V, max: usize) -> Option<&str> {
    // Reordering characters could make a name read as something else.
    let odd =
        |c: char| c.is_control() || matches!(c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}');
    v.as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.chars().count() <= max && !s.chars().any(odd))
}
fn activity(m: &V, old: &V) -> V {
    let mut out = json!({});
    if let Some(game) = text(&m["game"], 60) {
        let seconds = m["elapsed"].as_u64().unwrap_or(0).min(DAYS);
        // Keep the start time steady while the same game goes on.
        let since = old["since"].as_u64().filter(|_| old["game"] == game);
        out["game"] = json!(game);
        out["since"] = json!(since.unwrap_or(admin::now().saturating_sub(seconds * 1000)));
    }
    if let Some(title) = text(&m["song"]["title"], 120) {
        out["song"] = json!({"title":title});
        if let Some(artist) = text(&m["song"]["artist"], 120) {
            out["song"]["artist"] = json!(artist);
        }
        if let Some(track) = m["song"]["track"]
            .as_str()
            .filter(|t| t.len() == 22 && t.bytes().all(|c| c.is_ascii_alphanumeric()))
        {
            out["song"]["track"] = json!(track);
        }
    }
    out
}
impl Peer {
    pub(super) fn hidden(&self) -> bool {
        self.user["presence"] == INVISIBLE
    }
}
impl Room {
    pub(super) fn hidden(&self, uid: &str) -> bool {
        self.members.get(uid).is_some_and(Peer::hidden)
    }
    // Tells a member who is not connected whether anybody else is here. Strangers and
    // banned people learn nothing, and nobody learns about someone invisible.
    pub(super) fn glance(&self, identity: &str) -> Option<V> {
        let uid = member_id(identity);
        let known = identity.len() == 64
            && self.admin["known"].get(&uid).is_some()
            && self.admin["bans"].get(&uid).is_none();
        if !known || self.handover.gone {
            return None;
        }
        let online = self.members.iter().any(|(k, p)| *k != uid && !p.hidden());
        Some(json!({"type":"status","online":online}))
    }
    fn visible_members(&self) -> impl Iterator<Item = &V> {
        self.members
            .values()
            .filter(|p| !p.hidden())
            .map(|p| &p.user)
    }
    pub(super) fn roster(&self) {
        let (left, at) = self.rosters.get();
        let left = (left + at.elapsed().as_secs_f64()).min(ROSTERS);
        self.roster_due.set(left < 1.);
        if left < 1. {
            return;
        }
        self.rosters.set((left - 1., Instant::now()));
        let shown: Vec<_> = self.visible_members().collect();
        let line = Arc::new(json!({"type":"users","users":shown}).to_string());
        for (uid, p) in &self.members {
            if p.hidden() {
                self.mirror(uid);
            } else {
                p.deliver(line.clone());
            }
        }
    }
    // Invisible members see everyone else, and only they see themselves.
    fn mirror(&self, uid: &str) {
        let own = self.members.get(uid).map(|p| &p.user);
        let list: Vec<_> = self.visible_members().chain(own).collect();
        self.tell(uid, json!({"type":"users","users":list}));
    }
    // After a change to one member. Even a list without changes would give away that
    // someone invisible did something.
    pub(super) fn show(&self, uid: &str, hidden: bool) {
        if hidden {
            self.mirror(uid);
        } else {
            self.roster();
        }
    }
    pub(super) fn presence(&mut self, uid: &str, m: &V) {
        let (Some(state), Some(p)) = (known(&m["state"]), self.members.get_mut(uid)) else {
            return;
        };
        p.presence.next = None;
        if p.hidden() == (state == INVISIBLE) {
            if p.user["presence"] != state {
                p.user["presence"] = json!(state);
                p.presence.dirty = true;
            }
        } else if state == INVISIBLE {
            self.hide(uid);
        } else if p.presence.appeared.is_some_and(|t| t.elapsed() < PAUSE) {
            p.presence.next = Some(state);
        } else {
            self.appear(uid, state);
        }
    }
    fn hide(&mut self, uid: &str) {
        let Some(p) = self.members.get_mut(uid) else {
            return;
        };
        p.user["presence"] = json!(INVISIBLE);
        p.user["voice"] = json!(false);
        p.presence.dirty = false;
        if let Some(user) = p.user.as_object_mut() {
            user.remove("zone");
            user.remove("activity");
        }
        self.leave_party(uid, false);
        self.roster();
        self.hand_status();
    }
    fn appear(&mut self, uid: &str, state: &str) {
        if let Some(p) = self.members.get_mut(uid) {
            p.user["presence"] = json!(state);
            p.presence.appeared = Some(Instant::now());
            self.roster();
            self.hand_status();
        }
    }
    pub(super) fn activity(&mut self, uid: &str, m: &V) {
        let Some(p) = self.members.get_mut(uid).filter(|p| !p.hidden()) else {
            return;
        };
        let next = activity(m, &p.user["activity"]);
        if p.user["activity"] != next {
            p.user["activity"] = next;
            p.presence.dirty = true;
        }
    }
    // Once a second, so nobody can make the host repeat their changes faster than that.
    pub(super) fn presence_tick(&mut self) {
        if self.roster_due.get() {
            self.roster();
        }
        let mut lines = Vec::new();
        let mut back = Vec::new();
        for (uid, p) in &mut self.members {
            if std::mem::take(&mut p.presence.dirty) {
                let u = &p.user;
                lines.push(Arc::new(
                    json!({"type":"presence","id":uid,"state":u["presence"],"activity":u["activity"]})
                        .to_string(),
                ));
            }
            if p.presence.appeared.is_some_and(|t| t.elapsed() >= PAUSE) {
                back.extend(p.presence.next.take().map(|state| (uid.clone(), state)));
            }
        }
        for line in lines {
            for p in self.members.values().filter(|p| p.presence.aware) {
                p.deliver(line.clone());
            }
        }
        for (uid, state) in back {
            self.appear(&uid, state);
        }
    }
}
