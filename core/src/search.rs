// Search and reading through the whole history. The log is read from newest to oldest in short
// slices, outside the room lock and the async threads, and the client asks for the next slice.
use super::*;
use admin::Trail;
use std::{
    collections::HashSet,
    io::BufRead,
    sync::{
        atomic::{AtomicU64, Ordering::Relaxed},
        Weak,
    },
};

// One request never keeps a processor core busy for longer than this.
const SLICE: Duration = Duration::from_millis(700);
const CHUNK: u64 = 256 * 1024;
const PAGE: usize = 25;
const AROUND: usize = 12;
const BYTES: usize = 900_000;
// Reading time a connection may use in a row, and how fast it returns.
const CREDIT: f64 = 20.;
const REFILL: f64 = 0.2;

fn contains(hay: &[u8], needle: &[u8]) -> bool {
    hay.windows(needle.len()).any(|w| w == needle)
}
fn cursor(v: &V) -> Option<u64> {
    v.as_u64()
}
// Announcements to everyone, which only moderators and the owner can make.
pub(super) fn calls_all(text: &str) -> bool {
    let text = text.to_lowercase();
    let word = |c: char| c.is_alphanumeric() || c == '_';
    ["@everyone", "@here"].iter().any(|tag| {
        text.match_indices(tag).any(|(i, _)| {
            !text[..i].chars().next_back().is_some_and(word)
                && !text[i + tag.len()..].chars().next().is_some_and(word)
        })
    })
}

// Lines of the log from a position back to its start.
struct Back<'a> {
    file: &'a File,
    start: u64,
    buf: Vec<u8>,
    done: bool,
}
impl<'a> Back<'a> {
    fn new(mut file: &'a File, end: u64) -> Result<Self> {
        let mut last = [0];
        let mut start = end;
        if end > 0 {
            file.seek(SeekFrom::Start(end - 1))?;
            file.read_exact(&mut last)?;
            start -= u64::from(last[0] == 10);
        }
        Ok(Self {
            file,
            start,
            buf: Vec::new(),
            done: end == 0,
        })
    }
    fn next(&mut self) -> Result<Option<(u64, Vec<u8>)>> {
        loop {
            if let Some(i) = self.buf.iter().rposition(|c| *c == 10) {
                let line = self.buf.split_off(i + 1);
                self.buf.pop();
                return Ok(Some((self.start + i as u64 + 1, line)));
            }
            if self.start == 0 {
                let last = std::mem::replace(&mut self.done, true);
                return Ok((!last).then(|| (0, std::mem::take(&mut self.buf))));
            }
            let size = self.start.min(CHUNK);
            self.start -= size;
            let mut more = vec![0; size as usize];
            self.file.seek(SeekFrom::Start(self.start))?;
            self.file.read_exact(&mut more)?;
            more.append(&mut self.buf);
            self.buf = more;
        }
    }
}

// Where edits, channel renames and removals are, for the part of the log between two positions.
#[derive(Default)]
struct Index {
    low: u64,
    high: u64,
    edits: HashMap<String, u64>,
    marks: VecDeque<(u64, V)>,
}
impl Index {
    fn trail(&self, from: u64) -> Trail {
        let mut trail = Trail::default();
        for (_, m) in self.marks.iter().rev().take_while(|(at, _)| *at >= from) {
            trail.mark(m);
        }
        trail
    }
    fn is_mark(m: &V) -> bool {
        matches!(field(m, "type"), "rename" | "drop")
    }
}
// What a member may read at this moment.
struct View {
    end: u64,
    open: HashSet<String>,
    changes: HashMap<String, Option<String>>,
}
// Changes that make a finished answer wrong.
#[derive(PartialEq)]
struct Rules(u8, V, V, V);

struct Query {
    terms: Vec<String>,
    channel: String,
    from: String,
    after: u64,
    before: u64,
    link: bool,
}
impl Query {
    fn parse(m: &V) -> Result<Self> {
        let list = m["terms"].as_array().map_or(&[][..], Vec::as_slice);
        ensure!(list.len() <= 8, "Use at most 8 search words");
        let mut terms = Vec::new();
        for t in list {
            let t = t.as_str().unwrap_or("").to_lowercase();
            ensure!(
                !t.is_empty() && t.chars().count() <= 100,
                "Invalid search words"
            );
            terms.push(t);
        }
        Ok(Self {
            terms,
            channel: field(m, "channel").into(),
            from: field(m, "from").into(),
            after: m["after"].as_u64().unwrap_or(0),
            before: m["before"].as_u64().unwrap_or(u64::MAX),
            link: m["link"] == true,
        })
    }
    fn matches(&self, p: &V) -> bool {
        let text = field(p, "text");
        if self.link && !text.contains("https://") && !text.contains("http://") {
            return false;
        }
        if self.terms.is_empty() {
            return true;
        }
        let hay = format!("#{} {} {text}", field(p, "channel"), field(p, "name")).to_lowercase();
        self.terms.iter().all(|t| hay.contains(t.as_str()))
    }
}

pub(super) struct Finder {
    path: String,
    vault: Arc<privacy::Vault>,
    // One search at a time, so members cannot slow down the host's computer together.
    gate: tokio::sync::Semaphore,
    index: Mutex<Index>,
}
// The waiting request of one connection. A newer one replaces it and stops the running one.
pub(super) struct Desk {
    slot: Mutex<Slot>,
    latest: AtomicU64,
}
struct Slot {
    next: Option<V>,
    busy: bool,
    credit: f64,
    since: Instant,
}
impl Desk {
    pub(super) fn new() -> Arc<Self> {
        Arc::new(Self {
            slot: Mutex::new(Slot {
                next: None,
                busy: false,
                credit: CREDIT,
                since: Instant::now(),
            }),
            latest: AtomicU64::new(0),
        })
    }
    fn slot(&self) -> std::sync::MutexGuard<'_, Slot> {
        self.slot.lock().unwrap_or_else(|e| e.into_inner())
    }
    // The remaining reading time after spending some.
    fn spend(&self, seconds: f64) -> f64 {
        let mut s = self.slot();
        s.credit = (s.credit + s.since.elapsed().as_secs_f64() * REFILL).min(CREDIT) - seconds;
        s.since = Instant::now();
        s.credit
    }
}
type Found = Option<(u64, V)>;
struct Job<'a> {
    finder: &'a Finder,
    file: File,
    view: &'a View,
    deadline: Instant,
    stop: &'a dyn Fn() -> bool,
    ticks: u32,
}
impl Finder {
    pub(super) fn new(id: &str, vault: Arc<privacy::Vault>) -> Arc<Self> {
        Arc::new(Self {
            path: format!("{id}.jsonl"),
            vault,
            gate: tokio::sync::Semaphore::new(1),
            index: Mutex::default(),
        })
    }
    fn clear(&self, line: &[u8]) -> Option<Vec<u8>> {
        (!line.is_empty())
            .then(|| self.vault.open("post", line).ok())
            .flatten()
    }
    fn decode(&self, line: &[u8]) -> Option<V> {
        serde_json::from_slice(&self.clear(line)?).ok()
    }
    fn run(&self, view: &View, m: &V, stop: &dyn Fn() -> bool) -> Result<V> {
        let mut index = self.index.lock().unwrap_or_else(|e| e.into_inner());
        let mut job = Job {
            finder: self,
            file: File::open(&self.path)?,
            view,
            deadline: Instant::now() + SLICE,
            stop,
            ticks: 0,
        };
        if index.high == 0 {
            index.low = view.end;
            index.high = view.end;
        }
        // Nothing found yet, but the next request continues where this one paused.
        let ready = job.catch_up(&mut index)?;
        match field(m, "type") {
            "search" => {
                let from = cursor(&m["cursor"]).unwrap_or(view.end).min(view.end);
                if !ready || !job.cover(&mut index, from)? {
                    return Ok(json!({"posts":[],"cursor":from}));
                }
                job.search(&mut index, &Query::parse(m)?, from)
            }
            _ => {
                let place = ["at", "before", "after", "seek"]
                    .iter()
                    .find_map(|k| cursor(&m[k]));
                let place = place.unwrap_or(view.end).min(view.end);
                if !ready || !job.cover(&mut index, place)? {
                    return Ok(json!({"wait":true}));
                }
                job.context(&mut index, m)
            }
        }
    }
}
impl Job<'_> {
    fn tick(&mut self) -> bool {
        self.ticks += 1;
        self.ticks & 31 == 0 && (Instant::now() > self.deadline || (self.stop)())
    }
    // Learn about lines written since the last search.
    fn catch_up(&mut self, index: &mut Index) -> Result<bool> {
        let mut at = index.high;
        if at >= self.view.end {
            return Ok(true);
        }
        let mut file = self.file.try_clone()?;
        file.seek(SeekFrom::Start(at))?;
        let mut reader = std::io::BufReader::new(file.take(self.view.end - at));
        let mut line = Vec::new();
        while reader.read_until(10, &mut line)? > 0 {
            let size = line.len() as u64;
            if line.last() == Some(&10) {
                line.pop();
            }
            if let Some(clear) = self.finder.clear(&line) {
                if !contains(&clear, br#""type":"post""#) {
                    if let Ok(m) = serde_json::from_slice::<V>(&clear) {
                        if Index::is_mark(&m) {
                            index.marks.push_back((at, m));
                        } else if m["type"] == "edit" {
                            index.edits.insert(admin::post_key(&m), at);
                        }
                    }
                }
            }
            line.clear();
            at += size;
            index.high = at;
            if self.tick() {
                return Ok(false);
            }
        }
        Ok(true)
    }
    // Remember what an older line does to the messages before it.
    fn learn(index: &mut Index, at: u64, m: Option<&V>) {
        if at >= index.low {
            return;
        }
        index.low = at;
        let Some(m) = m else { return };
        if Index::is_mark(m) {
            index.marks.push_front((at, m.clone()));
        } else if m["type"] == "edit" {
            index.edits.entry(admin::post_key(m)).or_insert(at);
        }
    }
    fn cover(&mut self, index: &mut Index, from: u64) -> Result<bool> {
        if index.low <= from {
            return Ok(true);
        }
        let file = self.file.try_clone()?;
        let mut lines = Back::new(&file, index.low)?;
        while index.low > from {
            let Some((at, line)) = lines.next()? else {
                break;
            };
            let m = self.finder.decode(&line);
            Self::learn(index, at, m.as_ref());
            if self.tick() {
                return Ok(false);
            }
        }
        Ok(true)
    }
    fn line_at(&self, at: u64) -> Result<Option<V>> {
        let mut file = self.file.try_clone()?;
        file.seek(SeekFrom::Start(at))?;
        let mut line = Vec::new();
        let limit = self.view.end.saturating_sub(at);
        std::io::BufReader::new(file.take(limit)).read_until(10, &mut line)?;
        Ok(self
            .finder
            .decode(line.strip_suffix(b"\n").unwrap_or(&line)))
    }
    // The message as it reads today, or None if this member may not see it.
    fn shape(&self, index: &Index, trail: &Trail, at: u64, mut post: V) -> Result<Option<V>> {
        if post["type"] != "post" {
            return Ok(None);
        }
        let Some(channel) = trail.resolve(field(&post, "channel")) else {
            return Ok(None);
        };
        if !self.view.open.contains(&channel) {
            return Ok(None);
        }
        let key = admin::post_key(&post);
        match self.view.changes.get(&key) {
            Some(None) => return Ok(None),
            Some(Some(text)) => {
                post["text"] = json!(text);
                post["edited"] = json!(true);
            }
            None => {
                if let Some(place) = index.edits.get(&key) {
                    let Some(edit) = self.line_at(*place)? else {
                        return Ok(None);
                    };
                    post["text"] = edit["text"].clone();
                    post["edited"] = json!(true);
                }
            }
        }
        post["channel"] = json!(channel);
        post["at"] = json!(at);
        Ok(Some(post))
    }
    fn search(&mut self, index: &mut Index, q: &Query, from: u64) -> Result<V> {
        let mut trail = index.trail(from);
        let file = self.file.try_clone()?;
        let mut lines = Back::new(&file, from)?;
        let (mut posts, mut bytes) = (Vec::new(), 0);
        let (mut next, mut reach) = (Some(from), None);
        while let Some((at, line)) = lines.next()? {
            let m = self.finder.decode(&line);
            Self::learn(index, at, m.as_ref());
            next = Some(at);
            if let Some(m) = m.filter(|m| !trail.mark(m)) {
                let time = m["time"].as_u64().unwrap_or(0);
                // Clocks can change, so allow a day before giving up on older messages.
                if time > 0 && time + 86_400_000 < q.after {
                    next = None;
                    break;
                }
                let wanted = (q.after..q.before).contains(&time)
                    && (q.from.is_empty() || q.from == field(&m, "from"));
                let shown = if wanted {
                    self.shape(index, &trail, at, m)?
                } else {
                    None
                };
                if let Some(p) = shown {
                    reach = Some(time);
                    if (q.channel.is_empty() || q.channel == field(&p, "channel")) && q.matches(&p)
                    {
                        bytes += field(&p, "text").len();
                        posts.push(brief(&p));
                    }
                }
            }
            if posts.len() >= PAGE || bytes > BYTES || self.tick() {
                break;
            }
        }
        if next == Some(0) {
            next = None;
        }
        Ok(json!({"posts":posts,"cursor":next,"reach":reach}))
    }
    fn context(&mut self, index: &mut Index, m: &V) -> Result<V> {
        let channel = field(m, "channel");
        if let Some(from) = cursor(&m["before"]) {
            let (posts, older) = self.older(index, channel, from.min(self.view.end), PAGE)?;
            return Ok(json!({"posts":posts,"older":older}));
        }
        if let Some(from) = cursor(&m["after"]) {
            let (posts, newer) = self.newer(index, channel, from.min(self.view.end), PAGE)?;
            return Ok(json!({"posts":posts,"newer":newer}));
        }
        let same = |p: &V| p["id"] == m["id"] && p["from"] == m["from"] && p["type"] == "post";
        let mut found = None;
        if let Some(at) = cursor(&m["at"]).filter(|at| *at < self.view.end) {
            found = self.line_at(at)?.filter(same).map(|p| (at, p));
        }
        if found.is_none() {
            let from = cursor(&m["seek"])
                .unwrap_or(self.view.end)
                .min(self.view.end);
            let (hit, paused) = self.seek(index, from, &same)?;
            if paused.is_some() {
                return Ok(json!({"seek":paused}));
            }
            found = hit;
        }
        let Some((at, post)) = found else {
            return Ok(json!({"gone":true}));
        };
        let trail = index.trail(at);
        let Some(post) = self.shape(index, &trail, at, post)? else {
            return Ok(json!({"gone":true}));
        };
        let channel = field(&post, "channel").to_owned();
        let (mut posts, older) = self.older(index, &channel, at, AROUND)?;
        self.deadline = Instant::now() + SLICE;
        // The message itself comes first in the newer part.
        let (rest, newer) = self.newer(index, &channel, at, AROUND + 1)?;
        posts.extend(rest);
        Ok(json!({"posts":posts,"older":older,"newer":newer,"channel":channel}))
    }
    fn seek(
        &mut self,
        index: &mut Index,
        from: u64,
        same: &dyn Fn(&V) -> bool,
    ) -> Result<(Found, Option<u64>)> {
        let file = self.file.try_clone()?;
        let mut lines = Back::new(&file, from)?;
        while let Some((at, line)) = lines.next()? {
            let m = self.finder.decode(&line);
            Self::learn(index, at, m.as_ref());
            if let Some(m) = m.filter(|m| same(m)) {
                return Ok((Some((at, m)), None));
            }
            if self.tick() && at > 0 {
                return Ok((None, Some(at)));
            }
        }
        Ok((None, None))
    }
    fn older(
        &mut self,
        index: &mut Index,
        channel: &str,
        from: u64,
        count: usize,
    ) -> Result<(VecDeque<V>, Option<u64>)> {
        let mut trail = index.trail(from);
        let file = self.file.try_clone()?;
        let mut lines = Back::new(&file, from)?;
        let (mut posts, mut bytes) = (VecDeque::new(), 0);
        while let Some((at, line)) = lines.next()? {
            let m = self.finder.decode(&line);
            Self::learn(index, at, m.as_ref());
            if let Some(m) = m.filter(|m| !trail.mark(m)) {
                let p = self.shape(index, &trail, at, m)?;
                if let Some(p) = p.filter(|p| p["channel"] == channel) {
                    bytes += line.len();
                    posts.push_front(p);
                }
            }
            if posts.len() >= count || bytes > BYTES || self.tick() {
                return Ok((posts, (at > 0).then_some(at)));
            }
        }
        Ok((posts, None))
    }
    fn newer(
        &mut self,
        index: &Index,
        channel: &str,
        from: u64,
        count: usize,
    ) -> Result<(Vec<V>, Option<u64>)> {
        let mut trail = index.trail(from);
        let mut file = self.file.try_clone()?;
        file.seek(SeekFrom::Start(from))?;
        let mut reader = std::io::BufReader::new(file.take(self.view.end - from));
        let (mut posts, mut bytes, mut at) = (Vec::new(), 0, from);
        let mut line = Vec::new();
        while reader.read_until(10, &mut line)? > 0 {
            let place = at;
            at += line.len() as u64;
            bytes += line.len();
            let m = self
                .finder
                .decode(line.strip_suffix(b"\n").unwrap_or(&line));
            line.clear();
            let mut hit = false;
            if let Some(m) = m {
                if Index::is_mark(&m) {
                    trail = index.trail(at);
                } else if let Some(p) = self
                    .shape(index, &trail, place, m)?
                    .filter(|p| p["channel"] == channel)
                {
                    posts.push(p);
                    hit = true;
                }
            }
            if !hit {
                bytes -= (at - place) as usize;
            }
            if posts.len() >= count || bytes > BYTES || self.tick() {
                return Ok((posts, (at < self.view.end).then_some(at)));
            }
        }
        Ok((posts, None))
    }
}
// Search results leave out attachments.
fn brief(p: &V) -> V {
    let mut out = serde_json::Map::new();
    for key in [
        "from", "id", "name", "channel", "text", "time", "edited", "at", "all",
    ] {
        if !p[key].is_null() {
            out.insert(key.into(), p[key].clone());
        }
    }
    V::Object(out)
}

impl Room {
    // An edit lives in the room data while the message is recent. Before that forgets it, the log
    // must know the new text, or old messages would show what was edited away.
    pub(super) fn retire(&mut self, old: &V) {
        let key = admin::post_key(old);
        let change = &self.meta["changes"][&key];
        if change["pinned"] == true {
            return;
        }
        if let Some(text) = change["edited"].as_str() {
            let line = json!({"type":"edit","from":old["from"],"id":old["id"],"text":text});
            if self.append(&line).is_err() {
                return;
            }
        }
        if let Some(all) = self.meta["changes"].as_object_mut() {
            all.remove(&key);
        }
    }
    fn rules(&self, uid: &str) -> Rules {
        let m = &self.meta;
        Rules(
            self.rank_of(uid),
            m["text"].clone(),
            m["perms"].clone(),
            m["op"].clone(),
        )
    }
    fn reading(&self, uid: &str) -> Result<View> {
        let rank = self.rank_of(uid);
        let names = self.meta["text"].as_array().into_iter().flatten();
        let changes = self.meta["changes"].as_object().into_iter().flatten();
        Ok(View {
            end: self.log.metadata()?.len(),
            open: names
                .filter_map(V::as_str)
                .filter(|c| admin::can_view(&self.meta, rank, c))
                .map(str::to_owned)
                .collect(),
            changes: changes
                .filter(|(_, c)| c["deleted"] == true || c["edited"].is_string())
                .map(|(k, c)| {
                    let text = c["edited"].as_str().filter(|_| c["deleted"] != true);
                    (k.clone(), text.map(str::to_owned))
                })
                .collect(),
        })
    }
    // Changes made while the log was being read also apply.
    fn refresh(&self, posts: &mut V) {
        let Some(list) = posts.as_array_mut() else {
            return;
        };
        let changes = &self.meta["changes"];
        list.retain(|p| changes[admin::post_key(p)]["deleted"] != true);
        for p in list {
            if let Some(text) = changes[admin::post_key(p)]["edited"].as_str() {
                p["text"] = json!(text);
                p["edited"] = json!(true);
            }
        }
    }
}
// Called without the room lock, straight from the connection.
pub(super) fn request(room: &Arc<Mutex<Room>>, uid: &str, session: u64, m: V) {
    let desk = {
        let r = admin::lock(room);
        match r.members.get(uid) {
            Some(p) if p.session == session => p.desk.clone(),
            _ => return,
        }
    };
    let mut slot = desk.slot();
    slot.next = Some(m);
    desk.latest.fetch_add(1, Relaxed);
    if !std::mem::replace(&mut slot.busy, true) {
        drop(slot);
        tokio::spawn(work(room.clone(), uid.to_owned(), session, desk));
    }
}
async fn work(room: Arc<Mutex<Room>>, uid: String, session: u64, desk: Arc<Desk>) {
    let mut sent = Weak::<String>::new();
    let finder = admin::lock(&room).finder.clone();
    loop {
        // A member who does not read the answers gets no more of them.
        while sent.strong_count() > 0 {
            tokio::time::sleep(Duration::from_millis(15)).await;
        }
        while desk.spend(0.) < 1. {
            tokio::time::sleep(Duration::from_secs(5)).await;
        }
        let Ok(permit) = finder.gate.acquire().await else {
            return;
        };
        let (m, turn) = {
            let mut slot = desk.slot();
            let Some(m) = slot.next.take() else {
                slot.busy = false;
                return;
            };
            (m, desk.latest.load(Relaxed))
        };
        let answer = loop {
            let (view, rules) = {
                let r = admin::lock(&room);
                if r.members.get(&uid).is_none_or(|p| p.session != session) {
                    return;
                }
                match r.reading(&uid) {
                    Ok(view) => (view, r.rules(&uid)),
                    Err(_) => return,
                }
            };
            let (finder, input) = (finder.clone(), m.clone());
            let own = desk.clone();
            let began = Instant::now();
            let result = tokio::task::spawn_blocking(move || {
                finder.run(&view, &input, &|| own.latest.load(Relaxed) != turn)
            })
            .await;
            desk.spend(began.elapsed().as_secs_f64());
            let mut out = match result {
                Ok(Ok(out)) => out,
                Ok(Err(e)) => json!({"error":e.to_string()}),
                Err(_) => json!({"error":"The search failed"}),
            };
            out["type"] = m["type"].clone();
            out["seq"] = m["seq"].clone();
            let r = admin::lock(&room);
            let Some(p) = r.members.get(&uid).filter(|p| p.session == session) else {
                return;
            };
            if r.rules(&uid) != rules {
                continue;
            }
            if desk.latest.load(Relaxed) != turn {
                break None;
            }
            if out["posts"].is_array() {
                r.refresh(&mut out["posts"]);
            }
            break Some((p.tx.clone(), Arc::new(out.to_string())));
        };
        drop(permit);
        let Some((tx, line)) = answer else {
            continue;
        };
        // Leave room for live messages.
        while tx.capacity() < 128 && !tx.is_closed() {
            tokio::time::sleep(Duration::from_millis(15)).await;
        }
        sent = Arc::downgrade(&line);
        let _ = tx.try_send(line);
    }
}
