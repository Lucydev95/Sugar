mod admin;
mod emoji;
mod events;
mod extra;
mod handover;
mod party;
mod polls;
mod presence;
mod privacy;
mod search;
mod social;
#[cfg(all(windows, not(feature = "headless")))]
mod song;
#[cfg(all(windows, not(feature = "headless")))]
mod startup;
#[cfg(not(feature = "headless"))]
mod talk;
mod voice_notes;
use anyhow::{ensure, Result};
use serde_json::{json, Value as V};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, VecDeque},
    fs::{self, File, OpenOptions},
    io::{Read, Seek, SeekFrom, Write},
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    net::{TcpListener, TcpStream},
    sync::{mpsc, watch},
    time::timeout,
};
use tokio_rustls::{
    rustls::{
        pki_types::{CertificateDer, PrivatePkcs8KeyDer},
        ServerConfig,
    },
    TlsAcceptor,
};
use uuid::Uuid;

fn id() -> String {
    Uuid::new_v4().to_string()
}
fn member_id(identity: &str) -> String {
    format!("{:x}", Sha256::digest(identity.as_bytes()))[..32].to_owned()
}
fn field<'a>(m: &'a V, k: &str) -> &'a str {
    m[k].as_str().unwrap_or("").trim()
}
struct Peer {
    user: V,
    tx: mpsc::Sender<Arc<String>>,
    // Unique per connection, so a replaced or kicked one can never act as its successor.
    session: u64,
    since: u64,
    traffic: Arc<admin::Traffic>,
    // A last message, after which the connection ends.
    bye: watch::Sender<Option<String>>,
    // Understands updates that leave out unchanged artwork.
    slim: bool,
    desk: Arc<search::Desk>,
    presence: presence::Presence,
    // Takes only the emojis that changed instead of the whole library.
    delta: bool,
    // Can follow the server to another computer.
    handover: bool,
}
impl Peer {
    // A member who misses a room update must reconnect and reload, not stay out of date.
    fn deliver(&self, line: Arc<String>) {
        if self.tx.try_send(line).is_err() && self.bye.borrow().is_none() {
            let _ = self.bye.send(Some(json!({"type":"overflow"}).to_string()));
        }
    }
}
struct Room {
    vault: Arc<privacy::Vault>,
    finder: Arc<search::Finder>,
    id: String,
    config: V,
    admin: V,
    session_token: String,
    sessions: u64,
    stats: admin::Stats,
    attempts: Arc<tokio::sync::Semaphore>,
    meta: V,
    members: HashMap<String, Peer>,
    log: File,
    // The log ends in an unfinished line, so the next post must start a new one.
    torn: std::cell::Cell<bool>,
    posts: VecDeque<V>,
    title: String,
    // When the member list may be sent again, and whether it waits for that.
    rosters: std::cell::Cell<(f64, Instant)>,
    roster_due: std::cell::Cell<bool>,
    parties: party::Parties,
    extra: extra::Extra,
    handover: handover::Handover,
}
impl Room {
    fn publish(&self, m: V) {
        let line = Arc::new(m.to_string());
        for p in self.members.values() {
            p.deliver(line.clone());
        }
    }
    fn dispatch(&mut self, uid: &str, m: V) {
        if self.handover.gone {
            return;
        }
        if self.hand_blocks(field(&m, "type")) {
            self.refuse(
                uid,
                "The server is moving to another computer. Try again in a moment",
            );
            return;
        }
        match field(&m, "type") {
            "handover" => self.hand(uid, &m),
            "profile" | "role" | "asset" | "theme" | "channel" | "delete" | "pin" | "edit"
            | "react" | "music" | "assetDelete" | "assetRename" => self.social(uid, &m),
            "admin" | "kick" | "ban" | "unban" | "revokeInvite" | "resetLinks"
            | "renameChannel" | "deleteChannel" | "perms" | "afk" => self.manage(uid, &m),
            "party" => self.party(uid, &m),
            "note" => self.note(uid, &m),
            "poll" => self.poll(uid, &m),
            "schedule" => self.schedule(uid, &m),
            "presence" => self.presence(uid, &m),
            "activity" => self.activity(uid, &m),
            // Direct connections would reveal someone invisible.
            "media" | "signal" if self.hidden(uid) || self.hidden(field(&m, "to")) => {}
            "media" => {
                if let Some(p) = self.members.get(field(&m, "to")) {
                    // Reserve space for control messages under congestion.
                    if p.tx.capacity() > 128 {
                        let _ = p.tx.try_send(Arc::new(
                            json!({"type":"media","from":uid,"packet":field(&m,"packet")})
                                .to_string(),
                        ));
                    }
                }
            }
            "signal" => {
                // Leave room for chat and control messages, as media does.
                let to = self.members.get(field(&m, "to"));
                if let Some(p) = to.filter(|p| p.tx.capacity() > 48) {
                    let _ = p.tx.try_send(Arc::new(
                        json!({"type":"signal","from":uid,"data":m["data"]}).to_string(),
                    ));
                }
            }
            "ping" => {
                let pong = Arc::new(json!({"type":"pong"}).to_string());
                let _ = self.members[uid].tx.try_send(pong);
            }
            "voice" => self.voice(uid, &m),
            "chat" => {
                let text = field(&m, "text");
                let channel = field(&m, "channel");
                if text.is_empty()
                    || text.chars().count() > 4000
                    || !admin::can_send(&self.meta, self.rank_of(uid), channel)
                    || self
                        .posts
                        .iter()
                        .any(|p| p["from"] == uid && p["id"] == m["id"])
                    || self.meta["changes"][format!("{}/{}", uid, field(&m, "id"))]["deleted"]
                        == true
                    || !Uuid::parse_str(field(&m, "id")).is_ok_and(|id| m["id"] == id.to_string())
                {
                    return;
                }
                let mut post = json!({"type":"post","from":uid,"name":self.members[uid].user["name"],"channel":channel,"text":text,"id":m["id"],"time":SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis()});
                if let Some(reply) = m["reply"].as_str().filter(|v| v.len() < 120) {
                    post["reply"] = json!(reply);
                }
                if let (Some(V::Object(more)), Some(p)) =
                    (self.extra.attach.take(), post.as_object_mut())
                {
                    p.extend(more);
                }
                if self.rank_of(uid) >= 2 && search::calls_all(text) {
                    post["all"] = json!(true);
                }
                if self.append(&post).is_err() {
                    self.publish(json!({"type":"error","message":"Host could not save a message"}));
                    return;
                }
                self.posts.push_back(post.clone());
                if self.posts.len() > 500 {
                    if let Some(old) = self.posts.pop_front() {
                        self.retire(&old);
                    }
                }
                // Direct recipients already have the text. Send a receipt and retain a recovery path.
                let receipt =
                    Arc::new(json!({"type":"receipt","from":uid,"id":m["id"]}).to_string());
                let full = Arc::new(post.to_string());
                for (key, p) in &self.members {
                    if !admin::can_view(&self.meta, self.rank_of(key), channel) {
                        continue;
                    }
                    let direct = m["direct"]
                        .as_array()
                        .is_some_and(|ids| ids.iter().any(|v| v == key.as_str()));
                    p.deliver(if direct {
                        receipt.clone()
                    } else {
                        full.clone()
                    });
                }
            }
            "recover" => {
                if let Some(post) = self
                    .posts
                    .iter()
                    .find(|p| p["from"] == m["from"] && p["id"] == m["id"])
                    .filter(|p| admin::can_view(&self.meta, self.rank_of(uid), field(p, "channel")))
                {
                    let _ = self.members[uid].tx.try_send(Arc::new(post.to_string()));
                }
            }
            _ => {}
        }
    }
}
async fn serve(
    socket: TcpStream,
    tls: TlsAcceptor,
    room: Arc<Mutex<Room>>,
    owner: String,
) -> Result<()> {
    let local = socket.peer_addr()?.ip().is_loopback();
    socket.set_nodelay(true)?;
    // Notice computers that vanished without closing the connection.
    let link = socket2::SockRef::from(&socket);
    let probe = socket2::TcpKeepalive::new()
        .with_time(Duration::from_secs(15))
        .with_interval(Duration::from_secs(5));
    let _ = link.set_tcp_keepalive(&probe);
    #[cfg(target_os = "linux")]
    let _ = link.set_tcp_user_timeout(Some(Duration::from_secs(45)));
    let (read, mut write) =
        tokio::io::split(timeout(Duration::from_secs(10), tls.accept(socket)).await??);
    let mut reader = BufReader::new(read);
    let mut line = String::new();
    timeout(
        Duration::from_secs(10),
        (&mut reader).take(2048).read_line(&mut line),
    )
    .await??;
    let hello: V = serde_json::from_str(&line)?;
    if hello["peer"].is_string() {
        let answer = admin::lock(&room).hand_peer(&hello);
        return refuse(&mut reader, &mut write, &answer.unwrap_or_default()).await;
    }
    if hello["status"] == true {
        let answer = admin::lock(&room).glance(field(&hello, "identity"));
        return refuse(&mut reader, &mut write, &answer.unwrap_or_default()).await;
    }
    let name = field(&hello, "name");
    let is_host = local && hello["owner"] == owner;
    let identity = field(&hello, "identity");
    let uid = if identity.len() == 64 {
        member_id(identity)
    } else {
        id()
    };
    let persistent = identity.len() == 64 && identity.bytes().all(|c| c.is_ascii_hexdigit());
    let (valid, auth, attempts, is_owner, helps) = {
        let r = admin::lock(&room);
        // Someone who stands in keeps their own role. The owner is known by their identity.
        let is_owner = if r.handover.acting {
            persistent && r.owns(&uid)
        } else {
            is_host
        };
        (
            r.credential(&hello, local, persistent.then_some(uid.as_str())),
            r.config["auth"].clone(),
            r.attempts.clone(),
            is_owner,
            // A stand-in holds the whole server already.
            persistent && r.helps(&uid),
        )
    };
    ensure!(
        valid && !name.is_empty() && name.chars().count() <= 32,
        "invalid invite"
    );
    if !auth.is_null() && !is_owner && !is_host && !helps {
        let pass = hello["password"].as_str().unwrap_or("").to_string();
        // Wait for a turn, but answer before the client's 12 second limit.
        let permit = timeout(Duration::from_secs(8), attempts.acquire_owned()).await??;
        let valid = tokio::task::spawn_blocking(move || {
            let _guard = permit;
            privacy::verify(&auth, &pass)
        })
        .await?;
        if valid.is_err() {
            return refuse(&mut reader, &mut write, &json!({"type":"denied"})).await;
        }
    }
    let (tx, mut rx) = mpsc::channel::<Arc<String>>(256);
    let (bye, mut leaving) = watch::channel(None);
    let traffic = Arc::new(admin::Traffic::default());
    let admitted = {
        let mut r = admin::lock(&room);
        let banned = if r.handover.gone {
            anyhow::bail!("moved")
        } else {
            r.admit(&hello, &uid, persistent, local, is_owner)?
        };
        if let Some(banned) = banned {
            Err(banned)
        } else {
            // The identity is secret, so this is the same person. The old connection is usually dead.
            if let Some(old) = r.members.remove(&uid) {
                let _ = old.bye.send(Some(json!({"type":"replaced"}).to_string()));
                r.leave_party(&uid, true);
                // Everyone must see the member leave, or they keep their dead direct connections.
                r.show(&uid, old.hidden());
            }
            let (presence, state) = presence::greeting(&hello);
            r.sessions += 1;
            let session = r.sessions;
            r.members.insert(
                uid.clone(),
                Peer {
                    tx,
                    session,
                    since: admin::now(),
                    traffic: traffic.clone(),
                    bye,
                    slim: hello["slim"] == true,
                    desk: search::Desk::new(),
                    presence,
                    delta: hello["slim"] == true && hello["delta"] == true,
                    handover: hello["handover"] == true && persistent,
                    user: json!({"id":uid,"name":name,"gaming":hello["gaming"]==true,"voice":false,"host":is_owner,"presence":state}),
                },
            );
            if is_host {
                r.hand_host(&uid, name);
            }
            let rank = r.rank_of(&uid);
            r.tell(&uid, json!({"type":"welcome","ping":true,"features":r.features(),"now":admin::now(),"meta":r.view(rank),"id":uid,"title":r.title,"history":r.visible(rank)}));
            r.tell(&uid, r.parties.summary());
            r.extra_welcome(&uid);
            r.hand_welcome(&uid);
            if !r.hidden(&uid) {
                r.hand_status();
            }
            r.show(&uid, r.hidden(&uid));
            Ok((session, r.stats.total.clone()))
        }
    };
    let (session, total) = match admitted {
        Ok(s) => s,
        Err(banned) => return refuse(&mut reader, &mut write, &banned).await,
    };
    let count = |read, sent| {
        traffic.add(read, sent);
        total.add(read, sent);
    };
    count(line.len(), 0);
    let mut kicked = leaving.clone();
    let gone = leaving.clone();
    let output = async {
        loop {
            let out = tokio::select! { biased;
                Ok(bye) = leaving.wait_for(|b| b.is_some()) => Err(bye.clone().unwrap_or_default()),
                Some(out) = rx.recv() => Ok(out),
                else => break,
            };
            let text = out.as_ref().map_or_else(String::as_str, |m| m.as_str());
            write.write_all(text.as_bytes()).await?;
            write.write_all(b"\n").await?;
            // Large messages can otherwise wait inside TLS until the next one.
            write.flush().await?;
            count(0, text.len() + 1);
            if out.is_err() {
                tokio::time::sleep(Duration::from_secs(2)).await;
                break;
            }
        }
        Ok::<_, anyhow::Error>(())
    };
    let input = async {
        let mut credit = 150.;
        let mut media = 512_000.;
        // Direct connections to a full room are set up in one burst.
        let (mut signals, mut signal_bytes) = (1000., 4_000_000.);
        let mut last = Instant::now();
        loop {
            line.clear();
            if (&mut reader).take(100001).read_line(&mut line).await? == 0 {
                break;
            }
            count(line.len(), 0);
            // Swallow whatever a kicked client still sends until it read its last message.
            if gone.borrow().is_some() {
                continue;
            }
            let elapsed = last.elapsed().as_secs_f64();
            credit = (credit + elapsed * 50.).min(150.);
            media = (media + elapsed * 6_000_000.).min(512_000.);
            signals = (signals + elapsed * 200.).min(1000.);
            signal_bytes = (signal_bytes + elapsed * 1_000_000.).min(4_000_000.);
            last = Instant::now();
            ensure!(line.len() <= 100000, "too much traffic");
            let m: V = serde_json::from_str(&line)?;
            if field(&m, "type") == "media" {
                ensure!(line.len() <= 3000 && m["packet"].is_string());
                let cost = line.len().max(512) as f64;
                if media < cost {
                    continue;
                }
                media -= cost;
            } else if field(&m, "type") == "signal" {
                let cost = line.len() as f64;
                if signals < 1. || signal_bytes < cost {
                    continue;
                }
                signals -= 1.;
                signal_bytes -= cost;
            } else {
                credit -= 1.;
                // Closing the host's own connection would stop the server for everyone.
                ensure!(credit >= 0. || is_host, "too much traffic");
                credit = credit.max(0.);
            }
            if matches!(field(&m, "type"), "search" | "context") {
                search::request(&room, &uid, session, m);
                continue;
            }
            if field(&m, "type") == "standby" {
                handover::request(&room, &uid, session, m);
                continue;
            }
            let mut r = admin::lock(&room);
            if r.members.get(&uid).is_some_and(|p| p.session == session) {
                r.dispatch(&uid, m)
            }
        }
        Ok::<_, anyhow::Error>(())
    };
    // A stalled client cannot delay its own removal.
    let expired = async {
        if kicked.wait_for(|b| b.is_some()).await.is_err() {
            std::future::pending::<()>().await;
        }
        tokio::time::sleep(Duration::from_secs(4)).await;
    };
    tokio::select! {_=output=>{},_=input=>{},_=expired=>{}}
    admin::lock(&room).leave(&uid, session);
    if gone.borrow().is_some() {
        let _ = timeout(Duration::from_secs(1), write.shutdown()).await;
    }
    Ok(())
}
async fn refuse<R: AsyncReadExt + Unpin, W: AsyncWriteExt + Unpin>(
    reader: &mut R,
    write: &mut W,
    why: &V,
) -> Result<()> {
    write.write_all(format!("{why}\n").as_bytes()).await?;
    // Give the internet bridge time to deliver the denial before tearing down TLS.
    write.flush().await?;
    let mut ack = [0u8; 1];
    let _ = timeout(Duration::from_secs(2), reader.read(&mut ack)).await;
    write.shutdown().await?;
    Ok(())
}
#[tokio::main]
async fn main() {
    if let Err(e) = run().await {
        eprintln!("Error: {e:?}");
        // Returning would wait for the open stdin read, and the host would never see an exit.
        std::process::exit(1);
    }
}
async fn run() -> Result<()> {
    #[cfg(not(feature = "headless"))]
    if std::env::args().nth(1).as_deref() == Some("--talk") {
        talk::run();
        return Ok(());
    }
    #[cfg(all(windows, not(feature = "headless")))]
    if std::env::args().nth(1).as_deref() == Some("--song") {
        song::run();
        return Ok(());
    }
    #[cfg(all(windows, not(feature = "headless")))]
    if std::env::args().nth(1).as_deref() == Some("--startup") {
        return startup::run();
    }
    let mut stdin = BufReader::new(tokio::io::stdin()).split(b'\n');
    let opts: V = serde_json::from_slice(&stdin.next_segment().await?.unwrap_or_default())?;
    let fresh = opts["id"].is_null();
    let uid = if fresh {
        id()
    } else {
        Uuid::parse_str(field(&opts, "id"))?.to_string()
    };
    let config = format!("{uid}.json");
    let mut r: V = if fresh {
        let keys = rcgen::generate_simple_self_signed(vec!["rally.local".into()])?;
        let title = field(&opts, "title");
        ensure!(
            !title.is_empty() && title.chars().count() <= 50,
            "Invalid server name"
        );
        json!({"title":title,"id":uid,"port":opts["port"],"key":keys.key_pair.serialize_der(),"cert":keys.cert.der().to_vec(),"secret":format!("{}{}",Uuid::new_v4().simple(),Uuid::new_v4().simple())})
    } else {
        serde_json::from_slice(&fs::read(&config)?)?
    };
    let vault = privacy::Vault::unlock(&mut r, opts["passphrase"].as_str().unwrap_or(""), fresh)?;
    let vault = Arc::new(vault);
    if fresh {
        if let Some(pass) = opts["password"].as_str().filter(|v| !v.is_empty()) {
            ensure!(
                pass.chars().count() >= 8 && pass.len() <= 512,
                "Room password needs 8 or more characters"
            );
            r["auth"] = privacy::password(pass)?;
        }
    }
    let cert: Vec<u8> = serde_json::from_value(r["cert"].clone())?;
    let fingerprint = format!("{:X}", Sha256::digest(&cert));
    let key: Vec<u8> = serde_json::from_value(r["key"].clone())?;
    // The private half of this server's address on the relay network. It stays the same after
    // a restart, so that members find the server again.
    let mut seed = Sha256::new();
    seed.update(b"address:");
    seed.update(&key);
    let link = format!("{:x}", seed.finalize());
    let tls = TlsAcceptor::from(Arc::new(
        ServerConfig::builder()
            .with_no_client_auth()
            .with_single_cert(
                vec![CertificateDer::from(cert)],
                PrivatePkcs8KeyDer::from(key).into(),
            )?,
    ));
    // A stand-in can use another port than the owner. It is not saved.
    let port = opts["listen"].as_u64().or(r["port"].as_u64());
    let port = u16::try_from(port.unwrap_or(47820))?;
    let listener = TcpListener::bind(("0.0.0.0", port)).await?;
    let path = format!("{uid}.social");
    if fresh {
        if !opts["template"].is_null() {
            let first = admin::template(&opts["template"])?.to_string();
            admin::write(&path, vault.seal("social", first.as_bytes())?.as_bytes())?;
        }
        let mut f = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(config)?;
        serde_json::to_writer(&mut f, &r)?;
    }
    let mut log = OpenOptions::new()
        .create(true)
        .read(true)
        .append(true)
        .open(format!("{uid}.jsonl"))?;
    let meta = if std::path::Path::new(&path).exists() {
        serde_json::from_slice(&vault.open("social", &fs::read(&path)?)?)?
    } else {
        social::initial()
    };
    #[cfg(feature = "headless")]
    let meta = {
        let mut m = meta;
        if let Some(operator) = opts["moderator"].as_str() {
            ensure!(
                operator.len() == 32 && operator.chars().all(|c| c.is_ascii_hexdigit()),
                "Invalid moderator ID"
            );
            m["roles"][operator] = json!("Moderator");
        }
        m
    };
    let mut meta = meta;
    admin::grant_owner(&mut meta, &opts)?;
    let posts = admin::history(&mut log, &format!("{uid}.jsonl"), &vault, &meta)?;
    let mut admin = admin::load(&vault, &uid)?;
    let handover = handover::Handover::begin(&mut admin, &opts, vault.overhead() == 0, &uid)?;
    let title = field(&r, "title").into();
    let session_token = admin::token();
    let secret = field(&r, "secret").to_owned();
    let extra = extra::Extra::load(vault.clone(), &uid, &meta, &posts);
    let room = Arc::new(Mutex::new(Room {
        finder: search::Finder::new(&uid, vault.clone()),
        vault,
        id: uid,
        config: r,
        admin,
        session_token: session_token.clone(),
        sessions: 0,
        stats: admin::Stats::new(),
        attempts: Arc::new(tokio::sync::Semaphore::new(3)),
        meta,
        log,
        torn: Default::default(),
        posts,
        title,
        members: HashMap::new(),
        rosters: std::cell::Cell::new((presence::ROSTERS, Instant::now())),
        roster_due: Default::default(),
        parties: party::Parties::new(),
        extra,
        handover,
    }));
    let weak = Arc::downgrade(&room);
    admin::lock(&room).extra.notes.start(weak);
    let owner = id();
    println!(
        "{}",
        json!({"port":listener.local_addr()?.port(),"owner":owner,"sessionToken":session_token,"pin":fingerprint,"secret":secret,"link":link})
    );
    tokio::spawn(admin::sampler(room.clone()));
    let shared = room.clone();
    tokio::spawn(async move {
        loop {
            match listener.accept().await {
                Ok((socket, _)) => {
                    tokio::spawn(serve(socket, tls.clone(), shared.clone(), owner.clone()));
                }
                // Aborted connections or a full descriptor table must not stop the room.
                Err(_) => tokio::time::sleep(Duration::from_millis(50)).await,
            }
        }
    });
    while let Some(line) = stdin.next_segment().await? {
        admin::command(&room, &line).await;
    }
    Ok(())
}
