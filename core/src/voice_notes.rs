// Voice messages. The audio lives in <room>.voice, away from the chat log, and only a
// worker thread touches that file, so a slow disk never holds up the room.
use super::*;
use base64::{engine::general_purpose::STANDARD, Engine};
use std::{
    path::Path,
    sync::{
        atomic::{AtomicUsize, Ordering::SeqCst},
        mpsc as jobs, Weak,
    },
};

const LARGEST: usize = 2_500_000;
const PART: usize = 48_000;
// Each record: a mark, the length of its audio, a header of fixed size, the audio in parts.
const LIVE: &[u8; 4] = b"SVN1";
const GONE: &[u8; 4] = b"SVNX";
const HEADER: usize = 256;
const START: u64 = 12;

#[derive(Clone)]
pub(super) struct Note {
    pub(super) key: String,
    pub(super) channel: String,
}
struct Upload {
    id: String,
    // The checked chat message and its voice details.
    chat: V,
    voice: V,
    size: usize,
    next: u64,
    data: Vec<u8>,
    last: Instant,
}
struct Saving {
    uid: String,
    chat: V,
    voice: V,
    data: Vec<u8>,
}
enum Job {
    Save(Box<Saving>),
    Read {
        id: String,
        part: u64,
        tx: mpsc::Sender<Arc<String>>,
        busy: Arc<AtomicUsize>,
    },
    Remove(Vec<String>),
    Move(String, String),
    Copy(String, jobs::Sender<bool>),
}
pub(super) struct Notes {
    index: HashMap<String, Note>,
    uploads: HashMap<String, Upload>,
    recent: HashMap<String, VecDeque<Instant>>,
    reading: HashMap<String, Arc<AtomicUsize>>,
    store: Option<Store>,
    jobs: Option<jobs::Sender<Job>>,
}
impl Notes {
    pub(super) fn load(
        vault: Arc<privacy::Vault>,
        id: &str,
        meta: &V,
        posts: &VecDeque<V>,
    ) -> Self {
        let mut index = HashMap::new();
        let store = match Store::open(vault, format!("{id}.voice"), &mut index) {
            Ok(mut store) => {
                // Finish what a crash interrupted: deleted posts and renamed channels.
                for p in extra::known(meta, posts) {
                    if let Some(n) = index.get_mut(field(&p["voice"], "id")) {
                        n.channel = field(p, "channel").into();
                    }
                }
                index.retain(|id, n| {
                    let keep = meta["changes"][&n.key]["deleted"] != true;
                    if !keep {
                        store.remove(id);
                    }
                    keep
                });
                Some(store)
            }
            Err(e) => {
                eprintln!("Voice messages are unavailable: {e}");
                None
            }
        };
        Self {
            index,
            uploads: HashMap::new(),
            recent: HashMap::new(),
            reading: HashMap::new(),
            store,
            jobs: None,
        }
    }
    pub(super) fn ready(&self) -> bool {
        self.jobs.is_some()
    }
    pub(super) fn start(&mut self, room: Weak<Mutex<Room>>) {
        let Some(store) = self.store.take() else {
            return;
        };
        let (tx, rx) = jobs::channel();
        let work = std::thread::Builder::new().name("voice".into());
        if work.spawn(move || worker(store, rx, room)).is_ok() {
            self.jobs = Some(tx);
        }
    }
    fn send(&self, job: Job) {
        if let Some(jobs) = &self.jobs {
            let _ = jobs.send(job);
        }
    }
}
fn worker(mut store: Store, rx: jobs::Receiver<Job>, room: Weak<Mutex<Room>>) {
    while let Ok(job) = rx.recv() {
        match job {
            Job::Save(s) => {
                let id = id();
                let note = Note {
                    key: format!("{}/{}", s.uid, field(&s.chat, "id")),
                    channel: field(&s.chat, "channel").into(),
                };
                let saved = store.add(&id, &note, &s.data);
                let dropped = store.fit();
                let Some(room) = room.upgrade() else { break };
                let mut room = admin::lock(&room);
                room.note_dropped(&dropped);
                room.note_saved(*s, saved.is_ok().then_some((id, note)));
            }
            Job::Read { id, part, tx, busy } => {
                let answer = match store.read(&id, part) {
                    Ok((data, parts)) => {
                        json!({"type":"note","op":"data","id":id,"part":part,"parts":parts,"data":STANDARD.encode(data)})
                    }
                    Err(_) => json!({"type":"note","op":"gone","ids":[id]}),
                };
                // Leave room for chat. The member asks again for a part that was left out.
                if tx.capacity() > 48 {
                    let _ = tx.try_send(Arc::new(answer.to_string()));
                }
                busy.fetch_sub(1, SeqCst);
            }
            Job::Remove(ids) => ids.iter().for_each(|id| store.remove(id)),
            Job::Move(from, to) => store.rename(&from, &to),
            Job::Copy(to, done) => {
                let ok = !Path::new(&store.path).exists() || fs::copy(&store.path, to).is_ok();
                let _ = done.send(ok);
            }
        }
    }
}
// Adds the audio to a snapshot folder. Deletions wait for their turn, so the copy is whole.
pub(super) fn copy(room: &Mutex<Room>, to: String) -> Result<()> {
    let (tx, rx) = jobs::channel();
    {
        let room = admin::lock(room);
        if !room.extra.notes.ready() {
            return Ok(());
        }
        room.extra.notes.send(Job::Copy(to, tx));
    }
    ensure!(rx.recv().unwrap_or(false), "Incomplete copy");
    Ok(())
}

struct Entry {
    id: String,
    note: Note,
    at: u64,
    size: u64,
}
struct Store {
    vault: Arc<privacy::Vault>,
    path: String,
    // Oldest first, as in the file.
    list: Vec<Entry>,
    end: u64,
    limit: u64,
}
impl Store {
    fn open(
        vault: Arc<privacy::Vault>,
        path: String,
        index: &mut HashMap<String, Note>,
    ) -> Result<Self> {
        // Tests use a small limit.
        let limit = std::env::var("RALLY_VOICE_BYTES")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(200_000_000);
        let mut store = Self {
            vault,
            path,
            list: Vec::new(),
            end: 0,
            limit,
        };
        let _ = fs::remove_file(format!("{}.tmp", store.path));
        if !Path::new(&store.path).exists() {
            return Ok(store);
        }
        let mut f = store.file()?;
        let total = f.metadata()?.len();
        while store.end < total {
            let mut start = [0; START as usize];
            f.seek(SeekFrom::Start(store.end))?;
            let whole = f.read_exact(&mut start).is_ok();
            let size = u64::from_be_bytes(start[4..].try_into()?);
            let mark = &start[..4];
            let known = mark == LIVE || mark == GONE;
            let next = store
                .end
                .saturating_add(store.head() + START)
                .saturating_add(size);
            if !whole || !known || next > total {
                // A crash can leave half a recording at the end.
                f.set_len(store.end)?;
                break;
            }
            if mark == LIVE {
                let mut head = vec![0; store.head() as usize];
                f.read_exact(&mut head)?;
                if let Ok(h) = store.header(&head) {
                    let note = Note {
                        key: field(&h, "key").into(),
                        channel: field(&h, "channel").into(),
                    };
                    let id = field(&h, "id").to_owned();
                    index.insert(id.clone(), note.clone());
                    store.list.push(Entry {
                        id,
                        note,
                        at: store.end,
                        size,
                    });
                }
            }
            store.end = next;
        }
        Ok(store)
    }
    fn file(&self) -> Result<File> {
        let mut options = OpenOptions::new();
        options.read(true).write(true).create(true).truncate(false);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        Ok(options.open(&self.path)?)
    }
    fn head(&self) -> u64 {
        (HEADER + self.vault.overhead()) as u64
    }
    fn header(&self, sealed: &[u8]) -> Result<V> {
        Ok(serde_json::from_slice(
            &self.vault.open_raw("voice", sealed)?,
        )?)
    }
    fn seal_header(&self, id: &str, note: &Note) -> Result<Vec<u8>> {
        let mut head = json!({"id":id,"key":note.key,"channel":note.channel}).to_string();
        ensure!(head.len() <= HEADER, "Voice message details are too long");
        // Always the same size, so that a rename can replace it.
        head += &" ".repeat(HEADER - head.len());
        self.vault.seal_raw("voice", head.as_bytes())
    }
    fn add(&mut self, id: &str, note: &Note, data: &[u8]) -> Result<()> {
        let mut out = vec![0; START as usize];
        out.extend(self.seal_header(id, note)?);
        for (n, part) in data.chunks(PART).enumerate() {
            out.extend(self.vault.seal_raw(&format!("voice/{id}/{n}"), part)?);
        }
        let size = out.len() as u64 - START - self.head();
        out[..4].copy_from_slice(LIVE);
        out[4..START as usize].copy_from_slice(&size.to_be_bytes());
        let mut f = self.file()?;
        f.seek(SeekFrom::Start(self.end))?;
        if let Err(e) = f.write_all(&out) {
            let _ = f.set_len(self.end);
            return Err(e.into());
        }
        self.list.push(Entry {
            id: id.into(),
            note: note.clone(),
            at: self.end,
            size,
        });
        self.end += out.len() as u64;
        Ok(())
    }
    fn read(&self, id: &str, part: u64) -> Result<(Vec<u8>, u64)> {
        let e = self.list.iter().find(|e| e.id == id);
        let e = e.ok_or_else(|| anyhow::anyhow!("Unknown voice message"))?;
        let step = (PART + self.vault.overhead()) as u64;
        let parts = e.size.div_ceil(step);
        ensure!(part < parts, "Unknown part");
        let mut data = vec![0; step.min(e.size - part * step) as usize];
        let mut f = File::open(&self.path)?;
        f.seek(SeekFrom::Start(e.at + START + self.head() + part * step))?;
        f.read_exact(&mut data)?;
        let clear = self.vault.open_raw(&format!("voice/{id}/{part}"), &data)?;
        Ok((clear, parts))
    }
    fn length(&self, e: &Entry) -> u64 {
        START + self.head() + e.size
    }
    // Wipes the sound itself at once. The space is reclaimed later.
    fn remove(&mut self, id: &str) {
        let Some(n) = self.list.iter().position(|e| e.id == id) else {
            return;
        };
        let e = self.list.remove(n);
        let wipe = || -> Result<()> {
            let mut f = self.file()?;
            f.seek(SeekFrom::Start(e.at))?;
            f.write_all(GONE)?;
            f.seek(SeekFrom::Start(e.at + START))?;
            f.write_all(&vec![0; (self.head() + e.size) as usize])?;
            Ok(())
        };
        if let Err(e) = wipe() {
            eprintln!("A voice message could not be erased: {e}");
        }
        let live: u64 = self.list.iter().map(|e| self.length(e)).sum();
        let dead = self.end - live;
        if live == 0 || (dead > 8_000_000 && dead > live / 4) {
            self.compact();
        }
    }
    // Drops the oldest recordings once the room is over its limit.
    fn fit(&mut self) -> Vec<String> {
        let mut live: u64 = self.list.iter().map(|e| self.length(e)).sum();
        let mut dropped = Vec::new();
        if live > self.limit {
            // Free a tenth more, so that this does not happen for every new message.
            while live > self.limit / 10 * 9 && self.list.len() > 1 {
                let id = self.list[0].id.clone();
                live -= self.length(&self.list[0]);
                self.remove(&id);
                dropped.push(id);
            }
        }
        if self.end > self.limit {
            self.compact();
        }
        dropped
    }
    fn compact(&mut self) {
        let tmp = format!("{}.tmp", self.path);
        let pack = || -> Result<(Vec<u64>, u64)> {
            let mut from = File::open(&self.path)?;
            let mut to = admin::private(&tmp)?;
            let (mut places, mut end) = (Vec::new(), 0);
            for e in &self.list {
                from.seek(SeekFrom::Start(e.at))?;
                let size = self.length(e);
                let copied = std::io::copy(&mut (&mut from).take(size), &mut to)?;
                ensure!(copied == size, "Incomplete copy");
                places.push(end);
                end += size;
            }
            to.sync_all()?;
            drop((from, to));
            fs::rename(&tmp, &self.path)?;
            Ok((places, end))
        };
        match pack() {
            Ok((places, end)) => {
                for (e, at) in self.list.iter_mut().zip(places) {
                    e.at = at;
                }
                self.end = end;
            }
            Err(_) => {
                let _ = fs::remove_file(&tmp);
            }
        }
    }
    fn rename(&mut self, from: &str, to: &str) {
        for n in 0..self.list.len() {
            if self.list[n].note.channel != from {
                continue;
            }
            self.list[n].note.channel = to.into();
            let e = &self.list[n];
            let write = || -> Result<()> {
                let head = self.seal_header(&e.id, &e.note)?;
                let mut f = self.file()?;
                f.seek(SeekFrom::Start(e.at + START))?;
                Ok(f.write_all(&head)?)
            };
            if let Err(e) = write() {
                eprintln!("A voice message kept its old channel: {e}");
            }
        }
    }
}

impl Room {
    pub(super) fn note(&mut self, uid: &str, m: &V) {
        if !self.extra.notes.ready() {
            return;
        }
        match field(m, "op") {
            "start" => {
                if let Err(e) = self.start_note(uid, m) {
                    self.note_failed(uid, field(m, "id"), &e.to_string());
                }
            }
            "part" => self.note_part(uid, m),
            "cancel" => {
                self.extra.notes.uploads.remove(uid);
            }
            "get" => self.read_note(uid, field(m, "id"), m["part"].as_u64().unwrap_or(0)),
            _ => {}
        }
    }
    fn note_failed(&self, uid: &str, id: &str, why: &str) {
        let id: String = id.chars().take(36).collect();
        self.tell(
            uid,
            json!({"type":"note","op":"failed","id":id,"message":why}),
        );
    }
    fn start_note(&mut self, uid: &str, m: &V) -> Result<()> {
        let (id, channel) = (field(m, "id"), field(m, "channel"));
        ensure!(
            admin::can_send(&self.meta, self.rank_of(uid), channel),
            "Your role can't post in this channel"
        );
        let size = m["bytes"].as_u64().unwrap_or(0) as usize;
        let seconds = m["seconds"].as_f64().unwrap_or(0.);
        ensure!(
            (1..=LARGEST).contains(&size) && (0.1..=302.).contains(&seconds),
            "Voice messages can be up to 5 minutes long"
        );
        let peaks = m["peaks"].as_array();
        let peaks = peaks.filter(|p| {
            (1..=64).contains(&p.len()) && p.iter().all(|n| n.as_u64().is_some_and(|n| n <= 100))
        });
        ensure!(
            peaks.is_some() && Uuid::parse_str(id).is_ok_and(|u| id == u.to_string()),
            "That voice message is damaged"
        );
        ensure!(
            !self.taken(uid, id),
            "That voice message was already posted"
        );
        let notes = &mut self.extra.notes;
        notes.uploads.remove(uid);
        ensure!(
            notes.uploads.len() < 16,
            "Too many voice messages are being sent. Try again in a moment"
        );
        let recent = notes.recent.entry(uid.into()).or_default();
        recent.retain(|t| t.elapsed() < Duration::from_secs(600));
        ensure!(
            recent.len() < 40,
            "You sent a lot of voice messages. Wait a few minutes"
        );
        recent.push_back(Instant::now());
        let whole = seconds.round().max(1.) as u64;
        let text = format!("Voice message ({}:{:02})", whole / 60, whole % 60);
        let upload = Upload {
            id: id.into(),
            chat: json!({"channel":channel,"id":id,"text":text,"reply":m["reply"]}),
            voice: json!({"seconds":(seconds*10.).round()/10.,"bytes":size,"peaks":peaks}),
            size,
            next: 0,
            data: Vec::new(),
            last: Instant::now(),
        };
        notes.uploads.insert(uid.into(), upload);
        Ok(())
    }
    fn note_part(&mut self, uid: &str, m: &V) {
        let Some(up) = self.extra.notes.uploads.get_mut(uid) else {
            return;
        };
        if up.id != field(m, "id") {
            return;
        }
        let part = m["part"].as_u64();
        let data = STANDARD.decode(field(m, "data")).unwrap_or_default();
        let fits = !data.is_empty() && data.len() <= PART && up.data.len() + data.len() <= up.size;
        // Only WebM sound, as browsers record it.
        let webm = up.next > 0 || data.starts_with(&[0x1a, 0x45, 0xdf, 0xa3]);
        if part != Some(up.next) || !fits || !webm {
            let id = up.id.clone();
            self.extra.notes.uploads.remove(uid);
            self.note_failed(uid, &id, "That voice message is damaged");
            return;
        }
        up.data.extend(data);
        up.next += 1;
        up.last = Instant::now();
        let ack = json!({"type":"note","op":"next","id":up.id,"part":part});
        if up.data.len() == up.size {
            if let Some(up) = self.extra.notes.uploads.remove(uid) {
                self.extra.notes.send(Job::Save(Box::new(Saving {
                    uid: uid.into(),
                    chat: up.chat,
                    voice: up.voice,
                    data: up.data,
                })));
            }
        }
        self.tell(uid, ack);
    }
    fn note_saved(&mut self, s: Saving, saved: Option<(String, Note)>) {
        let post = field(&s.chat, "id").to_owned();
        let Some((id, mut note)) = saved else {
            self.note_failed(&s.uid, &post, "The host could not save the voice message");
            return;
        };
        let mut voice = s.voice;
        voice["id"] = json!(id);
        note.channel = field(&s.chat, "channel").into();
        self.extra.notes.index.insert(id.clone(), note);
        let here = self.members.contains_key(&s.uid);
        if here && self.post_with(&s.uid, s.chat, json!({"voice":voice})) {
            self.tell(&s.uid, json!({"type":"note","op":"sent","id":post}));
        } else {
            // They left, or lost permission meanwhile.
            self.extra.notes.index.remove(&id);
            self.extra.notes.send(Job::Remove(vec![id]));
            self.note_failed(&s.uid, &post, "The voice message could not be posted");
        }
    }
    fn read_note(&mut self, uid: &str, id: &str, part: u64) {
        let rank = self.rank_of(uid);
        let notes = &mut self.extra.notes;
        let note = notes.index.get(id);
        // The same answer for unknown and hidden recordings.
        if !note.is_some_and(|n| admin::can_view(&self.meta, rank, &n.channel)) {
            let id: String = id.chars().take(36).collect();
            self.tell(uid, json!({"type":"note","op":"gone","ids":[id]}));
            return;
        }
        let busy = notes.reading.entry(uid.into()).or_default();
        if busy.load(SeqCst) >= 6 {
            return;
        }
        busy.fetch_add(1, SeqCst);
        let job = Job::Read {
            id: id.into(),
            part,
            tx: self.members[uid].tx.clone(),
            busy: busy.clone(),
        };
        notes.send(job);
    }
    pub(super) fn forget_notes(&mut self, gone: impl Fn(&Note) -> bool) {
        let notes = &mut self.extra.notes;
        let ids: Vec<String> = notes
            .index
            .iter()
            .filter(|(_, n)| gone(n))
            .map(|(id, _)| id.clone())
            .collect();
        if !ids.is_empty() {
            notes.index.retain(|_, n| !gone(n));
            notes.send(Job::Remove(ids));
        }
    }
    pub(super) fn move_notes(&mut self, from: &str, to: Option<&str>) {
        let Some(to) = to else {
            return self.forget_notes(|n| n.channel == from);
        };
        let notes = &mut self.extra.notes;
        for n in notes.index.values_mut().filter(|n| n.channel == from) {
            n.channel = to.into();
        }
        for up in notes.uploads.values_mut() {
            if up.chat["channel"] == from {
                up.chat["channel"] = json!(to);
            }
        }
        notes.send(Job::Move(from.into(), to.into()));
    }
    // The room was over its limit, so the oldest recordings are gone.
    fn note_dropped(&mut self, ids: &[String]) {
        let mut gone = Vec::new();
        for id in ids {
            if let Some(note) = self.extra.notes.index.remove(id) {
                gone.push((id, note.channel));
            }
        }
        if gone.is_empty() {
            return;
        }
        for uid in self.members.keys() {
            let rank = self.rank_of(uid);
            let ids: Vec<_> = gone
                .iter()
                .filter(|(_, c)| admin::can_view(&self.meta, rank, c))
                .map(|(id, _)| id)
                .collect();
            if !ids.is_empty() {
                self.tell(uid, json!({"type":"note","op":"gone","ids":ids}));
            }
        }
    }
    pub(super) fn sync_notes(&self, uid: &str) {
        let index = &self.extra.notes.index;
        let ids: Vec<_> = self
            .open_posts(self.rank_of(uid))
            .map(|p| field(&p["voice"], "id"))
            .filter(|id| !id.is_empty() && !index.contains_key(*id))
            .collect();
        if !ids.is_empty() {
            self.tell(uid, json!({"type":"note","op":"gone","ids":ids}));
        }
    }
    pub(super) fn note_tick(&mut self) {
        let members = &self.members;
        let notes = &mut self.extra.notes;
        let mut late = Vec::new();
        notes.uploads.retain(|uid, up| {
            let keep = members.contains_key(uid) && up.last.elapsed() < Duration::from_secs(30);
            if !keep {
                late.push((uid.clone(), up.id.clone()));
            }
            keep
        });
        notes.recent.retain(|_, r| {
            let last = r.back();
            last.is_some_and(|t| t.elapsed() < Duration::from_secs(600))
        });
        notes.reading.retain(|uid, _| members.contains_key(uid));
        for (uid, id) in late {
            self.note_failed(&uid, &id, "Sending the voice message took too long");
        }
    }
}
