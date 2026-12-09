// The loopback port in LPM_BROWSER. Each connection starts the project's Chrome
// if it isn't running and is then passed through to Chrome's own debugging port
// untouched. Chrome builds the WebSocket address it hands out from the request's
// Host header, so clients that read /json/version keep coming back here. A
// project in My Chrome mode is answered by `mychrome` instead.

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
    let Some(head) = read_head(&mut client) else {
        return;
    };
    if from_a_web_page(&head) {
        return refuse(
            client,
            "403 Forbidden",
            "web pages can't use the agent browser",
        );
    }
    if super::mychrome::uses(&slot.owner) {
        return super::mychrome::serve(client, &head, &slot.owner, slot.port);
    }
    let _visit = slot.visit();
    let chrome = slot.ensure(None).and_then(|(port, _)| {
        let mut chrome = TcpStream::connect((Ipv4Addr::LOCALHOST, port))
            .map_err(|e| format!("reach Chrome: {e}"))?;
        chrome
            .write_all(&head)
            .map_err(|e| format!("reach Chrome: {e}"))?;
        Ok(chrome)
    });
    match chrome {
        Ok(chrome) => relay(client, chrome),
        Err(why) => refuse(client, "503 Service Unavailable", &why),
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
/// neither. Turning those away means a site you visit can't start Chrome.
fn from_a_web_page(head: &[u8]) -> bool {
    String::from_utf8_lossy(head).lines().skip(1).any(|line| {
        line.split_once(':').is_some_and(|(name, _)| {
            let name = name.trim();
            name.eq_ignore_ascii_case("origin") || name.eq_ignore_ascii_case("sec-fetch-site")
        })
    })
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

/// Say why, as a reply any HTTP or WebSocket client shows.
pub(super) fn refuse(mut client: TcpStream, status: &str, why: &str) {
    let body = format!("lpm agent browser: {why}\n");
    let _ = write!(
        client,
        "HTTP/1.1 {status}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = client.shutdown(Shutdown::Both);
}

#[cfg(test)]
mod tests {
    use super::from_a_web_page;

    #[test]
    fn turns_away_requests_a_web_page_made() {
        let agent = b"GET /json/version HTTP/1.1\r\nhost: 127.0.0.1:5\r\nsec-fetch-mode: cors\r\nuser-agent: node\r\n\r\n";
        assert!(!from_a_web_page(agent));
        let page = b"GET /json/version HTTP/1.1\r\nHost: 127.0.0.1:5\r\nSec-Fetch-Site: cross-site\r\n\r\n";
        assert!(from_a_web_page(page));
        let socket = b"GET /devtools/browser/x HTTP/1.1\r\nHost: 127.0.0.1:5\r\nOrigin: https://evil.example\r\nUpgrade: websocket\r\n\r\n";
        assert!(from_a_web_page(socket));
    }
}
