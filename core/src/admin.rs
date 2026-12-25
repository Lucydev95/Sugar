// Server management: admission, bans, invites, audit log, channel permissions and statistics.
use super::*;
use anyhow::{bail, Context};
use std::{
    borrow::Cow,
    collections::HashSet,
    path::Path,
    sync::{
        atomic::{AtomicU64, Ordering::Relaxed},
        MutexGuard,
    },
};

pub(super) const FULL: &str = "Room storage full or unavailable";
// The first four are small and copied at once for a backup.
const FILES: [&str; 6] = ["json", "social", "admin", "extra", "jsonl", "voice"];

#[derive(Default)]
pub(super) struct Traffic {
    pub(super) read: AtomicU64,
    pub(super) sent: AtomicU64,
}
impl Traffic {
    pub(super) fn add(&self, read: usize, sent: usize) {
        self.read.fetch_add(read as u64, Relaxed);
        self.sent.fetch_add(sent as u64, Relaxed);
    }
    fn totals(&self) -> (u64, u64) {
        (self.read.load(Relaxed), self.sent.load(Relaxed))
    }
}
struct Sample {
    at: Instant,
    traffic: (u64, u64),
    cpu: Option<f64>,
}
pub(super) struct Stats {
    started: Instant,
    pub(super) total: Arc<Traffic>,
    samples: VecDeque<Sample>,
}
impl Stats {
    pub(super) fn new() -> Self {
        let mut stats = Self {
            started: Instant::now(),
            total: Arc::default(),
            samples: VecDeque::new(),
        };
        stats.sample();
        stats
    }
    fn now(&self) -> Sample {
        Sample {
            at: Instant::now(),
            traffic: self.total.totals(),
            cpu: usage::cpu(),
        }
    }
    fn sample(&mut self) {
        self.samples.push_back(self.now());
        if self.samples.len() > 5 {
            self.samples.pop_front();
        }
    }
}
// Never let a panicking connection take the whole room down with it.
pub(super) fn lock(room: &Mutex<Room>) -> MutexGuard<'_, Room> {
    room.lock().unwrap_or_else(|e| e.into_inner())
}
pub(super) async fn sampler(room: Arc<Mutex<Room>>) {
    loop {
        tokio::time::sleep(Duration::from_secs(1)).await;
        let mut room = lock(&room);
        room.stats.sample();
        room.party_tick();
        room.extra_tick();
        room.presence_tick();
        room.hand_tick();
    }
}
pub(super) fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
pub(super) fn token() -> String {
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}
fn digest(secret: &str) -> String {
    format!("{:x}", Sha256::digest(secret.as_bytes()))
}
pub(super) fn rank(role: &str) -> u8 {
    match role {
        "Reader" => 0,
        "Moderator" => 2,
        "Owner" => 3,
        _ => 1,
    }
}
fn level(meta: &V, kind: &str, name: &str, action: &str) -> u8 {
    let default = if action == "send" { "Member" } else { "Reader" };
    rank(
        meta["perms"][format!("{kind}/{name}")][action]
            .as_str()
            .unwrap_or(default),
    )
}
fn has(meta: &V, kind: &str, name: &str) -> bool {
    names(meta, kind).any(|n| n == name)
}
fn names<'a>(meta: &'a V, kind: &str) -> impl Iterator<Item = &'a str> {
    meta[kind]
        .as_array()
        .into_iter()
        .flatten()
        .flat_map(|n| n.as_str())
}
pub(super) fn can_view(meta: &V, rank: u8, channel: &str) -> bool {
    has(meta, "text", channel) && rank >= level(meta, "text", channel, "view")
}
pub(super) fn can_send(meta: &V, rank: u8, channel: &str) -> bool {
    can_view(meta, rank, channel) && rank >= level(meta, "text", channel, "send")
}
pub(super) fn can_join(meta: &V, rank: u8, zone: &str) -> bool {
    has(meta, "voice", zone) && rank >= level(meta, "voice", zone, "join")
}
pub(super) fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 26
        && name
            .chars()
            .all(|c| c.is_alphanumeric() || "-_".contains(c))
}
// The normalised permission entry, or None if a level is not allowed for the channel kind.
fn permission(kind: &str, view: &str, send: &str) -> Option<V> {
    let known = |r| matches!(r, "Reader" | "Member" | "Moderator" | "Owner");
    if !known(send) {
        return None;
    }
    if kind == "voice" {
        return Some(json!({"join":send}));
    }
    if !known(view) || send == "Reader" {
        return None;
    }
    // Nobody can write where they cannot read.
    let send = if rank(view) > rank(send) { view } else { send };
    Some(json!({"view":view,"send":send}))
}
pub(super) fn template(t: &V) -> Result<V> {
    let mut meta = social::initial();
    if t.is_null() {
        return Ok(meta);
    }
    let obj = t.as_object().context("Invalid server template")?;
    ensure!(
        obj.keys()
            .all(|k| matches!(k.as_str(), "text" | "voice" | "perms" | "afk" | "music")),
        "Unknown server template setting"
    );
    for kind in ["text", "voice"] {
        if t[kind].is_null() {
            continue;
        }
        let list = t[kind].as_array().context("Invalid template channels")?;
        let mut seen = HashSet::new();
        ensure!(
            (1..=64).contains(&list.len())
                && list
                    .iter()
                    .all(|n| n.as_str().is_some_and(|n| valid_name(n) && seen.insert(n))),
            "Invalid template channels"
        );
        meta[kind] = t[kind].clone();
    }
    if !t["perms"].is_null() {
        for (key, p) in t["perms"].as_object().context("Invalid template roles")? {
            let (kind, name) = key.split_once('/').context("Invalid template roles")?;
            ensure!(
                matches!(kind, "text" | "voice") && has(&meta, kind, name),
                "Template roles name an unknown channel"
            );
            let allowed: &[&str] = if kind == "text" {
                &["view", "send"]
            } else {
                &["join"]
            };
            let entry = p.as_object().context("Invalid template roles")?;
            ensure!(
                entry
                    .iter()
                    .all(|(k, v)| allowed.contains(&k.as_str()) && v.is_string()),
                "Invalid template roles"
            );
            let get = |k, default| p[k].as_str().unwrap_or(default);
            let send = if kind == "text" {
                get("send", "Member")
            } else {
                get("join", "Reader")
            };
            meta["perms"][key] =
                permission(kind, get("view", "Reader"), send).context("Invalid template roles")?;
        }
    }
    if !t["music"].is_null() {
        for (zone, on) in t["music"].as_object().context("Invalid template music")? {
            ensure!(
                has(&meta, "voice", zone) && *on == true,
                "Invalid template music"
            );
            meta["music"][zone] = json!(true);
        }
    }
    let afk = &t["afk"];
    if !afk.is_null() && !afk.as_object().is_some_and(|a| a.is_empty()) {
        let zone = afk["zone"].as_str().unwrap_or("");
        let minutes = afk["minutes"].as_u64().unwrap_or(0);
        ensure!(
            has(&meta, "voice", zone) && (1..=120).contains(&minutes),
            "Invalid template AFK channel"
        );
        meta["afk"] = json!({"zone":zone,"minutes":minutes});
    }
    Ok(meta)
}
// Stored owners are only ever valid for the launch that granted them.
pub(super) fn grant_owner(meta: &mut V, _opts: &V) -> Result<()> {
    if let Some(roles) = meta["roles"].as_object_mut() {
        roles.retain(|_, r| r != "Owner");
    }
    #[cfg(feature = "headless")]
    if let Some(owner) = _opts["owner"].as_str().filter(|o| !o.is_empty()) {
        ensure!(
            owner.len() == 32 && owner.chars().all(|c| c.is_ascii_hexdigit()),
            "Invalid owner ID"
        );
        meta["roles"][owner.to_ascii_lowercase()] = json!("Owner");
    }
    Ok(())
}
pub(super) fn load(vault: &privacy::Vault, id: &str) -> Result<V> {
    let path = format!("{id}.admin");
    let mut admin = json!({"known":{},"bans":{},"invites":[],"audit":[]});
    if Path::new(&path).exists() {
        admin = serde_json::from_slice(&vault.open("admin", &fs::read(&path)?)?)?;
        ensure!(
            admin["known"].is_object()
                && admin["bans"].is_object()
                && admin["invites"].is_array()
                && admin["audit"].is_array(),
            "Damaged server administration file"
        );
    }
    // The relay address inside an internet invite does not survive a restart.
    if let Some(list) = admin["invites"].as_array_mut() {
        list.retain(|i| i["kind"] != "internet" || i["lasting"] == true);
    }
    Ok(admin)
}
fn truncate(path: &str, len: u64) -> Result<()> {
    // Append-only handles may not resize files on Windows.
    Ok(OpenOptions::new().write(true).open(path)?.set_len(len)?)
}
// Follows channel renames and removals while the log is read from newest to oldest.
#[derive(Default)]
pub(super) struct Trail(HashMap<String, Option<String>>);
impl Trail {
    pub(super) fn resolve(&self, name: &str) -> Option<String> {
        self.0
            .get(name)
            .cloned()
            .unwrap_or_else(|| Some(name.to_owned()))
    }
    pub(super) fn mark(&mut self, m: &V) -> bool {
        match m["type"].as_str() {
            Some("rename") => {
                let new = self.resolve(field(m, "to"));
                self.0.insert(field(m, "to").into(), None);
                self.0.insert(field(m, "from").into(), new);
            }
            Some("drop") => {
                self.0.insert(field(m, "channel").into(), None);
            }
            _ => return false,
        }
        true
    }
}
pub(super) fn history(
    log: &mut File,
    path: &str,
    vault: &privacy::Vault,
    meta: &V,
) -> Result<VecDeque<V>> {
    let size = log.metadata()?.len();
    let start = size.saturating_sub(24_000_000);
    log.seek(SeekFrom::Start(start))?;
    let mut bytes = Vec::new();
    log.read_to_end(&mut bytes)?;
    // A crash can leave half a line, or a marker whose channel list was never committed.
    let tail = |b: &[u8]| b.iter().rposition(|c| *c == 10).map_or(0, |i| i + 1);
    let cut = tail(&bytes);
    let decode =
        |line: &[u8]| -> Result<V> { Ok(serde_json::from_slice(&vault.open("post", line)?)?) };
    if cut < bytes.len() && (cut > 0 || start == 0) {
        if decode(&bytes[cut..]).is_ok() {
            log.write_all(b"\n")?;
            bytes.push(10);
        } else {
            truncate(path, start + cut as u64)?;
            bytes.truncate(cut);
        }
    }
    if let Some(body) = bytes.strip_suffix(b"\n") {
        let last = tail(body);
        if let Ok(m) = decode(&body[last..]) {
            if Trail::default().mark(&m) && m["op"] != meta["op"] {
                truncate(path, start + last as u64)?;
                bytes.truncate(last);
            }
        }
    }
    let mut posts = VecDeque::new();
    let mut trail = Trail::default();
    let mut edits: HashMap<String, V> = HashMap::new();
    let mut seen = 0;
    for line in bytes
        .split(|c| *c == 10)
        .skip(usize::from(start > 0))
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .filter(|s| !s.is_empty())
    {
        if seen >= 500 {
            break;
        }
        // The passphrase is already verified. A failed write can leave a damaged line behind.
        let Ok(mut post) = decode(line) else {
            eprintln!("Skipped a damaged message in the history");
            continue;
        };
        if trail.mark(&post) {
            continue;
        }
        // The latest text of a message that had left the recent history, see retire().
        if post["type"] == "edit" {
            edits.entry(post_key(&post)).or_insert(post);
            continue;
        }
        // Every message counts, also in deleted channels. Older ones have lost their edits.
        seen += 1;
        let Some(channel) = trail.resolve(field(&post, "channel")) else {
            continue;
        };
        if !has(meta, "text", &channel) {
            continue;
        }
        if meta["changes"][post_key(&post)]["deleted"] != true {
            post["channel"] = json!(channel);
            if let Some(edit) = edits.get(&post_key(&post)) {
                post["text"] = edit["text"].clone();
            }
            posts.push_front(post);
        }
    }
    handover::sort(&mut posts);
    Ok(posts)
}
pub(super) fn post_key(p: &V) -> String {
    format!("{}/{}", field(p, "from"), field(p, "id"))
}
pub(super) fn private(path: &str) -> Result<File> {
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    Ok(options.open(path)?)
}
fn stage(path: &str, data: &[u8]) -> Result<()> {
    let mut f = private(&format!("{path}.tmp"))?;
    f.write_all(data)?;
    // The configuration holds the server key, so it must never be lost to a power cut.
    if path.ends_with(".json") {
        f.sync_all()?;
    }
    Ok(())
}
pub(super) fn write(path: &str, data: &[u8]) -> Result<()> {
    stage(path, data)?;
    Ok(fs::rename(format!("{path}.tmp"), path)?)
}
pub(super) struct Actor {
    id: String,
    name: String,
}
fn audit(admin: &mut V, by: &Actor, action: &str, target: (&str, &str), detail: String) {
    if let Some(list) = admin["audit"].as_array_mut() {
        list.push(json!({"time":now(),"actor":by.id,"actorName":by.name,"action":action,"target":target.0,"targetName":target.1,"detail":detail}));
        let extra = list.len().saturating_sub(1000);
        list.drain(..extra);
    }
}
// Text channels that an activity entry names.
fn channels_in(e: &V) -> Vec<&str> {
    let mut found = Vec::new();
    if matches!(field(e, "action"), "message.delete" | "poll.close") {
        found.push(field(e, "detail"));
    } else if let Some(name) = field(e, "target").strip_prefix("text/") {
        found.push(name);
        if field(e, "action") == "channel.rename" {
            found.push(field(e, "detail"));
        }
    }
    found
}
#[derive(Default)]
pub(super) struct Next {
    meta: Option<V>,
    admin: Option<V>,
    config: Option<V>,
    moved: Option<Moved>,
    // Largest allowed metadata size in bytes.
    pub(super) limit: Option<usize>,
}
impl Next {
    pub(super) fn new(meta: Option<V>, admin: Option<V>) -> Self {
        Self {
            meta,
            admin,
            ..Default::default()
        }
    }
}
struct Moved {
    kind: String,
    from: String,
    to: Option<String>,
}
enum Pass {
    Secret,
    Known,
    Invite(usize),
}
impl Room {
    fn role_of(&self, uid: &str) -> &str {
        if self.members.contains_key(uid) {
            return self.role(uid);
        }
        if self.admin["known"][uid]["host"] == true {
            return "Owner";
        }
        self.meta["roles"][uid].as_str().unwrap_or("Member")
    }
    pub(super) fn rank_of(&self, uid: &str) -> u8 {
        rank(self.role_of(uid))
    }
    pub(super) fn tell(&self, uid: &str, m: V) {
        if let Some(p) = self.members.get(uid) {
            p.deliver(Arc::new(m.to_string()));
        }
    }
    pub(super) fn refuse(&self, uid: &str, why: &str) {
        self.tell(uid, json!({"type":"error","message":why}));
    }
    pub(super) fn actor(&self, uid: &str) -> Actor {
        Actor {
            id: uid.into(),
            name: field(&self.members[uid].user, "name").into(),
        }
    }
    pub(super) fn name_of(&self, uid: &str) -> String {
        let online = self.members.get(uid).map(|p| field(&p.user, "name"));
        online
            .or(self.admin["known"][uid]["name"].as_str())
            .or(self.admin["bans"][uid]["name"].as_str())
            .unwrap_or("")
            .into()
    }
    pub(super) fn is_member(&self, uid: &str) -> bool {
        self.members.contains_key(uid) || self.admin["known"].get(uid).is_some()
    }
    pub(super) fn audited(
        &self,
        uid: &str,
        action: &str,
        target: &str,
        name: &str,
        detail: &str,
    ) -> V {
        let mut next = self.admin.clone();
        let label = if name.is_empty() {
            self.name_of(target)
        } else {
            name.into()
        };
        let who = self.actor(uid);
        audit(&mut next, &who, action, (target, &label), detail.into());
        next
    }
    fn prune(&mut self) {
        let time = now();
        let live = |t: &V| t.as_u64().is_none_or(|t| t > time);
        if let Some(bans) = self.admin["bans"].as_object_mut() {
            bans.retain(|_, b| live(&b["until"]));
        }
        if let Some(list) = self.admin["invites"].as_array_mut() {
            list.retain(|i| live(&i["expires"]));
        }
    }

    // Storage
    pub(super) fn append(&self, m: &V) -> Result<u64> {
        let start = if self.torn.get() { "\n" } else { "" };
        let line = format!(
            "{start}{}\n",
            self.vault.seal("post", m.to_string().as_bytes())?
        );
        let before = self.log.metadata()?.len();
        if let Err(e) = (&self.log).write_all(line.as_bytes()) {
            if truncate(&format!("{}.jsonl", self.id), before).is_err() {
                self.torn.set(true);
            }
            return Err(e.into());
        }
        self.torn.set(false);
        Ok(before)
    }
    // All or nothing: every file is staged before the first one is replaced.
    fn commit(&mut self, next: &mut Next) -> Result<()> {
        let mut marker = match (&next.moved, &next.meta) {
            (Some(m), Some(_)) if m.kind == "text" => Some(match &m.to {
                Some(to) => json!({"type":"rename","from":m.from,"to":to}),
                None => json!({"type":"drop","channel":m.from}),
            }),
            _ => None,
        };
        if let (Some(marker), Some(meta)) = (&mut marker, &mut next.meta) {
            // Ties the marker to the channel list, see history().
            let op = id();
            marker["op"] = json!(op);
            meta["op"] = json!(op);
        }
        let limit = next.limit.unwrap_or(usize::MAX);
        let seal = |kind: &str, v: &V| -> Result<Vec<u8>> {
            let bytes = serde_json::to_vec(v)?;
            ensure!(kind != "social" || bytes.len() <= limit, FULL);
            Ok(match kind {
                "json" => bytes,
                _ => self.vault.seal(kind, &bytes)?.into_bytes(),
            })
        };
        let mut files = Vec::new();
        for (kind, new, old) in [
            ("json", &next.config, &self.config),
            ("social", &next.meta, &self.meta),
            ("admin", &next.admin, &self.admin),
        ] {
            if let Some(new) = new {
                let new = seal(kind, new)?;
                files.push((format!("{}.{kind}", self.id), new, kind, old));
            }
        }
        let clean = |files: &[(String, Vec<u8>, &str, &V)]| {
            for (path, ..) in files {
                let _ = fs::remove_file(format!("{path}.tmp"));
            }
        };
        for (path, data, ..) in &files {
            if let Err(e) = stage(path, data) {
                clean(&files);
                return Err(e);
            }
        }
        let mut length = None;
        if let Some(m) = &marker {
            match self.append(m) {
                Ok(before) => length = Some(before),
                Err(e) => {
                    clean(&files);
                    return Err(e);
                }
            }
        }
        for (n, (path, ..)) in files.iter().enumerate() {
            if let Err(e) = fs::rename(format!("{path}.tmp"), path) {
                for (path, _, kind, old) in &files[..n] {
                    let _ = seal(kind, old).and_then(|data| write(path, &data));
                }
                if let Some(length) = length {
                    let _ = truncate(&format!("{}.jsonl", self.id), length);
                }
                clean(&files);
                return Err(e.into());
            }
        }
        Ok(())
    }
    // Persist a change, then tell every member exactly the part they may see.
    pub(super) fn apply(&mut self, mut next: Next) -> Result<()> {
        self.commit(&mut next).map_err(|_| anyhow::anyhow!(FULL))?;
        if let Some(admin) = next.admin {
            self.admin = admin;
        }
        if let Some(config) = next.config {
            self.config = config;
            self.session_token = token();
            say(
                json!({"event":"links","secret":self.config["secret"],"sessionToken":self.session_token}),
            );
        }
        let Some(meta) = next.meta else {
            return Ok(());
        };
        let ranks: HashMap<String, u8> = self
            .members
            .keys()
            .map(|k| (k.clone(), self.rank_of(k)))
            .collect();
        let old = std::mem::replace(&mut self.meta, meta);
        let moved = next.moved.as_ref();
        if let Some(m) = moved {
            if m.kind == "text" {
                match &m.to {
                    Some(to) => {
                        for p in self.posts.iter_mut().filter(|p| p["channel"] == m.from) {
                            p["channel"] = json!(to);
                        }
                    }
                    None => self.posts.retain(|p| p["channel"] != m.from),
                }
            }
            let op = if m.to.is_some() { "rename" } else { "delete" };
            let line = Arc::new(
                json!({"type":"channels","op":op,"kind":m.kind,"from":m.from,"to":m.to})
                    .to_string(),
            );
            for (uid, p) in &self.members {
                if m.kind != "text" || can_view(&old, ranks[uid], &m.from) {
                    p.deliver(line.clone());
                }
            }
        }
        self.publish_social(&old);
        self.resync(&old, &ranks, moved);
        let moved = moved.map(|m| (m.kind.as_str(), m.from.as_str(), m.to.as_deref()));
        self.extra_synced(&old, moved);
        Ok(())
    }
    fn resync(&mut self, old: &V, ranks: &HashMap<String, u8>, moved: Option<&Moved>) {
        let mut zones = Vec::new();
        for (uid, p) in &self.members {
            let now = self.rank_of(uid);
            let changed = names(&self.meta, "text").any(|c| {
                let before = match moved {
                    Some(m) if m.kind == "text" && m.to.as_deref() == Some(c) => &m.from,
                    _ => c,
                };
                has(old, "text", before)
                    && can_view(old, ranks[uid], before) != can_view(&self.meta, now, c)
            });
            if changed {
                self.tell(uid, json!({"type":"history","posts":self.visible(now)}));
            }
            let Some(zone) = p.user["zone"].as_str() else {
                continue;
            };
            let active = p.user["voice"] == true;
            let target = match moved {
                Some(m) if m.kind == "voice" && m.from == zone => match &m.to {
                    Some(to) => Some(to.as_str()),
                    None => names(&self.meta, "voice").find(|z| can_join(&self.meta, now, z)),
                },
                _ if !active
                    || can_join(&self.meta, now, zone)
                    || self.parties.allows(uid, zone) =>
                {
                    continue
                }
                _ => None,
            };
            zones.push((uid.clone(), target.map(str::to_owned), active));
        }
        for (uid, zone, active) in &zones {
            self.put(uid, zone.as_deref(), *active);
        }
        if !zones.is_empty() {
            self.roster();
        }
    }
    // Move a member's voice presence; no zone means leaving voice.
    fn put(&mut self, uid: &str, zone: Option<&str>, active: bool) {
        if let Some(p) = self.members.get_mut(uid) {
            p.user["zone"] = json!(zone);
            p.user["voice"] = json!(active && zone.is_some());
        }
        if active {
            self.tell(uid, json!({"type":"moved","zone":zone}));
        }
    }
    pub(super) fn voice(&mut self, uid: &str, m: &V) {
        let zone = m["zone"].as_str().unwrap_or("Lounge");
        let active = m["active"] == true;
        let party = self.parties.allows(uid, zone);
        if self.hidden(uid) {
            if active {
                self.refuse(uid, "Choose another status before joining voice");
            }
            return;
        }
        if active && !party && !can_join(&self.meta, self.rank_of(uid), zone) {
            let spoke = self.members[uid].user["voice"] == true;
            self.refuse(uid, "You cannot join that voice channel");
            self.put(uid, None, true);
            if !spoke {
                return;
            }
        } else if let Some(p) = self.members.get_mut(uid) {
            // Leaving always works, even when the room is already gone.
            if party || has(&self.meta, "voice", zone) {
                p.user["zone"] = json!(zone);
            }
            p.user["voice"] = json!(active);
        }
        self.roster()
    }

    // Views
    fn unrestricted(&self, rank: u8) -> bool {
        names(&self.meta, "text").all(|c| can_view(&self.meta, rank, c))
    }
    pub(super) fn visible(&self, rank: u8) -> Vec<&V> {
        let open: HashSet<&str> = names(&self.meta, "text")
            .filter(|c| can_view(&self.meta, rank, c))
            .collect();
        self.posts
            .iter()
            .filter(|p| open.contains(field(p, "channel")))
            .collect()
    }
    pub(super) fn view(&self, rank: u8) -> Cow<'_, V> {
        if self.unrestricted(rank) {
            return Cow::Borrowed(&self.meta);
        }
        let open: HashSet<&str> = names(&self.meta, "text")
            .filter(|c| can_view(&self.meta, rank, c))
            .collect();
        let visible: HashSet<String> = self.visible(rank).into_iter().map(post_key).collect();
        let mut out = serde_json::Map::new();
        for (key, val) in self.meta.as_object().into_iter().flatten() {
            let part = match key.as_str() {
                "text" => json!(names(&self.meta, "text")
                    .filter(|c| open.contains(c))
                    .collect::<Vec<_>>()),
                "perms" => val
                    .as_object()
                    .into_iter()
                    .flatten()
                    .filter(|(k, _)| k.strip_prefix("text/").is_none_or(|c| open.contains(c)))
                    .map(|(k, v)| (k.clone(), v.clone()))
                    .collect(),
                "changes" => val
                    .as_object()
                    .into_iter()
                    .flatten()
                    .filter_map(|(k, c)| {
                        let shown = visible.contains(k)
                            || c["snapshot"]["channel"]
                                .as_str()
                                .is_some_and(|c| open.contains(c));
                        if shown {
                            Some((k.clone(), c.clone()))
                        } else if c["deleted"] == true {
                            Some((k.clone(), json!({"deleted":true})))
                        } else {
                            None
                        }
                    })
                    .collect(),
                _ => val.clone(),
            };
            out.insert(key.clone(), part);
        }
        Cow::Owned(V::Object(out))
    }
    fn publish_social(&self, old: &V) {
        // One serialisation per role, and a single one while nothing is restricted.
        let mut cache: [[Option<Arc<String>>; 3]; 4] = Default::default();
        // Artwork can be megabytes, so a reaction must not send it all again.
        let slim = |meta: &V| -> V {
            meta.as_object()
                .into_iter()
                .flatten()
                .filter(|(k, v)| {
                    !matches!(k.as_str(), "assets" | "icon" | "background") || old[*k] != **v
                })
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect()
        };
        for (uid, p) in &self.members {
            let rank = self.rank_of(uid);
            let slot = if self.unrestricted(rank) { 3 } else { rank };
            let line = cache[slot as usize][usize::from(p.slim) + usize::from(p.delta)]
                .get_or_insert_with(|| {
                    let meta = self.view(slot);
                    let meta = if p.slim {
                        let mut meta = slim(&meta);
                        if p.delta && meta["assets"].is_object() {
                            meta["assetChanges"] = emoji::changes(&old["assets"], &meta["assets"]);
                            meta.as_object_mut().map(|m| m.remove("assets"));
                        }
                        Cow::Owned(meta)
                    } else {
                        meta
                    };
                    Arc::new(json!({"type":"social","meta":meta}).to_string())
                });
            p.deliver(line.clone());
        }
    }

    // Admission
    fn pass(&self, secret: &str, local: bool, uid: Option<&str>) -> Option<Pass> {
        if !secret.is_empty()
            && (self.config["secret"] == secret || (local && self.session_token == secret))
        {
            return Some(Pass::Secret);
        }
        if uid.is_some_and(|u| self.admin["known"].get(u).is_some()) {
            return Some(Pass::Known);
        }
        let (hash, time) = (digest(secret), now());
        let list = self.admin["invites"].as_array()?;
        list.iter()
            .position(|i| {
                let max = i["max"].as_u64().unwrap_or(1);
                i["hash"] == hash
                    && i["expires"].as_u64().is_none_or(|t| t > time)
                    && (max == 0 || i["uses"].as_u64().is_some_and(|n| n < max))
            })
            .map(Pass::Invite)
    }
    pub(super) fn credential(&self, hello: &V, local: bool, uid: Option<&str>) -> bool {
        self.pass(field(hello, "secret"), local, uid).is_some()
    }
    // Final decision under the lock. Some(message) means the member is banned.
    pub(super) fn admit(
        &mut self,
        hello: &V,
        uid: &str,
        persistent: bool,
        local: bool,
        host: bool,
    ) -> Result<Option<V>> {
        self.prune();
        let pass = self
            .pass(field(hello, "secret"), local, persistent.then_some(uid))
            .context("invalid invite")?;
        if !host && self.meta["roles"][uid] != "Owner" {
            if let Some(b) = self.admin["bans"].get(uid) {
                return Ok(Some(
                    json!({"type":"banned","reason":b["reason"],"until":b["until"]}),
                ));
            }
        }
        let mut next = self.admin.clone();
        let name = field(hello, "name");
        let mut via = "Main invite link".to_owned();
        if let Pass::Invite(n) = pass {
            let invite = &mut next["invites"][n];
            invite["uses"] = json!(invite["uses"].as_u64().unwrap_or(0) + 1);
            via = format!("Invite {}", field(invite, "label"));
        }
        if persistent {
            let first = next["known"][uid]["first"].as_u64();
            if first.is_none() {
                let who = Actor {
                    id: uid.into(),
                    name: name.into(),
                };
                let via = via.trim_end().to_owned();
                audit(&mut next, &who, "member.join", (uid, name), via);
            }
            let entry = json!({"name":name,"first":first.unwrap_or_else(now),"last":now()});
            next["known"][uid] = entry;
            if host {
                // Only one profile hosts. The one from a previous computer loses its rank.
                for (_, other) in next["known"].as_object_mut().into_iter().flatten() {
                    if let Some(o) = other.as_object_mut() {
                        o.remove("host");
                    }
                }
                next["known"][uid]["host"] = json!(true);
            }
            self.evict(&mut next, uid);
        }
        let mut change = Next::new(None, Some(next));
        if self.commit(&mut change).is_ok() {
            self.admin = change.admin.unwrap_or_default();
        } else {
            // An uncounted invite use must not let anybody in.
            ensure!(!matches!(pass, Pass::Invite(_)), FULL);
        }
        Ok(None)
    }
    fn evict(&self, admin: &mut V, keep: &str) {
        let Some(known) = admin["known"].as_object_mut() else {
            return;
        };
        while known.len() > 2000 {
            let oldest = known
                .iter()
                .filter(|(k, _)| k.as_str() != keep && !self.members.contains_key(*k))
                .min_by_key(|(_, v)| v["last"].as_u64())
                .map(|(k, _)| k.clone());
            match oldest {
                Some(k) => known.remove(&k),
                None => break,
            };
        }
    }
    // Clean up after a connection, unless its member was kicked or has a newer session.
    pub(super) fn leave(&mut self, uid: &str, session: u64) {
        if self.members.get(uid).is_none_or(|p| p.session != session) {
            return;
        }
        let hidden = self.hidden(uid);
        self.members.remove(uid);
        self.leave_party(uid, true);
        self.hand_left(uid, hidden);
        if self.admin["known"].get(uid).is_some() && !self.handover.gone {
            let mut next = self.admin.clone();
            next["known"][uid]["last"] = json!(now());
            let mut change = Next::new(None, Some(next));
            if self.commit(&mut change).is_ok() {
                self.admin = change.admin.unwrap_or_default();
            }
        }
        self.show(uid, hidden);
    }

    // Management requests
    pub(super) fn manage(&mut self, uid: &str, m: &V) {
        match self.request(uid, m) {
            Ok(()) => self.send_admin(uid),
            Err(e) => self.refuse(uid, &e.to_string()),
        }
    }
    pub(super) fn send_admin(&mut self, uid: &str) {
        if self.members.contains_key(uid) && self.rank_of(uid) >= 2 {
            let state = self.state(self.rank_of(uid));
            self.tell(uid, state);
        }
    }
    fn reset(&self, next: &mut V, by: &Actor) -> V {
        next["invites"] = json!([]);
        audit(next, by, "links.reset", ("", ""), String::new());
        let mut config = self.config.clone();
        config["secret"] = json!(token());
        config
    }
    fn request(&mut self, uid: &str, m: &V) -> Result<()> {
        let mine = self.rank_of(uid);
        let owner = mine == 3;
        let action = field(m, "type");
        ensure!(mine >= 2, "Only moderators can manage this server");
        ensure!(
            owner || !matches!(action, "resetLinks" | "perms" | "afk"),
            "Only the owner can do that"
        );
        self.prune();
        let key = field(m, "key");
        let kind = field(m, "kind");
        let by = self.actor(uid);
        let mut admin = self.admin.clone();
        let mut next = Next::default();
        match action {
            "admin" => return Ok(()),
            "kick" | "ban" => {
                let reason = field(m, "reason");
                ensure!(
                    reason.chars().count() <= 200,
                    "Reasons can have up to 200 characters"
                );
                ensure!(self.is_member(key), "That member no longer exists");
                ensure!(key != uid, "You cannot remove yourself");
                ensure!(
                    !self.is_hosting(key),
                    "Their computer is hosting this server right now"
                );
                ensure!(
                    self.rank_of(key) < mine,
                    "You cannot remove a member with that role"
                );
                let helped = handover::drop_helper(&mut admin, key);
                let name = self.name_of(key);
                let mut bye = json!({"type":"kicked","reason":reason});
                let mut detail = reason.to_owned();
                if action == "ban" {
                    let seconds = m["seconds"]
                        .as_u64()
                        .filter(|s| *s == 0 || (60..=31_536_000).contains(s))
                        .context("Choose a ban between one minute and one year")?;
                    let time = now();
                    let until = (seconds > 0).then_some(time + seconds * 1000);
                    admin["bans"][key] = json!({"name":name,"by":uid,"byName":by.name,"reason":reason,"time":time,"until":until});
                    bye["banned"] = json!(true);
                    bye["until"] = json!(until);
                    detail = match until {
                        Some(_) => format!("{seconds} s"),
                        None => "Permanent".into(),
                    };
                    if !reason.is_empty() {
                        detail += &format!(": {reason}");
                    }
                }
                if let Some(known) = admin["known"].as_object_mut() {
                    known.remove(key);
                }
                // Nobody returns as a moderator. Readers stay readers.
                if self.meta["roles"][key] == "Moderator" {
                    let mut meta = self.meta.clone();
                    if let Some(roles) = meta["roles"].as_object_mut() {
                        roles.remove(key);
                    }
                    next.meta = Some(meta);
                }
                audit(&mut admin, &by, action, (key, &name), detail);
                if action == "ban" && owner && m["reset"] == true {
                    next.config = Some(self.reset(&mut admin, &by));
                }
                next.admin = Some(admin);
                self.apply(next)?;
                if let Some(p) = self.members.remove(key) {
                    let _ = p.bye.send(Some(bye.to_string()));
                    self.leave_party(key, false);
                    self.show(key, p.hidden());
                    self.hand_left(key, p.hidden());
                }
                if helped {
                    self.hand_publish();
                }
                return Ok(());
            }
            "unban" => {
                let name = field(&admin["bans"][key], "name").to_owned();
                let bans = admin["bans"].as_object_mut().context(FULL)?;
                ensure!(bans.remove(key).is_some(), "That ban no longer exists");
                audit(&mut admin, &by, "unban", (key, &name), String::new());
            }
            "revokeInvite" => {
                let list = admin["invites"].as_array_mut().context(FULL)?;
                let n = list
                    .iter()
                    .position(|i| i["id"] == key)
                    .context("That invite no longer exists")?;
                let gone = list.remove(n);
                let target = (key, field(&gone, "label"));
                audit(&mut admin, &by, "invite.revoke", target, String::new());
            }
            "resetLinks" => next.config = Some(self.reset(&mut admin, &by)),
            _ => {
                let mut meta = self.meta.clone();
                let kind = if action == "afk" { "voice" } else { kind };
                ensure!(matches!(kind, "text" | "voice"), "Unknown channel type");
                let to = field(m, "value");
                // Hidden channels do not exist as far as their outsiders are concerned.
                let exists = if kind == "text" {
                    can_view(&meta, mine, key)
                } else {
                    has(&meta, kind, key) || (action == "afk" && key.is_empty())
                };
                ensure!(exists, "That channel no longer exists");
                let path = format!("{kind}/{key}");
                let mut target = path.clone();
                let mut detail = String::new();
                let log = match action {
                    "renameChannel" => {
                        ensure!(
                            valid_name(to),
                            "Channel names use up to 26 letters, numbers, dashes or underscores"
                        );
                        ensure!(!has(&meta, kind, to), "That channel name is not available");
                        for n in meta[kind].as_array_mut().into_iter().flatten() {
                            if *n == key {
                                *n = json!(to);
                            }
                        }
                        if let Some(p) = meta["perms"].as_object_mut().and_then(|p| p.remove(&path))
                        {
                            meta["perms"][format!("{kind}/{to}")] = p;
                        }
                        if kind == "voice" {
                            if let Some(map) = meta["music"].as_object_mut() {
                                if let Some(on) = map.remove(key) {
                                    map.insert(to.into(), on);
                                }
                            }
                        }
                        if kind == "voice" && meta["afk"]["zone"] == key {
                            meta["afk"]["zone"] = json!(to);
                        }
                        if kind == "text" {
                            for c in meta["changes"].as_object_mut().into_iter().flatten() {
                                if c.1["snapshot"]["channel"] == key {
                                    c.1["snapshot"]["channel"] = json!(to);
                                }
                            }
                        }
                        detail = to.into();
                        "channel.rename"
                    }
                    "deleteChannel" => {
                        let list = meta[kind].as_array_mut().context(FULL)?;
                        ensure!(list.len() > 1, "The last channel cannot be deleted");
                        list.retain(|n| n != key);
                        if let Some(p) = meta["perms"].as_object_mut() {
                            p.remove(&path);
                        }
                        if kind == "voice" {
                            if let Some(map) = meta["music"].as_object_mut() {
                                map.remove(key);
                            }
                        }
                        if kind == "voice" && meta["afk"]["zone"] == key {
                            meta.as_object_mut().context(FULL)?.remove("afk");
                        }
                        if kind == "text" {
                            let gone: HashSet<String> = self
                                .posts
                                .iter()
                                .filter(|p| p["channel"] == key)
                                .map(post_key)
                                .collect();
                            if let Some(changes) = meta["changes"].as_object_mut() {
                                changes.retain(|k, c| {
                                    !gone.contains(k) && c["snapshot"]["channel"] != key
                                });
                            }
                        }
                        "channel.delete"
                    }
                    "perms" => {
                        let p = permission(kind, field(m, "view"), field(m, "send"))
                            .context("Choose a valid role for this channel")?;
                        detail = match p["join"].as_str() {
                            Some(join) => format!("join {join}"),
                            None => {
                                format!("view {}, send {}", field(&p, "view"), field(&p, "send"))
                            }
                        };
                        meta["perms"][&path] = p;
                        "perms"
                    }
                    "afk" => {
                        if key.is_empty() {
                            meta.as_object_mut().context(FULL)?.remove("afk");
                            target = String::new();
                            detail = "Off".into();
                        } else {
                            let minutes = m["value"]
                                .as_u64()
                                .filter(|n| (1..=120).contains(n))
                                .context("Choose between 1 and 120 minutes")?;
                            meta["afk"] = json!({"zone":key,"minutes":minutes});
                            detail = format!("{minutes} min");
                        }
                        "afk"
                    }
                    _ => bail!("Unknown request"),
                };
                audit(&mut admin, &by, log, (&target, key), detail);
                // Once the old name is gone, permissions can no longer tell that it was hidden.
                if kind == "text"
                    && matches!(action, "renameChannel" | "deleteChannel")
                    && !can_view(&self.meta, 2, key)
                {
                    for e in admin["audit"].as_array_mut().into_iter().flatten() {
                        if channels_in(e).contains(&key) {
                            e["private"] = json!(true);
                        }
                    }
                }
                if matches!(action, "renameChannel" | "deleteChannel") {
                    next.moved = Some(Moved {
                        kind: kind.into(),
                        from: key.into(),
                        to: (action == "renameChannel").then(|| to.into()),
                    });
                }
                next.meta = Some(meta);
            }
        }
        next.admin = Some(admin);
        self.apply(next)
    }
    fn state(&mut self, rank: u8) -> V {
        self.prune();
        let time = now();
        let list = |v: &V, count: usize| -> Vec<V> {
            let all = v.as_array().into_iter().flatten();
            all.rev().take(count).cloned().collect()
        };
        let bans: Vec<V> = self.admin["bans"]
            .as_object()
            .into_iter()
            .flatten()
            .map(|(k, b)| {
                let mut b = b.clone();
                b["id"] = json!(k);
                b
            })
            .collect();
        let mut invites = list(&self.admin["invites"], usize::MAX);
        for i in &mut invites {
            if let Some(i) = i.as_object_mut() {
                i.remove("hash");
            }
        }
        invites.reverse();
        // Moderators do not learn about text channels that are hidden from them.
        let hidden = |e: &V| {
            e["private"] == true
                || channels_in(e)
                    .iter()
                    .any(|c| has(&self.meta, "text", c) && !can_view(&self.meta, rank, c))
        };
        let audit: Vec<V> = self.admin["audit"]
            .as_array()
            .into_iter()
            .flatten()
            .rev()
            .filter(|e| rank == 3 || !hidden(e))
            .take(200)
            .cloned()
            .map(|mut e| {
                if let Some(e) = e.as_object_mut() {
                    e.remove("private");
                }
                e
            })
            .collect();
        let mut members = Vec::new();
        for (k, v) in self.admin["known"].as_object().into_iter().flatten() {
            members.push(json!({"id":k,"name":v["name"],"first":v["first"],"last":v["last"],"online":self.members.contains_key(k),"invisible":self.hidden(k),"role":self.role_of(k)}));
        }
        let mut peers = Vec::new();
        for (k, p) in &self.members {
            let (read, sent) = p.traffic.totals();
            let name = &p.user["name"];
            peers.push(json!({"id":k,"name":name,"since":p.since,"bytesIn":read,"bytesOut":sent}));
            if self.admin["known"].get(k).is_none() {
                members.push(json!({"id":k,"name":name,"first":p.since,"last":time,"online":true,"invisible":p.hidden(),"role":self.role_of(k)}));
            }
        }
        let current = self.stats.now();
        let base = self.stats.samples.front();
        let span = base.map_or(1., |b| (current.at - b.at).as_secs_f64().max(0.5));
        let first = base.map_or(current.traffic, |b| b.traffic);
        let rate = |a: u64, b: u64| (a.saturating_sub(b) as f64 / span).round() as u64;
        let cpu = match (current.cpu, base.and_then(|b| b.cpu)) {
            (Some(a), Some(b)) => Some(((a - b).max(0.) / span * 1000.).round() / 10.),
            _ => None,
        };
        let storage: u64 = FILES
            .iter()
            .flat_map(|ext| fs::metadata(format!("{}.{ext}", self.id)))
            .map(|m| m.len())
            .sum();
        json!({"type":"admin","bans":bans,"invites":invites,"audit":audit,"members":members,
            "stats":{"uptime":self.stats.started.elapsed().as_secs(),"connected":self.members.len(),
                "bytesIn":current.traffic.0,"bytesOut":current.traffic.1,
                "rateIn":rate(current.traffic.0,first.0),"rateOut":rate(current.traffic.1,first.1),
                "memory":usage::memory(),"cpu":cpu,"storage":storage,"peers":peers}})
    }

    // Host commands
    fn ticket(&mut self, cmd: &V) -> Result<V> {
        let number = |key: &str, max: u64| cmd[key].as_u64().filter(|n| *n <= max);
        let text = |key: &str| match &cmd[key] {
            V::Null => Some(""),
            v => v.as_str().map(str::trim),
        };
        let seconds = number("seconds", 604_800).context("Invalid invite lifetime")?;
        let max = if cmd["uses"].is_null() {
            0
        } else {
            number("uses", 1000).context("Invalid number of invite uses")?
        };
        let label = text("label")
            .filter(|l| l.chars().count() <= 40)
            .context("Invite labels can have up to 40 characters")?;
        let kind = match text("kind") {
            Some("") | Some("direct") => "direct",
            Some("internet") => "internet",
            _ => bail!("Invalid invite type"),
        };
        self.prune();
        let mut admin = self.admin.clone();
        let list = admin["invites"].as_array_mut().context(FULL)?;
        if list.len() >= 1000 {
            // Used up invites are only kept for display.
            list.retain(|i| i["max"] == 0 || i["uses"].as_u64() < i["max"].as_u64());
        }
        ensure!(list.len() < 1000, "Too many invites. Revoke some first");
        let (token, key, time) = (token(), id(), now());
        list.push(
            json!({"id":key,"hash":digest(&token),"label":label,"kind":kind,"created":time,
            "expires":(seconds > 0).then_some(time + seconds * 1000),"max":max,"uses":0}),
        );
        // The address in this link stays the same when the server moves or restarts.
        if cmd["lasting"] == true && handover::in_use(&admin) {
            if let Some(i) = admin["invites"].as_array_mut().and_then(|l| l.last_mut()) {
                i["lasting"] = json!(true);
            }
        }
        let host = Actor {
            id: "host".into(),
            name: "Host".into(),
        };
        let detail = format!("{kind}, max uses {max}, lifetime {seconds} s");
        audit(&mut admin, &host, "invite.create", (&key, label), detail);
        self.apply(Next::new(None, Some(admin)))?;
        Ok(json!({"ticket":token,"id":key}))
    }
}
// Copies the room as it was at one instant while only briefly holding it.
fn snapshot(room: &Mutex<Room>) -> Result<V> {
    let dir = format!(".snap-{}", id());
    let copy = || -> Result<()> {
        let (name, length) = {
            let room = lock(room);
            for ext in &FILES[..4] {
                let file = format!("{}.{ext}", room.id);
                if Path::new(&file).exists() {
                    private(&format!("{dir}/{file}"))?.write_all(&fs::read(&file)?)?;
                }
            }
            (format!("{}.jsonl", room.id), room.log.metadata()?.len())
        };
        // The log only grows beyond this point, so the rest needs no lock.
        let mut out = private(&format!("{dir}/{name}"))?;
        let copied = std::io::copy(&mut File::open(&name)?.take(length), &mut out)?;
        ensure!(copied == length, "Incomplete copy");
        voice_notes::copy(room, format!("{dir}/{}", name.replace(".jsonl", ".voice")))
    };
    let mut builder = fs::DirBuilder::new();
    #[cfg(unix)]
    std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
    if builder.create(&dir).is_err() || copy().is_err() {
        let _ = fs::remove_dir_all(&dir);
        bail!("Could not copy the server files");
    }
    Ok(json!({"snapshot":dir}))
}
pub(super) fn say(m: V) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{m}").and_then(|_| out.flush());
}
// Exactly one answer for every line the host writes, whatever it contains.
pub(super) async fn command(room: &Arc<Mutex<Room>>, line: &[u8]) {
    let result = match serde_json::from_slice::<V>(line) {
        Err(_) => Err(anyhow::anyhow!("Invalid command")),
        Ok(cmd) => match field(&cmd, "type") {
            "ticket" => lock(room).ticket(&cmd),
            "handover" if field(&cmd, "op") == "merge" => {
                let room = room.clone();
                tokio::task::spawn_blocking(move || handover::merge(&room, &cmd["posts"]))
                    .await
                    .unwrap_or_else(|_| Err(anyhow::anyhow!(FULL)))
                    .map(|n| json!({"added":n}))
            }
            "handover" => lock(room).hand_command(&cmd),
            "snapshot" => {
                let room = room.clone();
                tokio::task::spawn_blocking(move || snapshot(&room))
                    .await
                    .unwrap_or_else(|_| Err(anyhow::anyhow!("Could not copy the server files")))
            }
            _ => Err(anyhow::anyhow!("Unknown command")),
        },
    };
    say(result.unwrap_or_else(|e| json!({"error":e.to_string()})));
}

// Resource use of this process: resident bytes, and processor seconds since it started.
#[cfg(target_os = "linux")]
mod usage {
    pub fn memory() -> Option<u64> {
        let text = std::fs::read_to_string("/proc/self/status").ok()?;
        let line = text.lines().find_map(|l| l.strip_prefix("VmRSS:"))?;
        Some(line.split_whitespace().next()?.parse::<u64>().ok()? * 1024)
    }
    pub fn cpu() -> Option<f64> {
        let text = std::fs::read_to_string("/proc/self/stat").ok()?;
        let mut parts = text.rsplit_once(')')?.1.split_whitespace().skip(11);
        let user: f64 = parts.next()?.parse().ok()?;
        let system: f64 = parts.next()?.parse().ok()?;
        // Linux always reports these in hundredths of a second.
        Some((user + system) / 100.)
    }
}
#[cfg(windows)]
mod usage {
    #[repr(C)]
    #[derive(Default)]
    struct Memory {
        size: u32,
        faults: u32,
        peak: usize,
        working: usize,
        other: [usize; 6],
    }
    #[repr(C)]
    #[derive(Default)]
    struct Time {
        low: u32,
        high: u32,
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> isize;
        fn K32GetProcessMemoryInfo(process: isize, out: *mut Memory, size: u32) -> i32;
        fn GetProcessTimes(
            process: isize,
            created: *mut Time,
            exited: *mut Time,
            kernel: *mut Time,
            user: *mut Time,
        ) -> i32;
    }
    pub fn memory() -> Option<u64> {
        let size = std::mem::size_of::<Memory>() as u32;
        let mut m = Memory {
            size,
            ..Default::default()
        };
        let ok = unsafe { K32GetProcessMemoryInfo(GetCurrentProcess(), &mut m, size) };
        (ok != 0).then_some(m.working as u64)
    }
    pub fn cpu() -> Option<f64> {
        let mut t: [Time; 4] = Default::default();
        let [created, exited, kernel, user] = &mut t;
        let ok = unsafe { GetProcessTimes(GetCurrentProcess(), created, exited, kernel, user) };
        let seconds = |t: &Time| ((t.high as u64) << 32 | t.low as u64) as f64 / 1e7;
        (ok != 0).then(|| seconds(&t[2]) + seconds(&t[3]))
    }
}
#[cfg(target_os = "macos")]
mod usage {
    #[repr(C)]
    #[derive(Default)]
    struct Time {
        seconds: i64,
        micros: i32,
    }
    // struct rusage
    #[repr(C)]
    #[derive(Default)]
    struct Used {
        user: Time,
        system: Time,
        other: [i64; 14],
    }
    // struct rusage_info_v0
    #[repr(C)]
    #[derive(Default)]
    struct Info {
        uuid: [u8; 16],
        other: [u64; 6],
        resident: u64,
        rest: [u64; 3],
    }
    extern "C" {
        fn getrusage(who: i32, out: *mut Used) -> i32;
        fn proc_pid_rusage(pid: i32, kind: i32, out: *mut Info) -> i32;
    }
    pub fn memory() -> Option<u64> {
        let mut info = Info::default();
        let ok = unsafe { proc_pid_rusage(std::process::id() as i32, 0, &mut info) };
        (ok == 0).then_some(info.resident)
    }
    pub fn cpu() -> Option<f64> {
        let mut used = Used::default();
        let ok = unsafe { getrusage(0, &mut used) };
        let seconds = |t: &Time| t.seconds as f64 + t.micros as f64 / 1e6;
        (ok == 0).then(|| seconds(&used.user) + seconds(&used.system))
    }
}
#[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
mod usage {
    pub fn memory() -> Option<u64> {
        None
    }
    pub fn cpu() -> Option<f64> {
        None
    }
}
