// The loopback port in LPM_BROWSER, for this account's programs only. Each
// connection starts the project's Chrome if it isn't running, and is then
// answered over lpm's pipe to it (devtools.rs). Windows' Chrome has a debugging
// port instead, which connections are passed through to untouched; it builds the
// WebSocket address it hands out from the request's Host header, so clients that
// read /json/version keep coming back here. A project in My Chrome mode is
// answered by `mychrome` instead.

use super::reach::Reach;
use super::Slot;
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, Shutdown, TcpListener, TcpStream};
use std::sync::Arc;
use std::time::Duration;

const HEAD_WAIT: Duration = Duration::from_secs(10);
const HEAD_LIMIT: usize = 64 * 1024;

/// The port this project family had before, so an agent's saved MCP setup keeps
/// working; any free port when that one is taken.
pub fn bind(preferred: Option<u16>) -> io::Result<TcpListener> {
    if let Some(port) = preferred {
        if let Ok(listener) = TcpListener::bind((Ipv4Addr::LOCALHOST, port)) {
            return Ok(listener);
        }
    }
    TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
}

pub fn serve(listener: TcpListener, slot: Arc<Slot>) {
    std::thread::spawn(move || {
        for client in listener.incoming().flatten() {
            let slot = slot.clone();
            std::thread::spawn(move || pass(client, &slot));
        }
    });
}

fn pass(mut client: TcpStream, slot: &Arc<Slot>) {
    const FORBIDDEN: &str = "403 Forbidden";
    if !crate::loopbackpeer::same_account(&client) {
        return refuse(
            client,
            FORBIDDEN,
            "only programs of the account lpm runs as can use it",
        );
    }
    let Some(head) = read_head(&mut client) else {
        return;
    };
    if from_a_web_page(&head) {
        return refuse(client, FORBIDDEN, "web pages can't use the agent browser");
    }
    if super::mychrome::uses(&slot.owner) {
        return super::mychrome::serve(client, &head, &slot.owner, slot.port);
    }
    let _visit = slot.visit();
    match slot.ensure(None) {
        #[cfg(unix)]
        Ok((Reach::Pipe(link), _)) => super::devtools::serve(client, &head, slot.port, &link),
        Ok((Reach::Port(port), _)) => through(client, &head, port),
        Err(why) => refuse(client, "503 Service Unavailable", &why),
    }
}

/// Pass a connection on to Chrome's own debugging port.
fn through(client: TcpStream, head: &[u8], port: u16) {
    let reached = TcpStream::connect((Ipv4Addr::LOCALHOST, port)).and_then(|mut chrome| {
        chrome.write_all(head)?;
        Ok(chrome)
    });
    match reached {
        Ok(chrome) => relay(client, chrome),
        Err(e) => refuse(
            client,
            "503 Service Unavailable",
            &format!("reach Chrome: {e}"),
        ),
    }
}

/// The request's head, and whatever came with it, read before anything starts.
pub(super) fn read_head(client: &mut TcpStream) -> Option<Vec<u8>> {
    client.set_read_timeout(Some(HEAD_WAIT)).ok()?;
    let mut head = Vec::new();
    let mut buf = [0u8; 4096];
    while !head.windows(4).any(|w| w == b"\r\n\r\n") {
        if head.len() > HEAD_LIMIT {
            return None;
        }
        match client.read(&mut buf) {
            Ok(0) | Err(_) => return None,
            Ok(n) => head.extend_from_slice(&buf[..n]),
        }
    }
    client.set_read_timeout(None).ok()?;
    Some(head)
}

/// A browser marks every request a page makes to this computer with Origin or
/// Sec-Fetch-Site; agents' tools (Playwright, Node's fetch, CDP libraries) send
/// neither. Turning those away, and names other than this computer's, means a
/// site you visit can't start Chrome.
fn from_a_web_page(head: &[u8]) -> bool {
    let head = String::from_utf8_lossy(head);
    let marked = ["origin", "sec-fetch-site"]
        .iter()
        .any(|name| header(&head, name).is_some());
    marked || header(&head, "host").is_some_and(|host| !this_computer(host))
}

/// Copy both ways. The client's end of input is passed on as a half-close; once
/// Chrome is done the client is closed outright, as nothing more can come.
fn relay(client: TcpStream, chrome: TcpStream) {
    let _ = client.set_nodelay(true);
    let _ = chrome.set_nodelay(true);
    let (Ok(client_in), Ok(chrome_out)) = (client.try_clone(), chrome.try_clone()) else {
        return;
    };
    let upstream = std::thread::spawn(move || {
        let _ = io::copy(&mut &client_in, &mut &chrome_out);
        let _ = chrome_out.shutdown(Shutdown::Write);
    });
    let _ = io::copy(&mut &chrome, &mut &client);
    let _ = client.shutdown(Shutdown::Both);
    let _ = upstream.join();
}

/// The value of the request header `name` in `head`.
pub(super) fn header<'a>(head: &'a str, name: &str) -> Option<&'a str> {
    head.lines().skip(1).find_map(|line| {
        let (key, value) = line.split_once(':')?;
        key.trim()
            .eq_ignore_ascii_case(name)
            .then_some(value.trim())
    })
}

/// Whether the client asks for a WebSocket.
pub(super) fn upgrade(head: &str) -> bool {
    header(head, "upgrade").is_some_and(|value| value.eq_ignore_ascii_case("websocket"))
}

/// The address the client used, as Chrome does, when it's this computer's.
pub(super) fn host(head: &str, port: u16) -> String {
    header(head, "host")
        .filter(|host| this_computer(host))
        .map(str::to_owned)
        .unwrap_or_else(|| format!("127.0.0.1:{port}"))
}

pub(super) fn send_json(client: TcpStream, body: &serde_json::Value) {
    let kind = "application/json; charset=UTF-8";
    reply(client, "200 OK", kind, &body.to_string());
}

/// Whether a Host header names this computer. A web page can point a name of its
/// own at 127.0.0.1, and then its requests look like any other program's.
fn this_computer(host: &str) -> bool {
    let name = match host.rsplit_once(':') {
        Some((name, port)) if port.bytes().all(|b| b.is_ascii_digit()) => name,
        _ => host,
    };
    name.eq_ignore_ascii_case("localhost") || matches!(name, "127.0.0.1" | "[::1]")
}

/// Say why, as a reply any HTTP or WebSocket client shows.
pub(super) fn refuse(client: TcpStream, status: &str, why: &str) {
    let body = format!("lpm agent browser: {why}\n");
    reply(client, status, "text/plain; charset=utf-8", &body);
}

fn reply(mut client: TcpStream, status: &str, kind: &str, body: &str) {
    let _ = write!(
        client,
        "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = client.shutdown(Shutdown::Both);
}

#[cfg(test)]
mod tests {
    use super::{from_a_web_page, host};

    #[test]
    fn turns_away_requests_a_web_page_made() {
        let agent = b"GET /json/version HTTP/1.1\r\nhost: 127.0.0.1:5\r\nsec-fetch-mode: cors\r\nuser-agent: node\r\n\r\n";
        assert!(!from_a_web_page(agent));
        let page = b"GET /json/version HTTP/1.1\r\nHost: 127.0.0.1:5\r\nSec-Fetch-Site: cross-site\r\n\r\n";
        assert!(from_a_web_page(page));
        let socket = b"GET /devtools/browser/x HTTP/1.1\r\nHost: 127.0.0.1:5\r\nOrigin: https://evil.example\r\nUpgrade: websocket\r\n\r\n";
        assert!(from_a_web_page(socket));
    }

    #[test]
    fn turns_away_a_name_a_web_page_pointed_here() {
        let rebound = b"GET /json/list HTTP/1.1\r\nHost: evil.example:5\r\n\r\n";
        assert!(from_a_web_page(rebound));
        for name in [
            "127.0.0.1:5",
            "localhost:5",
            "LOCALHOST",
            "[::1]:5",
            "[::1]",
        ] {
            let head = format!("GET /json/list HTTP/1.1\r\nHost: {name}\r\n\r\n");
            assert!(!from_a_web_page(head.as_bytes()), "{name}");
        }
    }

    #[test]
    fn hands_back_the_address_the_client_used() {
        let head = "GET /json/version HTTP/1.1\r\nHost: localhost:5000\r\n\r\n";
        assert_eq!(host(head, 5000), "localhost:5000");
        let head = "GET /json/version HTTP/1.1\r\nHost: evil.example:5000\r\n\r\n";
        assert_eq!(host(head, 5000), "127.0.0.1:5000");
        assert_eq!(host("GET / HTTP/1.1\r\n\r\n", 7), "127.0.0.1:7");
    }
}
