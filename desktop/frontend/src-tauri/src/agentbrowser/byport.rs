// A Chrome reached by its debugging port on loopback: the agent browser on
// Windows, where Chrome isn't given a pipe, and one an older lpm left running.

use super::lpmtab::{answer_to, drain, Tab};
use super::reach::ANSWER_WAIT;
use super::Visit;
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
use std::time::{Duration, Instant};
use tungstenite::{Message, WebSocket};

const REFUSED: &str = "the agent browser isn't answering";

/// `/devtools/browser/<id>`, which is different in every run of Chrome.
pub fn browser_path(port: u16) -> Option<String> {
    let body = http_within(port, "/json/version", Duration::from_secs(3))?;
    let version: Value = serde_json::from_str(&body).ok()?;
    let address = version["webSocketDebuggerUrl"].as_str()?;
    address
        .find("/devtools/")
        .map(|at| address[at..].to_string())
}

/// One command to the browser itself.
pub fn call(port: u16, method: &str, params: Value, wait: Duration) -> Result<Value, String> {
    let path = browser_path(port).ok_or(REFUSED)?;
    let stream = connect(port, wait).ok_or(REFUSED)?;
    let (socket, _) = tungstenite::client(format!("ws://127.0.0.1:{port}{path}"), stream)
        .map_err(|e| e.to_string())?;
    let mut browser = Commands::on(socket);
    let answer = browser.call(method, params, wait);
    let _ = browser.socket.close(None);
    answer
}

/// The open pages' ids.
pub fn pages(port: u16) -> Option<Vec<String>> {
    let body = http_within(port, "/json/list", Duration::from_secs(3))?;
    let all: Vec<Value> = serde_json::from_str(&body).ok()?;
    Some(
        all.iter()
            .filter(|t| t["type"] == "page")
            .filter_map(|t| t["id"].as_str().map(str::to_owned))
            .collect(),
    )
}

fn connect(port: u16, wait: Duration) -> Option<TcpStream> {
    let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    let stream = TcpStream::connect_timeout(&addr, Duration::from_millis(500)).ok()?;
    stream.set_read_timeout(Some(wait)).ok()?;
    stream.set_write_timeout(Some(wait)).ok()?;
    Some(stream)
}

/// A 200 reply's body from Chrome's debugging HTTP server. It keeps the
/// connection open whatever the request says, so the body ends at its length.
pub(super) fn http_within(port: u16, target: &str, wait: Duration) -> Option<String> {
    let mut stream = connect(port, wait)?;
    write!(
        stream,
        "GET {target} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
    )
    .ok()?;
    let mut raw = Vec::new();
    let mut buf = [0u8; 8192];
    loop {
        if let Some(end) = raw.windows(4).position(|w| w == b"\r\n\r\n") {
            let head = String::from_utf8_lossy(&raw[..end]).into_owned();
            let length: usize = super::gateway::header(&head, "content-length")?
                .parse()
                .ok()?;
            if raw.len() >= end + 4 + length {
                let body = &raw[end + 4..end + 4 + length];
                return head
                    .starts_with("HTTP/1.1 200")
                    .then(|| String::from_utf8_lossy(body).into_owned());
            }
        }
        match stream.read(&mut buf) {
            Ok(0) | Err(_) => return None,
            Ok(n) => raw.extend_from_slice(&buf[..n]),
        }
    }
}

/// Commands over one WebSocket, and the events heard meanwhile.
struct Commands {
    socket: WebSocket<TcpStream>,
    next: u64,
    events: Vec<Value>,
}

impl Commands {
    fn on(socket: WebSocket<TcpStream>) -> Commands {
        Commands {
            socket,
            next: 0,
            events: Vec::new(),
        }
    }

    fn call(&mut self, method: &str, params: Value, wait: Duration) -> Result<Value, String> {
        self.next += 1;
        let id = self.next;
        let message = json!({ "id": id, "method": method, "params": params });
        self.socket
            .send(Message::text(message.to_string()))
            .map_err(|_| "the tab closed".to_string())?;
        let deadline = Instant::now() + wait;
        answer_to(id, &mut self.events, || read(&mut self.socket, deadline))
    }
}

/// The next message by `deadline`, null for one that isn't text.
fn read(socket: &mut WebSocket<TcpStream>, deadline: Instant) -> Option<Value> {
    let left = deadline.checked_duration_since(Instant::now())?;
    let _ = socket
        .get_ref()
        .set_read_timeout(Some(left.max(Duration::from_millis(1))));
    match socket.read() {
        Ok(Message::Text(text)) => serde_json::from_str(&text).ok(),
        Ok(_) => Some(Value::Null),
        Err(_) => None,
    }
}

/// A tab of lpm's own, on its page's WebSocket.
pub struct PortTab {
    page: Commands,
    port: u16,
    id: String,
    _visit: Option<Visit>,
}

impl PortTab {
    pub fn connect(port: u16, id: &str, visit: Option<Visit>) -> Result<PortTab, String> {
        let address = format!("ws://127.0.0.1:{port}/devtools/page/{id}");
        let stream = connect(port, ANSWER_WAIT).ok_or(REFUSED)?;
        let (socket, _) = tungstenite::client(address, stream).map_err(|e| e.to_string())?;
        Ok(PortTab {
            page: Commands::on(socket),
            port,
            id: id.to_string(),
            _visit: visit,
        })
    }
}

impl Tab for PortTab {
    fn call(&mut self, method: &str, params: Value) -> Result<Value, String> {
        self.page.call(method, params, ANSWER_WAIT)
    }

    fn events(&mut self, wait: Duration) -> Vec<Value> {
        let deadline = Instant::now() + wait;
        let Commands { socket, events, .. } = &mut self.page;
        let heard = drain(events, || read(socket, deadline));
        // A closed tab answers at once: a caller listening on waits all the same.
        if !socket.can_read() {
            std::thread::sleep(deadline.saturating_duration_since(Instant::now()));
        }
        heard
    }

    fn close(mut self: Box<Self>) {
        let _ = self.page.socket.close(None);
        let target = format!("/json/close/{}", self.id);
        let _ = http_within(self.port, &target, Duration::from_secs(3));
    }
}
