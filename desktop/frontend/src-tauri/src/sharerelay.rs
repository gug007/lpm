// Browser guests of a shared tab, host side. A browser can't reach this machine
// the way lpm does, so while a tab is shared this keeps one outbound connection to
// the relay (relay/ in this repo), in a room only the share's invite names. The
// relay announces each browser that connects there and forwards Noise messages it
// can't read (sharenoise.rs); each guest then runs under exactly the rules a guest
// on the network gets (peer/guest.rs).
mod guest;

use crate::linkwatch::{InboundWatch, Pace, Woke};
use crate::peer::drain;
use crate::rt::AppHandle;
use crate::sharenoise;
use crate::sharerelaydial::{dial, RelayWs};
use guest::{welcome, Inbox, Wake};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io;
use std::sync::mpsc::{self, SyncSender, TrySendError};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};
use tauri::Url;
use tungstenite::{Error as WsError, Message};
use zeroize::Zeroizing;

const DEFAULT_RELAY: &str = "https://lpm-share-relay.lpm-share-relay.workers.dev";
// "off" keeps shares to the network; a URL points at another relay, such as the
// one `npm run dev` in relay/ serves at http://localhost:8787.
const RELAY_ENV: &str = "LPM_SHARE_RELAY";
const POLL: Duration = Duration::from_millis(20); // outbound cadence while frames keep coming
const CHECK_EVERY: Duration = Duration::from_secs(1);
const KEEPALIVE: Duration = Duration::from_secs(30);
const HANDSHAKE_WAIT: Duration = Duration::from_secs(20);
const FIRST_BACKOFF: Duration = Duration::from_secs(1);
const MAX_BACKOFF: Duration = Duration::from_secs(30);
const GUEST_QUEUE: usize = 256;
// Every guest's frames wait behind this many on the one link.
const OUT_QUEUE: usize = 64;
// As many as relay/src/room.ts lets into a room.
const MAX_GUESTS: usize = 16;
const CONN_LEN: usize = 8;

type ConnId = [u8; CONN_LEN];

/// What a share's invite names so a browser can reach it.
#[derive(Clone)]
pub(crate) struct Room {
    pub relay: String,
    pub room: String,
    pub key: String,
}

fn rooms() -> MutexGuard<'static, HashMap<String, Room>> {
    static ROOMS: OnceLock<Mutex<HashMap<String, Room>>> = OnceLock::new();
    ROOMS
        .get_or_init(Mutex::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

pub(crate) fn room(share: &str) -> Option<Room> {
    rooms().get(share).cloned()
}

pub(crate) fn relay_base() -> Option<Url> {
    let configured = std::env::var(RELAY_ENV).unwrap_or_default();
    let raw = match configured.trim() {
        "" => DEFAULT_RELAY,
        "off" => return None,
        other => other,
    };
    let url = Url::parse(raw).ok()?;
    let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    match url.scheme() {
        "https" => Some(url),
        "http" if local => Some(url),
        _ => None,
    }
}

fn random_token(bytes: usize) -> String {
    use base64::Engine as _;
    let mut b = vec![0u8; bytes];
    getrandom::fill(&mut b).expect("csprng");
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(b)
}

/// The room `token` claims. The relay checks one against the other, so nobody
/// else holding the invite can take the room, even once the relay forgot it.
/// Must match roomOf in relay/src/claim.ts.
fn room_of(token: &str) -> String {
    use base64::Engine as _;
    use sha2::{Digest, Sha256};
    let digest = Sha256::digest(token.as_bytes());
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(&digest[..16])
}

/// Start taking browser guests for `share`, until it ends.
pub(crate) fn open(app: &AppHandle, share: &str) {
    use base64::Engine as _;
    let Some(relay) = relay_base() else {
        return;
    };
    let keypair = sharenoise::keypair();
    let private = Zeroizing::new(keypair.private);
    let token = random_token(32);
    let room_id = room_of(&token);
    {
        let mut rooms = rooms();
        if rooms.contains_key(share) {
            return;
        }
        rooms.insert(
            share.to_string(),
            Room {
                relay: relay.origin().ascii_serialization(),
                room: room_id.clone(),
                key: base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(&keypair.public),
            },
        );
    }
    let app = app.clone();
    let share = share.to_string();
    std::thread::spawn(move || {
        run(&app, &share, &relay, &room_id, &token, &private);
        rooms().remove(&share);
    });
}

fn run(app: &AppHandle, share: &str, relay: &Url, room: &str, token: &str, private: &[u8]) {
    let mut backoff = FIRST_BACKOFF;
    while crate::tabshare::is_shared(share) {
        match dial(relay, room, token) {
            Ok(ws) => {
                backoff = FIRST_BACKOFF;
                if !serve_room(app, share, room, private, ws) {
                    return;
                }
            }
            Err(e) if backoff == FIRST_BACKOFF => {
                eprintln!("warning: couldn't reach the share relay: {e}");
            }
            Err(_) => {}
        }
        let until = Instant::now() + backoff;
        while Instant::now() < until {
            if !crate::tabshare::is_shared(share) {
                return;
            }
            std::thread::sleep(Duration::from_millis(250));
        }
        backoff = (backoff * 2).min(MAX_BACKOFF);
    }
}

enum Out {
    Data(ConnId, Vec<u8>),
    Close(ConnId),
    /// Only wakes the loop: the relay sent something.
    Wake,
}

fn waiting(e: &WsError) -> bool {
    matches!(e, WsError::Io(e) if e.kind() == io::ErrorKind::WouldBlock || e.kind() == io::ErrorKind::TimedOut)
}

fn parse_conn(hex_id: &str) -> Option<ConnId> {
    hex::decode(hex_id).ok()?.try_into().ok()
}

fn close_frame(conn: ConnId) -> Message {
    Message::text(json!({ "t": "close", "c": hex::encode(conn) }).to_string())
}

/// One connection to the relay: true when it dropped, false once the share ended.
fn serve_room(app: &AppHandle, share: &str, room: &str, private: &[u8], mut ws: RelayWs) -> bool {
    let (out_tx, out_rx) = mpsc::sync_channel::<Out>(OUT_QUEUE);
    let mut guests: HashMap<ConnId, Inbox> = HashMap::new();
    // Guests this thread let go of, told to the relay ahead of everything queued:
    // it can't wait on its own full queue.
    let mut closing: Vec<ConnId> = Vec::new();
    let waker = out_tx.clone();
    let Ok(watch) = InboundWatch::start(ws.get_ref().tcp(), move || {
        !matches!(waker.try_send(Out::Wake), Err(TrySendError::Disconnected(_)))
    }) else {
        return true;
    };
    // The loop sleeps until a guest's session queues something, the relay sends
    // something (`watch`), or a second passes.
    let mut pace = Pace::new(POLL);
    let mut inbound = true;
    let mut woke = false;
    let mut checked = Instant::now();
    let mut pinged = Instant::now();
    loop {
        if checked.elapsed() >= CHECK_EVERY {
            checked = Instant::now();
            if !crate::tabshare::is_shared(share) {
                let _ = ws.send(Message::text(json!({ "t": "end" }).to_string()));
                let _ = ws.close(None);
                let _ = ws.flush();
                return false;
            }
        }
        if inbound || watch.arrived() {
            inbound = false;
            loop {
                let _ = ws.get_ref().tcp().set_nonblocking(true);
                let read = ws.read();
                let _ = ws.get_ref().tcp().set_nonblocking(false);
                match read {
                    Ok(Message::Binary(frame)) => forward(&mut guests, &frame, &mut closing),
                    Ok(Message::Text(text)) => announce(
                        app,
                        room,
                        private,
                        text.as_str(),
                        &mut guests,
                        &out_tx,
                        &mut closing,
                    ),
                    Ok(Message::Close(_)) => return true,
                    Ok(_) => {}
                    Err(e) if waiting(&e) => break,
                    Err(_) => return true,
                }
            }
            match ws.flush() {
                Err(e) if !waiting(&e) => return true,
                _ => {}
            }
            watch.resume();
        }
        for conn in closing.drain(..) {
            if ws.write(close_frame(conn)).is_err() {
                return true;
            }
            pace.wrote();
        }
        let sent = drain(&out_rx, POLL, |out| match out {
            Out::Wake => {
                woke = true;
                Ok(())
            }
            out => send_out(&mut ws, &mut guests, &mut pace, out),
        });
        if sent.is_err() {
            return true;
        }
        if pinged.elapsed() >= KEEPALIVE {
            pinged = Instant::now();
            if ws.write(Message::Ping(Default::default())).is_err() {
                return true;
            }
            pace.wrote();
        }
        if pace.due(Instant::now()) {
            match ws.flush() {
                Err(e) if !waiting(&e) => return true,
                _ => {}
            }
        }
        // A wake the drain took may be the watch's: its bytes are read at the top.
        if std::mem::take(&mut woke) {
            continue;
        }
        match pace.wait(&out_rx) {
            Woke::Frame(out) => {
                if send_out(&mut ws, &mut guests, &mut pace, out).is_err() {
                    return true;
                }
            }
            Woke::Tick => {}
            Woke::Gone => return true,
        }
    }
}

fn send_out(
    ws: &mut RelayWs,
    guests: &mut HashMap<ConnId, Inbox>,
    pace: &mut Pace,
    out: Out,
) -> Result<(), ()> {
    let msg = match out {
        Out::Wake => return Ok(()),
        Out::Data(conn, bytes) => Message::binary([&conn[..], &bytes].concat()),
        Out::Close(conn) => {
            guests.remove(&conn);
            close_frame(conn)
        }
    };
    ws.write(msg).map_err(|_| ())?;
    pace.wrote();
    Ok(())
}

/// A browser's Noise message, handed to the session it belongs to.
fn forward(guests: &mut HashMap<ConnId, Inbox>, frame: &[u8], closing: &mut Vec<ConnId>) {
    let Some(conn) = frame.get(..CONN_LEN).and_then(|c| ConnId::try_from(c).ok()) else {
        return;
    };
    let Some(inbox) = guests.get(&conn) else {
        return;
    };
    let fits = frame.len() <= CONN_LEN + sharenoise::MAX_MESSAGE;
    if !fits || inbox.tx.try_send(frame[CONN_LEN..].to_vec()).is_err() {
        guests.remove(&conn);
        closing.push(conn);
    } else if let Some(wake) = inbox.wake.lock().unwrap().as_ref() {
        wake();
    }
}

/// The relay's word that a browser arrived in the room or left it.
fn announce(
    app: &AppHandle,
    room: &str,
    private: &[u8],
    text: &str,
    guests: &mut HashMap<ConnId, Inbox>,
    out: &SyncSender<Out>,
    closing: &mut Vec<ConnId>,
) {
    let Ok(v) = serde_json::from_str::<Value>(text) else {
        return;
    };
    let Some(conn) = v.get("c").and_then(Value::as_str).and_then(parse_conn) else {
        return;
    };
    match v.get("t").and_then(Value::as_str) {
        Some("open") if guests.len() >= MAX_GUESTS => closing.push(conn),
        Some("open") => {
            let (tx, rx) = mpsc::sync_channel(GUEST_QUEUE);
            let wake = Wake::default();
            guests.insert(
                conn,
                Inbox {
                    tx,
                    wake: wake.clone(),
                },
            );
            let app = app.clone();
            let room = room.to_string();
            let private = Zeroizing::new(private.to_vec());
            let out = out.clone();
            std::thread::spawn(move || welcome(app, &room, &private, conn, rx, wake, out));
        }
        Some("close") => {
            guests.remove(&conn);
        }
        _ => {}
    }
}

#[cfg(test)]
#[path = "sharerelay_tests.rs"]
mod tests;
