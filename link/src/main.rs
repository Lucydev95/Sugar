// Transport for Sugar's already certificate-pinned room TLS connection.
// The bridge never receives the invitation password or any plaintext messages.
use anyhow::{ensure, Context, Result};
use iroh::{
    defaults::prod,
    endpoint::{presets, Connection},
    Endpoint, EndpointAddr, EndpointId, RelayMap, RelayMode, RelayUrl, SecretKey,
};
use serde_json::json;
use std::{
    sync::{Arc, OnceLock},
    time::Duration,
};
use tokio::{
    io::{copy, AsyncBufReadExt, BufReader},
    net::{TcpListener, TcpStream},
    sync::Semaphore,
    time::{sleep, timeout},
};

const ALPN: &[u8] = b"sugar/room/1";
const WAIT: Duration = Duration::from_secs(22);
// Sugar 1.2 and older use Iroh 0.95, which has relays of its own. Its makers promised to run
// them until 2026-09-30 only, so hosts and guests use them just to reach older versions.
// This can go when they are switched off or nobody uses Sugar 1.2 any more.
const HEAD_START: Duration = Duration::from_secs(3);
// Indices are part of the link format. Never accept arbitrary relay URLs from a link.
fn relays() -> Vec<RelayUrl> {
    vec![
        prod::default_na_east_relay().url,
        prod::default_na_west_relay().url,
        prod::default_eu_relay().url,
        prod::default_ap_relay().url,
    ]
}
// The same places in the same order.
fn old_relays() -> Vec<RelayUrl> {
    ["use1-1", "usw1-1", "euc1-1", "aps1-1"]
        .iter()
        .map(|name| format!("https://{name}.relay.n0.iroh-canary.iroh.link."))
        .map(|url| url.parse().expect("relay address"))
        .collect()
}
fn only(list: Vec<RelayUrl>, index: usize) -> Result<RelayMode> {
    let relay = list.get(index).context("unknown relay")?;
    Ok(RelayMode::Custom(RelayMap::from(relay.clone())))
}
async fn endpoint(mode: RelayMode, host: bool, key: Option<SecretKey>) -> Result<Endpoint> {
    // Minimal has no address lookup, so this address is not published anywhere.
    let mut builder = Endpoint::builder(presets::Minimal)
        .relay_mode(mode)
        .alpns(if host { vec![ALPN.to_vec()] } else { vec![] });
    if let Some(key) = key {
        builder = builder.secret_key(key);
    }
    Ok(builder.bind().await?)
}
async fn online(ep: &Endpoint) -> Result<()> {
    timeout(WAIT, ep.online())
        .await
        .context("relay unavailable")
}
async fn pump(socket: TcpStream, conn: Connection, incoming: bool) -> Result<()> {
    socket.set_nodelay(true)?;
    let (mut output, mut input) = if incoming {
        timeout(WAIT, conn.accept_bi()).await??
    } else {
        conn.open_bi().await?
    };
    let (mut read, mut write) = socket.into_split();
    tokio::select! {
      result=copy(&mut read,&mut output)=>{ result?; },
      result=copy(&mut input,&mut write)=>{ result?; }
    }
    Ok(())
}
async fn run() -> Result<()> {
    let args: Vec<_> = std::env::args().skip(1).collect();
    let host = args.first().map(String::as_str) == Some("host");
    let mut input = BufReader::new(tokio::io::stdin()).lines();
    // "host <port> fixed [relay]" keeps one address across restarts and computers. The key
    // comes as the first line of input, because other programs can see the arguments.
    let fixed = host && args.get(2).map(String::as_str) == Some("fixed");
    // A guest needs the host's relay only. Comparing all relays first takes seconds.
    let at = if host {
        args.get(3).filter(|_| fixed)
    } else {
        args.get(2)
    };
    let mode = match at {
        Some(n) => only(relays(), n.parse()?)?,
        None => RelayMode::Default,
    };
    let key = if fixed {
        let line = input.next_line().await?.context("missing key")?;
        Some(line.trim().parse::<SecretKey>()?)
    } else {
        None
    };
    let ep = endpoint(mode, host, key).await?;
    // The second endpoint, for older versions. Kept here so that it can say goodbye too.
    let old = OnceLock::new();
    let work = async {
        if host {
            serve(&ep, &old, args).await
        } else {
            join(&ep, &old, args).await
        }
    };
    let result = tokio::select! {r=work=>r,_=input.next_line()=>Ok(())};
    tokio::join!(ep.close(), async {
        if let Some(old) = old.get() {
            old.close().await;
        }
    });
    result
}
async fn accept(ep: &Endpoint, port: u16, permits: &Arc<Semaphore>) {
    while let Some(incoming) = ep.accept().await {
        let Ok(slot) = permits.clone().try_acquire_owned() else {
            incoming.refuse();
            continue;
        };
        tokio::spawn(async move {
            let _slot = slot;
            let conn = timeout(WAIT, async { incoming.await }).await??;
            let socket = TcpStream::connect(("127.0.0.1", port)).await?;
            pump(socket, conn, true).await
        });
    }
}
async fn serve(ep: &Endpoint, old: &OnceLock<Endpoint>, args: Vec<String>) -> Result<()> {
    online(ep).await?;
    let port: u16 = args.get(1).context("port")?.parse()?;
    ensure!(port > 0);
    let address = ep.addr();
    let home = address.relay_urls().next().context("missing relay")?;
    let index = relays()
        .iter()
        .position(|u| u == home)
        .context("unknown relay")?;
    // The same address on the old relay. Hosting goes on without it if that relay is gone.
    if let Ok(second) = endpoint(
        only(old_relays(), index)?,
        true,
        Some(ep.secret_key().clone()),
    )
    .await
    {
        let _ = old.set(second);
    }
    println!("{}", json!({"key":ep.id().to_string(),"relay":index}));
    let permits = Arc::new(Semaphore::new(128));
    let older = async {
        if let Some(old) = old.get() {
            accept(old, port, &permits).await;
        }
    };
    tokio::join!(accept(ep, port, &permits), older);
    Ok(())
}
async fn join(ep: &Endpoint, old: &OnceLock<Endpoint>, args: Vec<String>) -> Result<()> {
    ensure!(args.len() == 3 && args[0] == "join");
    let key: EndpointId = args[1].parse()?;
    let index: usize = args[2].parse()?;
    let home = relays().get(index).context("unknown relay")?.clone();
    let conn = {
        let new = async {
            let address = EndpointAddr::new(key).with_relay_url(home);
            anyhow::Ok(timeout(WAIT, ep.connect(address, ALPN)).await??)
        };
        // A host with an older version waits on the old relay. It needs an endpoint of its own,
        // because an endpoint mixes all the ways it knows to the same address.
        let older = async {
            sleep(HEAD_START).await;
            let second = endpoint(only(old_relays(), index)?, false, None).await?;
            let second = old.get_or_init(|| second);
            let relay = old_relays()[index].clone();
            let address = EndpointAddr::new(key).with_relay_url(relay);
            anyhow::Ok(timeout(WAIT, second.connect(address, ALPN)).await??)
        };
        tokio::pin!(new, older);
        tokio::select! {
            found = &mut new => match found {
                Ok(conn) => conn,
                Err(_) => older.await?,
            },
            found = &mut older => match found {
                Ok(conn) => conn,
                Err(_) => new.await?,
            },
        }
    };
    let listener = TcpListener::bind(("127.0.0.1", 0)).await?;
    println!("{}", json!({"port":listener.local_addr()?.port()}));
    let (socket, _) = timeout(WAIT, listener.accept()).await??;
    drop(listener);
    pump(socket, conn, false).await
}
#[tokio::main(worker_threads = 2)]
async fn main() -> Result<()> {
    // Exit on parent shutdown, even if Electron terminates unexpectedly.
    let result = run().await;
    if let Err(e) = result {
        eprintln!("{e}");
        std::process::exit(1)
    }
    std::process::exit(0)
}
