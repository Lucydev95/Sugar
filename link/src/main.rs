// Transport for Sugar's already certificate-pinned room TLS connection.
// The bridge never receives the invitation password or any plaintext messages.
use anyhow::{ensure, Context, Result};
use iroh::{
    defaults::prod,
    endpoint::{presets, Connection},
    Endpoint, EndpointAddr, RelayMap, RelayMode, RelayUrl, SecretKey,
};
use serde_json::json;
use std::{sync::Arc, time::Duration};
use tokio::{
    io::{copy, AsyncBufReadExt, BufReader},
    net::{TcpListener, TcpStream},
    sync::Semaphore,
    time::timeout,
};

const ALPN: &[u8] = b"sugar/room/1";
const WAIT: Duration = Duration::from_secs(22);
// Indices are part of the link format. Never accept arbitrary relay URLs from a link.
fn relays() -> Vec<RelayUrl> {
    vec![
        prod::default_na_east_relay().url,
        prod::default_na_west_relay().url,
        prod::default_eu_relay().url,
        prod::default_ap_relay().url,
    ]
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
    let mode = match args.get(3).filter(|_| fixed) {
        Some(n) => {
            let list = relays();
            let relay = list.get(n.parse::<usize>()?).context("unknown relay")?;
            RelayMode::Custom(RelayMap::from(relay.clone()))
        }
        None => RelayMode::Default,
    };
    // Minimal: no address lookup service, so nothing about this address is published.
    let mut builder = Endpoint::builder(presets::Minimal)
        .relay_mode(mode)
        .alpns(if host { vec![ALPN.to_vec()] } else { vec![] });
    if fixed {
        let line = input.next_line().await?.context("missing key")?;
        builder = builder.secret_key(line.trim().parse::<SecretKey>()?);
    }
    let ep = builder.bind().await?;
    let result = tokio::select! {r=serve(&ep,host,args)=>r,_=input.next_line()=>Ok(())};
    ep.close().await;
    result
}
async fn serve(ep: &Endpoint, host: bool, args: Vec<String>) -> Result<()> {
    timeout(WAIT, ep.online())
        .await
        .context("relay unavailable")?;
    if host {
        let port: u16 = args.get(1).context("port")?.parse()?;
        ensure!(port > 0);
        let address = ep.addr();
        let home = address.relay_urls().next().context("missing relay")?;
        let index = relays()
            .iter()
            .position(|u| u == home)
            .context("unknown relay")?;
        println!("{}", json!({"key":ep.id().to_string(),"relay":index}));
        let permits = Arc::new(Semaphore::new(128));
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
    } else {
        ensure!(args.len() == 3 && args[0] == "join");
        let home = relays()
            .get(args[2].parse::<usize>()?)
            .context("unknown relay")?
            .clone();
        let address = EndpointAddr::new(args[1].parse()?).with_relay_url(home);
        let conn = timeout(WAIT, ep.connect(address, ALPN)).await??;
        let listener = TcpListener::bind(("127.0.0.1", 0)).await?;
        println!("{}", json!({"port":listener.local_addr()?.port()}));
        let (socket, _) = timeout(WAIT, listener.accept()).await??;
        drop(listener);
        pump(socket, conn, false).await?;
    }
    Ok(())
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
