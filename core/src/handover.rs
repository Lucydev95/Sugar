// Host handover. The owner picks helpers whose computers keep a copy of this server, so
// that one of them can go on hosting. Everything that must survive is stored under
// "handover" in the administration file, which is never broadcast.
use super::*;
use anyhow::{bail, Context};
use base64::{engine::general_purpose::STANDARD, Engine};
use std::{collections::HashSet, path::Path, sync::atomic::Ordering::SeqCst};

const HELPERS: usize = 3;
const BLOCK: usize = 48_000;
// Blocks sent for one request.
const BATCH: u64 = 8;
const LATE: Duration = Duration::from_secs(40);
const SMALL: [&str; 4] = ["json", "social", "admin", "extra"];
// A line in the chat log that a helper may not add when it returns with messages.
const LONGEST: usize = 60_000;

type Mark = Vec<(u64, Option<SystemTime>)>;
struct Moving {
    to: String,
    by: String,
    since: Instant,
}
// The files of one request for a list, so that all blocks belong together.
struct Copy {
    small: Vec<Vec<u8>>,
    log: u64,
}
#[derive(Default)]
struct Hashes {
    list: Vec<String>,
    // Bytes covered by the list, and when the file was written.
    size: u64,
    time: Option<SystemTime>,
}
#[derive(Default)]
pub(super) struct Handover {
    // The person at this computer stands in for the owner.
    pub(super) acting: bool,
    capable: bool,
    hosting: String,
    // Length of the chat log when this computer took over.
    base: u64,
    moving: Option<Moving>,
    // Another computer hosts now. Nothing here may change any more.
    pub(super) gone: bool,
    copies: HashMap<String, Arc<Copy>>,
    // The state of the files a helper asked for, and the last one it has completely.
    asked: HashMap<String, Mark>,
    synced: HashMap<String, Mark>,
    told: HashMap<String, Mark>,
    log: Arc<Mutex<Hashes>>,
    voice: Arc<Mutex<Hashes>>,
    busy: Arc<std::sync::atomic::AtomicUsize>,
}
impl Handover {
    // Every time a computer starts hosting counts, so the latest host can be told apart.
    pub(super) fn begin(admin: &mut V, opts: &V, open: bool, id: &str) -> Result<Self> {
        let acting = opts["acting"] == true;
        let capable = opts["handover"] == true && open;
        if in_use(admin) {
            ensure!(open, "Encrypted servers cannot be handed over");
            let h = &mut admin["handover"];
            h["term"] = json!(h["term"].as_u64().unwrap_or(0) + 1);
            admin::write(&format!("{id}.admin"), admin.to_string().as_bytes())?;
        }
        ensure!(!acting || in_use(admin), "This server has no stand-ins");
        Ok(Self {
            acting,
            capable,
            base: fs::metadata(format!("{id}.jsonl")).map_or(0, |m| m.len()),
            ..Default::default()
        })
    }
}
fn helpers(admin: &V) -> impl Iterator<Item = &V> {
    admin["handover"]["helpers"]
        .as_array()
        .into_iter()
        .flatten()
}
pub(super) fn in_use(admin: &V) -> bool {
    helpers(admin).next().is_some()
}
fn key(admin: &V, what: &str) -> [u8; 32] {
    let seed = field(&admin["handover"], "seed");
    Sha256::digest(format!("{what}:{seed}").as_bytes()).into()
}
fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
// The address of a computer on the relay network. Its private half comes from the same seed.
fn link(admin: &V, uid: &str) -> String {
    use ring::signature::{Ed25519KeyPair, KeyPair};
    Ed25519KeyPair::from_seed_unchecked(&key(admin, &format!("link:{uid}")))
        .map_or_else(|_| String::new(), |k| hex(k.public_key().as_ref()))
}
// Only home and VPN networks. A public address would not lead to the server anyway.
fn private_address(text: &str) -> bool {
    text.parse::<std::net::Ipv4Addr>().is_ok_and(|a| {
        let [x, y, ..] = a.octets();
        a.is_private() || (x == 100 && (64..128).contains(&y))
    })
}
fn addresses(v: &V) -> V {
    let list = v.as_array().into_iter().flatten().flat_map(V::as_str);
    json!(list
        .filter(|a| private_address(a))
        .take(6)
        .collect::<Vec<_>>())
}
pub(super) fn drop_helper(admin: &mut V, uid: &str) -> bool {
    let Some(list) = admin["handover"]["helpers"].as_array_mut() else {
        return false;
    };
    let before = list.len();
    let knew = list.iter().any(|h| h["id"] == uid && h["ready"] == true);
    list.retain(|h| h["id"] != uid);
    let gone = list.len() < before;
    if knew {
        // Someone who had the old seed must not be able to answer at the server's address.
        admin["handover"]["seed"] = json!(admin::token());
        for i in admin["invites"].as_array_mut().into_iter().flatten() {
            if let Some(i) = i.as_object_mut() {
                i.remove("lasting");
            }
        }
    }
    gone
}
fn hash(data: &[u8]) -> String {
    hex(&Sha256::digest(data)[..16])
}
impl Hashes {
    // Only reads what is new when the file can only grow.
    fn update(&mut self, path: &str, size: u64, grows: bool) -> Result<Vec<String>> {
        let Ok(mut f) = File::open(path) else {
            return Ok(Vec::new());
        };
        let time = f.metadata()?.modified().ok();
        if size < self.size || (!grows && (time != self.time || size != self.size)) {
            *self = Self::default();
        }
        let mut data = vec![0; BLOCK];
        let mut list = std::mem::take(&mut self.list);
        // The last block can have been incomplete.
        list.truncate((self.size / BLOCK as u64) as usize);
        let mut at = list.len() as u64 * BLOCK as u64;
        f.seek(SeekFrom::Start(at))?;
        while at < size {
            let n = (size - at).min(BLOCK as u64) as usize;
            f.read_exact(&mut data[..n])?;
            list.push(hash(&data[..n]));
            at += n as u64;
        }
        *self = Self {
            list: list.clone(),
            size,
            time,
        };
        Ok(list)
    }
}
impl Room {
    fn plan(&self) -> &V {
        &self.admin["handover"]
    }
    pub(super) fn owns(&self, uid: &str) -> bool {
        self.plan()["owner"] == uid
    }
    pub(super) fn helps(&self, uid: &str) -> bool {
        helpers(&self.admin).any(|h| h["id"] == uid && h["ready"] == true)
    }
    pub(super) fn is_hosting(&self, uid: &str) -> bool {
        self.handover.hosting == uid
    }
    fn mark(&self) -> Mark {
        ["json", "social", "admin", "extra", "jsonl", "voice"]
            .iter()
            .map(|ext| {
                fs::metadata(format!("{}.{ext}", self.id))
                    .map_or((0, None), |m| (m.len(), m.modified().ok()))
            })
            .collect()
    }
    // Who may hold a copy: helpers that agreed, and the owner while someone stands in.
    fn trusted(&self, uid: &str) -> bool {
        !self.is_hosting(uid)
            && in_use(&self.admin)
            && ((self.handover.acting && self.owns(uid)) || self.helps(uid))
    }
    pub(super) fn hand_host(&mut self, uid: &str, name: &str) {
        self.handover.hosting = uid.into();
        if !self.handover.acting && in_use(&self.admin) && self.plan()["owner"] != uid {
            let mut next = self.admin.clone();
            // The person who opens the server is its owner, also on a new computer.
            next["handover"]["owner"] = json!(uid);
            next["handover"]["ownerName"] = json!(name);
            let _ = self.apply(admin::Next::new(None, Some(next)));
        }
    }
    // What one member needs in order to follow the server to another computer.
    fn hand_state(&self, uid: &str) -> V {
        let h = self.plan();
        let owner = self.owns(uid) || (!self.handover.acting && self.is_hosting(uid));
        let mut out = json!({"type":"handover","on":in_use(&self.admin),"id":self.id,
            "hosting":self.handover.hosting,"hostingName":self.name_of(&self.handover.hosting)});
        if owner {
            out["you"] = json!("owner");
            out["available"] = json!(self.handover.capable || self.handover.acting);
            out["capable"] = json!(self
                .members
                .iter()
                .filter(|(_, p)| p.handover && !p.hidden())
                .map(|(k, _)| k)
                .collect::<Vec<_>>());
        }
        if !in_use(&self.admin) {
            return out;
        }
        let route = |id: &str| {
            json!({"id":id,"name":if self.owns(id) { field(h, "ownerName").into() } else { self.name_of(id) },
                "addresses":h["routes"][id]["addresses"],"port":h["routes"][id]["port"],
                "key":link(&self.admin,id),"relay":h["relay"]})
        };
        let ready = helpers(&self.admin).filter(|h| h["ready"] == true);
        out["routes"] = std::iter::once(field(h, "owner"))
            .chain(ready.map(|h| field(h, "id")))
            .map(route)
            .collect();
        out["owner"] = h["owner"].clone();
        out["ownerName"] = h["ownerName"].clone();
        out["term"] = h["term"].clone();
        out["base"] = json!(self.handover.base);
        if let Some(me) = helpers(&self.admin).find(|h| h["id"] == uid) {
            out["you"] = json!(if me["ready"] == true {
                "ready"
            } else {
                "asked"
            });
        }
        if owner || self.is_hosting(uid) {
            let now = self.mark();
            // Nobody learns from this that someone invisible is here.
            let seen = |id: &str| self.members.get(id).is_some_and(|p| !p.hidden());
            let list = helpers(&self.admin).map(|h| {
                let id = field(h, "id");
                json!({"id":id,"name":self.name_of(id),"ready":h["ready"],"online":seen(id),
                    "copied":seen(id) && self.handover.synced.contains_key(id),
                    "current":seen(id) && self.handover.synced.get(id) == Some(&now)})
            });
            out["helpers"] = list.collect();
            if self.handover.acting {
                let id = field(h, "owner");
                out["away"] = json!({"id":id,"name":h["ownerName"],"online":seen(id),
                    "copied":seen(id) && self.handover.synced.contains_key(id)});
            }
        }
        out
    }
    pub(super) fn hand_welcome(&self, uid: &str) {
        if self.members.get(uid).is_some_and(|p| p.handover) {
            self.tell(uid, self.hand_state(uid));
        }
    }
    pub(super) fn hand_publish(&self) {
        for uid in self.members.keys() {
            self.hand_welcome(uid);
        }
    }
    // Only these people see who is online and up to date.
    pub(super) fn hand_status(&self) {
        for uid in self.members.keys() {
            if self.owns(uid) || self.is_hosting(uid) {
                self.hand_welcome(uid);
            }
        }
    }
    pub(super) fn hand_left(&mut self, uid: &str, hidden: bool) {
        let h = &mut self.handover;
        h.copies.remove(uid);
        h.asked.remove(uid);
        h.synced.remove(uid);
        h.told.remove(uid);
        if h.moving.as_ref().is_some_and(|m| m.to == uid) {
            self.hand_cancel("Their Sugar disconnected before the server could move");
        }
        if !hidden {
            self.hand_status();
        }
    }
    // While the last changes are copied, only things that are sent along may still happen.
    pub(super) fn hand_blocks(&self, kind: &str) -> bool {
        self.handover.moving.is_some()
            && !matches!(
                kind,
                "chat"
                    | "media"
                    | "signal"
                    | "ping"
                    | "voice"
                    | "presence"
                    | "activity"
                    | "recover"
                    | "party"
                    | "handover"
            )
    }
    fn hand_cancel(&mut self, why: &str) {
        let Some(m) = self.handover.moving.take() else {
            return;
        };
        self.tell(&m.to, json!({"type":"handover","op":"cancel"}));
        self.refuse(&m.by, why);
        admin::say(json!({"event":"stayed","message":why}));
    }
    pub(super) fn hand_tick(&mut self) {
        if self
            .handover
            .moving
            .as_ref()
            .is_some_and(|m| m.since.elapsed() > LATE)
        {
            self.hand_cancel("The server could not move in time, so it stays here");
        }
        let waiting: Vec<String> = self
            .members
            .keys()
            .filter(|k| self.trusted(k))
            .cloned()
            .collect();
        if waiting.is_empty() {
            return;
        }
        let now = self.mark();
        for uid in waiting {
            if self.handover.asked.get(&uid) != Some(&now)
                && self.handover.told.get(&uid) != Some(&now)
            {
                self.handover.told.insert(uid.clone(), now.clone());
                self.tell(&uid, json!({"type":"standby","op":"dirty"}));
            }
        }
    }
    fn hand_change(&mut self, uid: &str, what: &str, who: &str, next: V) -> Result<()> {
        let old = std::mem::replace(&mut self.admin, next);
        let logged = self.audited(uid, what, who, "", "");
        self.admin = old;
        self.apply(admin::Next::new(None, Some(logged)))?;
        self.hand_publish();
        self.send_admin(uid);
        // The links and the copies follow on the computers themselves.
        Ok(())
    }
    pub(super) fn hand(&mut self, uid: &str, m: &V) {
        if let Err(e) = self.hand_request(uid, m) {
            self.refuse(uid, &e.to_string());
        }
    }
    fn hand_request(&mut self, uid: &str, m: &V) -> Result<()> {
        let who = field(m, "key").to_owned();
        let owner = self.rank_of(uid) == 3;
        let mut next = self.admin.clone();
        let found = helpers(&self.admin).any(|h| h["id"] == uid);
        let op = field(m, "op");
        if matches!(op, "add" | "remove" | "first" | "give" | "take") {
            ensure!(
                owner || (op == "give" && self.is_hosting(uid)),
                "Only the owner can do that"
            );
        }
        // A changed list would not reach the next host.
        ensure!(
            self.handover.moving.is_none() || matches!(op, "prepared" | "failed" | "routes"),
            "The server is already moving"
        );
        match op {
            "add" => {
                ensure!(
                    self.handover.capable,
                    "This server cannot be handed over. Encrypted servers and server hosts stay where they are"
                );
                ensure!(
                    helpers(&next).count() < HELPERS,
                    "You can choose up to three stand-ins"
                );
                ensure!(!helpers(&next).any(|h| h["id"] == who), "Already chosen");
                ensure!(
                    who != uid
                        && self.members.get(&who).is_some_and(|p| p.handover)
                        && self.admin["known"].get(&who).is_some(),
                    "They need to be online with the newest Sugar"
                );
                if !in_use(&next) {
                    let old = self.plan();
                    let (routes, relay) = (&old["routes"], &old["relay"]);
                    let term = old["term"].as_u64().unwrap_or(1);
                    next["handover"] = json!({"seed":admin::token(),"term":term,"owner":uid,"routes":routes,
                        "ownerName":self.members[uid].user["name"],"relay":relay,"helpers":[]});
                    if !next["handover"]["routes"].is_object() {
                        next["handover"]["routes"] = json!({});
                    }
                }
                if let Some(list) = next["handover"]["helpers"].as_array_mut() {
                    list.push(json!({"id":who,"ready":false}));
                }
                self.hand_change(uid, "handover.add", &who, next)
            }
            "remove" => {
                ensure!(
                    !self.is_hosting(&who),
                    "Their computer is hosting right now. Take hosting back first"
                );
                ensure!(drop_helper(&mut next, &who), "They are not a stand-in");
                self.handover.synced.remove(&who);
                self.hand_change(uid, "handover.remove", &who, next)
            }
            "first" => {
                if let Some(list) = next["handover"]["helpers"].as_array_mut() {
                    list.sort_by_key(|h| h["id"] != who);
                }
                self.hand_change(uid, "handover.first", &who, next)
            }
            "accept" => {
                ensure!(found, "The owner no longer needs a stand-in");
                for h in next["handover"]["helpers"]
                    .as_array_mut()
                    .into_iter()
                    .flatten()
                {
                    if h["id"] == uid {
                        h["ready"] = json!(true);
                    }
                }
                self.hand_change(uid, "handover.accept", uid, next)
            }
            "decline" => {
                ensure!(
                    !self.is_hosting(uid),
                    "Your computer is hosting right now. Hand the server over first"
                );
                ensure!(drop_helper(&mut next, uid), "You are not a stand-in");
                self.hand_change(uid, "handover.decline", uid, next)
            }
            "routes" => {
                ensure!(
                    found || self.is_hosting(uid) || (in_use(&next) && self.owns(uid)),
                    "You are not a stand-in"
                );
                if !self.handover.capable {
                    return Ok(());
                }
                let port = m["port"].as_u64().filter(|p| (1..=65535).contains(p));
                let route = json!({"addresses":addresses(&m["addresses"]),"port":port});
                let relay = m["relay"].as_u64().filter(|r| *r < 4);
                let h = &mut next["handover"];
                if h["routes"][uid] == route && (relay.is_none() || h["relay"] == json!(relay)) {
                    return Ok(());
                }
                h["routes"][uid] = route;
                // One relay for all, so that everyone looks in the same place.
                if relay.is_some() && self.is_hosting(uid) {
                    h["relay"] = json!(relay);
                }
                self.apply(admin::Next::new(None, Some(next)))?;
                self.hand_publish();
                Ok(())
            }
            "give" => self.hand_move(&who, uid),
            "take" => self.hand_move(uid, uid),
            "prepared" => {
                let log = m["log"].as_u64().context("Invalid request")?;
                ensure!(
                    self.handover.moving.as_ref().is_some_and(|m| m.to == uid),
                    "The server is not moving"
                );
                let tail = self.tail(log)?;
                self.tell(uid, json!({"type":"handover","op":"go","tail":tail}));
                self.hand_over(uid);
                Ok(())
            }
            "failed" => {
                if self.handover.moving.as_ref().is_some_and(|m| m.to == uid) {
                    self.hand_cancel("The other computer could not start the server");
                }
                Ok(())
            }
            _ => bail!("Unknown request"),
        }
    }
    fn hand_move(&mut self, to: &str, by: &str) -> Result<()> {
        ensure!(!self.is_hosting(to), "That computer is already hosting");
        ensure!(
            self.trusted(to) && self.members.contains_key(to),
            "They are not online"
        );
        ensure!(
            self.handover.synced.contains_key(to),
            "The copy of the server is not complete yet. Try again in a moment"
        );
        ensure!(
            self.handover.moving.is_none(),
            "The server is already moving"
        );
        self.handover.moving = Some(Moving {
            to: to.into(),
            by: by.into(),
            since: Instant::now(),
        });
        self.tell(to, json!({"type":"handover","op":"prepare"}));
        Ok(())
    }
    // Messages written after the other computer finished its copy.
    fn tail(&self, from: u64) -> Result<Vec<V>> {
        let mut f = File::open(format!("{}.jsonl", self.id))?;
        let size = f.metadata()?.len();
        ensure!(from <= size && size - from < 8_000_000, "Copy out of date");
        f.seek(SeekFrom::Start(from))?;
        let mut text = String::new();
        f.read_to_string(&mut text)?;
        Ok(text
            .lines()
            .filter_map(|l| serde_json::from_str(l).ok())
            .collect())
    }
    // The end of hosting here. Everybody is told where to go, then disconnected.
    fn hand_over(&mut self, to: &str) {
        self.handover.moving = None;
        self.handover.gone = true;
        let line = json!({"type":"handover","op":"moved","to":to,"name":self.name_of(to)});
        for (uid, p) in &self.members {
            if self.is_hosting(uid) {
                p.deliver(Arc::new(line.to_string()));
            } else if uid != to {
                // The next host closes its own connection once it is ready.
                let _ = p.bye.send(Some(line.to_string()));
            }
        }
        admin::say(json!({"event":"moved","to":to}));
    }

    // Two hosts at once. The one with members wins, then the latest, then the owner.
    fn standing(&self) -> V {
        let hosting = self.handover.hosting.as_str();
        let others = self.members.keys().filter(|k| *k != hosting).count();
        let rank = helpers(&self.admin).position(|h| h["id"] == hosting);
        json!({"type":"peer","hosting":hosting,"members":others,
            "term":self.plan()["term"],"rank":rank.map_or(0, |n| n + 1)})
    }
    // Answers another computer that holds a copy of this server. Nobody else knows the key.
    pub(super) fn hand_peer(&self, hello: &V) -> Option<V> {
        let known = in_use(&self.admin) && hello["peer"] == hex(&key(&self.admin, "peer"));
        if !known || self.handover.gone {
            return None;
        }
        let mine = self.standing();
        if beats(hello, &mine) {
            admin::say(json!({"event":"rival","hosting":hello["hosting"]}));
        }
        Some(mine)
    }

    // Requests from the computer that hosts
    pub(super) fn hand_command(&mut self, cmd: &V) -> Result<V> {
        match field(cmd, "op") {
            "standing" => {
                let mut mine = self.standing();
                mine["loses"] = json!(cmd["rival"].is_object() && beats(&cmd["rival"], &mine));
                Ok(mine)
            }
            // Closed on purpose, so nobody should take over.
            "close" => {
                if in_use(&self.admin) {
                    let line = Arc::new(json!({"type":"handover","op":"closed"}).to_string());
                    for p in self.members.values().filter(|p| p.handover) {
                        p.deliver(line.clone());
                    }
                }
                Ok(json!({}))
            }
            "give" => {
                let hosting = self.handover.hosting.clone();
                self.hand_move(field(cmd, "to"), &hosting)?;
                Ok(json!({}))
            }
            "yield" => {
                self.hand_over(field(cmd, "to"));
                Ok(json!({}))
            }
            _ => bail!("Unknown command"),
        }
    }
}
// Compares what two hosts say about themselves.
fn beats(a: &V, b: &V) -> bool {
    let order = |v: &V| {
        let n = |k: &str| v[k].as_i64().unwrap_or(0);
        let busy = n("members") > 0;
        (busy, if busy { n("term") } else { 0 }, -n("rank"))
    };
    order(a) > order(b)
}

// Copies for helpers. Reading files must not hold up the room.
pub(super) fn request(room: &Arc<Mutex<Room>>, uid: &str, session: u64, m: V) {
    let busy = {
        let r = admin::lock(room);
        if !r.trusted(uid) || r.members.get(uid).is_none_or(|p| p.session != session) {
            return;
        }
        r.handover.busy.clone()
    };
    if busy.fetch_add(1, SeqCst) >= 8 {
        busy.fetch_sub(1, SeqCst);
        return;
    }
    let (room, uid) = (room.clone(), uid.to_owned());
    tokio::task::spawn_blocking(move || {
        let done = match field(&m, "op") {
            "list" => list(&room, &uid),
            "read" => blocks(&room, &uid, &m),
            "synced" => {
                let mut r = admin::lock(&room);
                if let Some(mark) = r.handover.asked.get(&uid).cloned() {
                    // Voice messages follow, and those are read from their file.
                    let log = r.handover.copies.get(&uid).map_or(0, |c| c.log);
                    let rest = Arc::new(Copy {
                        small: vec![Vec::new(); SMALL.len()],
                        log,
                    });
                    r.handover.copies.insert(uid.clone(), rest);
                    r.handover.synced.insert(uid.clone(), mark);
                    if !r.hidden(&uid) {
                        r.hand_status();
                    }
                }
                Ok(())
            }
            "merge" => merge(&room, &m["posts"]).map(|n| {
                let r = admin::lock(&room);
                r.tell(&uid, json!({"type":"standby","op":"merged","added":n}));
            }),
            _ => Ok(()),
        };
        if done.is_err() {
            admin::lock(&room).tell(&uid, json!({"type":"standby","op":"retry"}));
        }
        busy.fetch_sub(1, SeqCst);
    });
}
fn list(room: &Mutex<Room>, uid: &str) -> Result<()> {
    let (id, copy, voice, log_hashes, voice_hashes) = {
        let mut r = admin::lock(room);
        let read = |ext: &&str| fs::read(format!("{}.{ext}", r.id)).unwrap_or_default();
        let copy = Arc::new(Copy {
            small: SMALL.iter().map(read).collect(),
            log: r.log.metadata()?.len(),
        });
        ensure!(!copy.small[0].is_empty(), "Missing room");
        let mark = r.mark();
        let voice = mark[5].0;
        r.handover.copies.insert(uid.into(), copy.clone());
        r.handover.asked.insert(uid.into(), mark);
        (
            r.id.clone(),
            copy,
            voice,
            r.handover.log.clone(),
            r.handover.voice.clone(),
        )
    };
    let mut files = json!({});
    for (ext, data) in SMALL.iter().zip(&copy.small) {
        let blocks: Vec<_> = data.chunks(BLOCK).map(hash).collect();
        files[*ext] = json!({"size":data.len(),"blocks":blocks});
    }
    for (ext, size, cache) in [
        ("jsonl", copy.log, log_hashes),
        ("voice", voice, voice_hashes),
    ] {
        let mut cache = cache.lock().unwrap_or_else(|e| e.into_inner());
        let blocks = cache.update(&format!("{id}.{ext}"), size, ext == "jsonl")?;
        files[ext] = json!({"size":size,"blocks":blocks});
    }
    admin::lock(room).tell(
        uid,
        json!({"type":"standby","op":"list","files":files,"block":BLOCK}),
    );
    Ok(())
}
fn blocks(room: &Mutex<Room>, uid: &str, m: &V) -> Result<()> {
    let ext = field(m, "file");
    let from = m["from"].as_u64().context("Invalid request")?;
    let count = m["count"].as_u64().unwrap_or(1).clamp(1, BATCH);
    let (id, copy, tx) = {
        let r = admin::lock(room);
        let copy = r.handover.copies.get(uid).context("No list")?.clone();
        let tx = r.members.get(uid).context("Gone")?.tx.clone();
        (r.id.clone(), copy, tx)
    };
    for n in from..from + count {
        let at = n.checked_mul(BLOCK as u64).context("Invalid request")?;
        let data = if let Some(i) = SMALL.iter().position(|e| *e == ext) {
            let all = &copy.small[i];
            let at = (at as usize).min(all.len());
            all[at..(at + BLOCK).min(all.len())].to_vec()
        } else {
            ensure!(matches!(ext, "jsonl" | "voice"), "Unknown file");
            let mut f = File::open(format!("{id}.{ext}"))?;
            f.seek(SeekFrom::Start(at))?;
            let most = if ext == "jsonl" {
                copy.log.saturating_sub(at)
            } else {
                u64::MAX
            };
            let mut data = Vec::new();
            f.take(most.min(BLOCK as u64)).read_to_end(&mut data)?;
            data
        };
        if data.is_empty() {
            break;
        }
        // Leave room for chat. What is left out here is asked for again.
        ensure!(tx.capacity() > 64, "Busy");
        let line =
            json!({"type":"standby","op":"block","file":ext,"n":n,"data":STANDARD.encode(data)});
        let _ = tx.try_send(Arc::new(line.to_string()));
    }
    Ok(())
}
// Adds messages that were written while two computers had different copies.
pub(super) fn merge(room: &Mutex<Room>, posts: &V) -> Result<usize> {
    let posts = posts.as_array().context("Invalid messages")?;
    let path = format!("{}.jsonl", admin::lock(room).id);
    let known = |line: &str| -> Option<String> {
        let p: V = serde_json::from_str(line).ok()?;
        (p["type"] == "post").then(|| admin::post_key(&p))
    };
    let wanted: HashSet<String> = posts.iter().map(admin::post_key).collect();
    let mut have = HashSet::new();
    if Path::new(&path).exists() {
        let mut reader = std::io::BufReader::new(File::open(&path)?);
        let mut line = Vec::new();
        while std::io::BufRead::read_until(&mut reader, 10, &mut line)? > 0 {
            if let Some(key) = std::str::from_utf8(&line).ok().and_then(known) {
                if wanted.contains(&key) {
                    have.insert(key);
                }
            }
            line.clear();
        }
    }
    let mut r = admin::lock(room);
    have.extend(r.posts.iter().map(admin::post_key));
    let mut added = 0;
    for p in posts {
        let key = admin::post_key(p);
        let sound = p["type"] == "post"
            && p["from"]
                .as_str()
                .is_some_and(|f| f.len() <= 36 && !f.is_empty())
            && Uuid::parse_str(field(p, "id")).is_ok_and(|id| p["id"] == id.to_string())
            && p["name"].as_str().is_some_and(|n| n.chars().count() <= 32)
            && p["text"]
                .as_str()
                .is_some_and(|t| t.chars().count() <= 4000)
            && p["time"].is_u64()
            && r.meta["text"]
                .as_array()
                .is_some_and(|l| l.contains(&p["channel"]))
            && r.meta["changes"][&key]["deleted"] != true
            && r.admin["bans"].get(field(p, "from")).is_none()
            && p.to_string().len() < LONGEST;
        if !sound || !have.insert(key) {
            continue;
        }
        let mut p = p.clone();
        if let Some(p) = p.as_object_mut() {
            // Its votes stayed behind on the other computer.
            p.remove("poll");
            p.insert("late".into(), json!(true));
        }
        r.append(&p)?;
        let at = r
            .posts
            .partition_point(|o| o["time"].as_u64() <= p["time"].as_u64());
        r.posts.insert(at, p);
        added += 1;
    }
    while r.posts.len() > 500 {
        if let Some(old) = r.posts.pop_front() {
            r.retire(&old);
        }
    }
    if added > 0 {
        for uid in r.members.keys() {
            r.tell(
                uid,
                json!({"type":"history","posts":r.visible(r.rank_of(uid))}),
            );
        }
    }
    Ok(added)
}
// Merged messages were added at the end of the log, but belong between the others.
pub(super) fn sort(posts: &mut VecDeque<V>) {
    if posts.iter().any(|p| p["late"] == true) {
        posts.make_contiguous().sort_by_key(|p| p["time"].as_u64());
    }
}
