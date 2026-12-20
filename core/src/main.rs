mod social;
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
    sync::mpsc,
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
}
struct Room {
    meta: V,
    path: String,
    members: HashMap<String, Peer>,
    log: File,
    posts: VecDeque<V>,
    title: String,
}
impl Room {
    fn publish(&self, m: V) {
        let line = Arc::new(m.to_string());
        for p in self.members.values() {
            let _ = p.tx.try_send(line.clone());
        }
    }
    fn roster(&self) {
        self.publish(json!({"type":"users","users":self.members.values().map(|p|&p.user).collect::<Vec<_>>()}))
    }
    fn dispatch(&mut self, uid: &str, m: V) {
        match field(&m, "type") {
            "profile" | "role" | "asset" | "theme" | "channel" | "pin" | "edit" | "react" => {
                self.social(uid, &m)
            }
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
                    || Uuid::parse_str(field(&m, "id")).is_err()
                {
                    return;
                }
                let mut post = json!({"type":"post","from":uid,"name":self.members[uid].user["name"],"channel":channel,"text":text,"id":m["id"],"time":SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis()});
                if let Some(reply) = m["reply"].as_str().filter(|v| v.len() < 120) {
                    post["reply"] = json!(reply);
                }
                if writeln!(self.log, "{}", post).is_err() {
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
                    let _ = p.tx.try_send(if direct {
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
    ensure!(
        (hello["secret"] == secret || (local && hello["secret"] == session_token))
            && !name.is_empty()
            && name.chars().count() <= 32,
        "invalid invite"
    );
    let identity = field(&hello, "identity");
    let uid = if identity.len() == 64 {
        format!("{:x}", Sha256::digest(identity.as_bytes()))[..32].to_owned()
    } else {
        id()
    };
    let (tx, mut rx) = mpsc::channel::<Arc<String>>(256);
    {
        let mut r = room.lock().unwrap();
        ensure!(!r.members.contains_key(&uid), "Already joined");
        tx.try_send(Arc::new(
            json!({"type":"welcome","meta":r.meta,"id":uid,"title":r.title,"history":r.posts})
                .to_string(),
        ))?;
        r.members.insert(
            uid.clone(),
            Peer {
                tx,
                user: json!({"id":uid,"name":name,"gaming":hello["gaming"]==true,"voice":false,"host":hello["owner"]==owner}),
            },
        );
        r.roster()
    }
    let output = async {
        while let Some(out) = rx.recv().await {
            write.write_all(out.as_bytes()).await?;
            write.write_all(b"\n").await?;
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
            room.lock().unwrap().dispatch(&uid, m)
        }
        Ok::<_, anyhow::Error>(())
    };
    tokio::select! {_=output=>{},_=input=>{}}
    let mut r = room.lock().unwrap();
    r.members.remove(&uid);
    r.roster();
    Ok(())
}
#[tokio::main]
async fn main() -> Result<()> {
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
    let r: V = if fresh {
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
    log.seek(SeekFrom::Start(
        log.metadata()?.len().saturating_sub(16000000),
    ))?;
    let mut bytes = Vec::new();
    log.read_to_end(&mut bytes)?;
    let posts = bytes
        .rsplit(|c| *c == 10)
        .filter_map(|s| serde_json::from_slice(s).ok())
        .take(500)
        .collect::<Vec<V>>()
        .into_iter()
        .rev()
        .collect();
    let path = format!("{uid}.social");
    let meta = if std::path::Path::new(&path).exists() {
        serde_json::from_slice(&fs::read(&path)?)?
    } else {
        social::initial()
    };
    let room = Arc::new(Mutex::new(Room {
        meta,
        path,
        log,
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
         _=stdin.next_line()=>break,
         connection=listener.accept()=>{let(socket,_)=connection?;tokio::spawn(serve(socket,tls.clone(),room.clone(),secret.clone(),session_token.clone(),owner.clone()));}
        }
    }
    Ok(())
}
