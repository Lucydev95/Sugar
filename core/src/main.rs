mod privacy;
mod social;
#[cfg(not(feature = "headless"))]
mod talk;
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
    sync::{mpsc, Notify},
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
fn field<'a>(m: &'a V, k: &str) -> &'a str {
    m[k].as_str().unwrap_or("").trim()
}
struct Peer {
    user: V,
    tx: mpsc::Sender<Arc<String>>,
    // Identifies one connection. Notify it to end that connection.
    stop: Arc<Notify>,
}
impl Peer {
    // A member who misses a room update must reconnect and reload, not stay out of date.
    fn deliver(&self, line: Arc<String>) {
        if self.tx.try_send(line).is_err() {
            self.stop.notify_one();
        }
    }
}
struct Room {
    vault: privacy::Vault,
    tickets: HashMap<String, Instant>,
    join_auth: V,
    attempts: Arc<tokio::sync::Semaphore>,
    meta: V,
    path: String,
    members: HashMap<String, Peer>,
    log: File,
    // The log ends in an unfinished line, so the next post must start a new one.
    torn: bool,
    posts: VecDeque<V>,
    title: String,
}
impl Room {
    fn publish(&self, m: V) {
        let line = Arc::new(m.to_string());
        for p in self.members.values() {
            p.deliver(line.clone());
        }
    }
    fn save_post(&mut self, post: &V) -> Result<()> {
        let line = self.vault.seal("post", post.to_string().as_bytes())?;
        let start = if self.torn { "\n" } else { "" };
        self.torn = true;
        self.log.write_all(format!("{start}{line}\n").as_bytes())?;
        self.torn = false;
        Ok(())
    }
    fn roster(&self) {
        self.publish(json!({"type":"users","users":self.members.values().map(|p|&p.user).collect::<Vec<_>>()}))
    }
    fn dispatch(&mut self, uid: &str, m: V) {
        match field(&m, "type") {
            "profile" | "role" | "asset" | "theme" | "channel" | "delete" | "pin" | "edit"
            | "react" => self.social(uid, &m),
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
                if let Some(p) = self.members.get(field(&m, "to")) {
                    let _ = p.tx.try_send(Arc::new(
                        json!({"type":"signal","from":uid,"data":m["data"]}).to_string(),
                    ));
                }
            }
            "voice" => {
                let zone = m["zone"].as_str().unwrap_or("Lounge");
                if !self.meta["voice"]
                    .as_array()
                    .unwrap()
                    .contains(&json!(zone))
                {
                    return;
                }
                let u = &mut self.members.get_mut(uid).unwrap().user;
                u["zone"] = json!(zone);
                u["voice"] = json!(m["active"] == true);
                self.roster()
            }
            "chat" => {
                let text = field(&m, "text");
                let channel = field(&m, "channel");
                if text.is_empty()
                    || text.chars().count() > 4000
                    || self.role(uid) == "Reader"
                    || !self.meta["text"]
                        .as_array()
                        .unwrap()
                        .contains(&json!(channel))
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
                if self.save_post(&post).is_err() {
                    self.publish(json!({"type":"error","message":"Host could not save a message"}));
                    return;
                }
                self.posts.push_back(post.clone());
                if self.posts.len() > 500 {
                    if let Some(old) = self.posts.pop_front() {
                        let key = format!("{}/{}", field(&old, "from"), field(&old, "id"));
                        if let Some(obj) = self.meta["changes"].as_object_mut() {
                            if !obj.get(&key).is_some_and(|c| c["pinned"] == true) {
                                obj.remove(&key);
                            }
                        }
                    }
                }
                // Direct recipients already have the text. Send a receipt and retain a recovery path.
                let receipt =
                    Arc::new(json!({"type":"receipt","from":uid,"id":m["id"]}).to_string());
                let full = Arc::new(post.to_string());
                for (key, p) in &self.members {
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
    secret: String,
    session_token: String,
    owner: String,
) -> Result<()> {
    let local = socket.peer_addr()?.ip().is_loopback();
    socket.set_nodelay(true)?;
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
    let name = field(&hello, "name");
    let is_owner = local && hello["owner"] == owner;
    let (ticket, auth, attempts) = {
        let r = room.lock().unwrap();
        (
            r.tickets
                .get(field(&hello, "secret"))
                .is_some_and(|t| *t > Instant::now()),
            r.join_auth.clone(),
            r.attempts.clone(),
        )
    };
    ensure!(
        (ticket || hello["secret"] == secret || (local && hello["secret"] == session_token))
            && !name.is_empty()
            && name.chars().count() <= 32,
        "invalid invite"
    );
    if !auth.is_null() && !is_owner {
        let pass = hello["password"].as_str().unwrap_or("").to_string();
        // Wait for a turn, but answer before the client's 12 second limit.
        let permit = timeout(Duration::from_secs(8), attempts.acquire_owned()).await??;
        let valid = tokio::task::spawn_blocking(move || {
            let _guard = permit;
            privacy::verify(&auth, &pass)
        })
        .await?;
        if valid.is_err() {
            write.write_all(b"{\"type\":\"denied\"}\n").await?;
            // Give the internet bridge time to deliver the denial before tearing down TLS.
            write.flush().await?;
            let mut ack = [0u8; 1];
            let _ = timeout(Duration::from_secs(2), reader.read(&mut ack)).await;
            write.shutdown().await?;
            return Ok(());
        }
    }
    let identity = field(&hello, "identity");
    let uid = if identity.len() == 64 {
        format!("{:x}", Sha256::digest(identity.as_bytes()))[..32].to_owned()
    } else {
        id()
    };
    let (tx, mut rx) = mpsc::channel::<Arc<String>>(256);
    let stop = Arc::new(Notify::new());
    {
        let mut r = room.lock().unwrap();
        // The identity is secret, so this is the same person. The old connection is usually dead.
        if let Some(old) = r.members.remove(&uid) {
            let _ = old
                .tx
                .try_send(Arc::new(json!({"type":"replaced"}).to_string()));
            old.stop.notify_one();
        }
        tx.try_send(Arc::new(
            json!({"type":"welcome","meta":r.meta,"id":uid,"title":r.title,"history":r.posts})
                .to_string(),
        ))?;
        r.members.insert(
            uid.clone(),
            Peer {
                tx,
                stop: stop.clone(),
                user: json!({"id":uid,"name":name,"gaming":hello["gaming"]==true,"voice":false,"host":is_owner}),
            },
        );
        r.roster()
    }
    let output = async {
        while let Some(out) = rx.recv().await {
            write.write_all(out.as_bytes()).await?;
            write.write_all(b"\n").await?;
            // TLS can hold back the end of a message until the next write.
            write.flush().await?;
        }
        Ok::<_, anyhow::Error>(())
    };
    let input = async {
        let mut credit = 150.;
        let mut media = 512_000.;
        let mut last = Instant::now();
        loop {
            line.clear();
            if (&mut reader).take(100001).read_line(&mut line).await? == 0 {
                break;
            }
            let elapsed = last.elapsed().as_secs_f64();
            credit = (credit + elapsed * 50.).min(150.);
            media = (media + elapsed * 6_000_000.).min(512_000.);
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
            } else {
                credit -= 1.;
                ensure!(credit >= 0., "too much traffic");
            }
            let mut r = room.lock().unwrap();
            if !r
                .members
                .get(&uid)
                .is_some_and(|p| Arc::ptr_eq(&p.stop, &stop))
            {
                break;
            }
            r.dispatch(&uid, m)
        }
        Ok::<_, anyhow::Error>(())
    };
    let stopped = async {
        stop.notified().await;
        // Let queued messages out if the connection still works.
        tokio::time::sleep(Duration::from_secs(2)).await;
    };
    tokio::select! {_=output=>{},_=input=>{},_=stopped=>{}}
    let mut r = room.lock().unwrap();
    if r.members
        .get(&uid)
        .is_some_and(|p| Arc::ptr_eq(&p.stop, &stop))
    {
        r.members.remove(&uid);
        r.roster();
    }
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
    let mut stdin = BufReader::new(tokio::io::stdin()).lines();
    let opts: V = serde_json::from_str(&stdin.next_line().await?.unwrap_or_default())?;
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
    let tls = TlsAcceptor::from(Arc::new(
        ServerConfig::builder()
            .with_no_client_auth()
            .with_single_cert(
                vec![CertificateDer::from(cert)],
                PrivatePkcs8KeyDer::from(key).into(),
            )?,
    ));
    let port = u16::try_from(r["port"].as_u64().unwrap_or(47820))?;
    let listener = TcpListener::bind(("0.0.0.0", port)).await?;
    if fresh {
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
    let start = log.metadata()?.len().saturating_sub(24_000_000);
    log.seek(SeekFrom::Start(start))?;
    let mut bytes = Vec::new();
    log.read_to_end(&mut bytes)?;
    let torn = bytes.last().is_some_and(|c| *c != 10);
    let mut posts = VecDeque::new();
    for line in bytes
        .split(|c| *c == 10)
        .collect::<Vec<_>>()
        .into_iter()
        .skip(usize::from(start > 0))
        .rev()
        .filter(|s| !s.is_empty())
        .take(500)
    {
        // The passphrase is already verified. A failed write can leave a damaged line behind.
        match vault
            .open("post", line)
            .and_then(|clear| Ok(serde_json::from_slice(&clear)?))
        {
            Ok(v) => posts.push_front(v),
            Err(_) => eprintln!("Skipped a damaged message in the history"),
        }
    }
    let path = format!("{uid}.social");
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
    posts.retain(|p| {
        meta["changes"][format!("{}/{}", field(p, "from"), field(p, "id"))]["deleted"] != true
    });
    let room = Arc::new(Mutex::new(Room {
        vault,
        tickets: HashMap::new(),
        join_auth: r["auth"].clone(),
        attempts: Arc::new(tokio::sync::Semaphore::new(3)),
        meta,
        path,
        log,
        torn,
        posts,
        title: field(&r, "title").into(),
        members: HashMap::new(),
    }));
    let owner = id();
    let session_token = format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple());
    let secret = field(&r, "secret").to_owned();
    println!(
        "{}",
        json!({"port":listener.local_addr()?.port(),"owner":owner,"sessionToken":session_token,"pin":fingerprint,"secret":secret})
    );
    loop {
        tokio::select! {
         line=stdin.next_line()=>{
          let Some(line)=line? else {break};
          let cmd:V=serde_json::from_str(&line)?;
          let mut room=room.lock().unwrap();
          room.tickets.retain(|_,t| *t>Instant::now());
          if cmd["type"]=="ticket"{
             let ttl=cmd["seconds"].as_u64().unwrap_or(0);
             ensure!((1..=604800).contains(&ttl));
             let token=format!("{}{}",Uuid::new_v4().simple(),Uuid::new_v4().simple());
             room.tickets.insert(token.clone(),Instant::now()+Duration::from_secs(ttl));
             println!("{}",json!({"ticket":token}));
          }
         },
         connection=listener.accept()=>{match connection{
          Ok((socket,_))=>{tokio::spawn(serve(socket,tls.clone(),room.clone(),secret.clone(),session_token.clone(),owner.clone()));}
          // For example, too many open files. Keep the room running for its members.
          Err(e)=>{eprintln!("Could not accept a connection: {e}");tokio::time::sleep(Duration::from_millis(200)).await;}
         }}
        }
    }
    Ok(())
}
