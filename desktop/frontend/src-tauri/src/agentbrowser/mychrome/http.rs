// LPM_BROWSER for a project in My Chrome mode: the HTTP endpoints of Chrome's
// debugging port (/json/version, /json/list, /json/new) and its browser
// WebSocket, answered from lpm, which reaches Chrome through the extension.

use super::{agent, bridge, tabs};
use crate::agentbrowser::gateway::{header, refuse};
use serde_json::{json, Value};
use std::io::Write;
use std::net::{Shutdown, TcpStream};
use std::time::Duration;

/// After lpm or Chrome starts, the extension takes a moment to connect: up to
/// Chrome's 30-second alarm when its worker was asleep. Playwright gives up at 30.
pub(super) const LINK_WAIT: Duration = Duration::from_secs(25);

pub(super) const NOT_CONNECTED: &str = "your Chrome isn't connected to lpm: open Chrome in the profile that has the lpm extension (`lpm browser extension` shows how to add it)";

pub fn serve(client: TcpStream, head: &[u8], owner: &str, port: u16) {
    let head = String::from_utf8_lossy(head).into_owned();
    let mut request = head.lines().next().unwrap_or_default().split_whitespace();
    let method = request.next().unwrap_or_default();
    let target = request.next().unwrap_or_default();
    let (path, query) = target.split_once('?').unwrap_or((target, ""));
    let path = path.trim_end_matches('/');
    if let Err(why) = bridge::ensure() {
        return refuse(client, "503 Service Unavailable", &why);
    }
    let Some(link) = bridge::wait_for_link(LINK_WAIT) else {
        return refuse(client, "503 Service Unavailable", NOT_CONNECTED);
    };
    let host = host(&head, port);
    match path {
        "/json/version" => send_json(
            client,
            &json!({
                "Browser": link.product,
                "Protocol-Version": "1.3",
                "User-Agent": link.user_agent,
                "V8-Version": "",
                "WebKit-Version": "",
                "webSocketDebuggerUrl": format!("ws://{host}/devtools/browser/{}", link.browser_id),
            }),
        ),
        "/json" | "/json/list" => send_json(client, &tabs::listing(owner)),
        "/json/new" if method == "PUT" => {
            let url = urlencoding::decode(query)
                .map(|u| u.into_owned())
                .unwrap_or_default();
            match super::open(owner, (!url.is_empty()).then_some(url.as_str()), false) {
                Ok(info) => send_json(client, &info),
                Err(why) => refuse(client, "500 Internal Server Error", &why),
            }
        }
        _ if path.starts_with("/devtools/browser") && upgrade(&head) => {
            agent::run(client, &head, owner, link);
        }
        _ => refuse(
            client,
            "404 Not Found",
            "lpm's agent browser has no such endpoint",
        ),
    }
}

fn upgrade(head: &str) -> bool {
    header(head, "upgrade").is_some_and(|value| value.eq_ignore_ascii_case("websocket"))
}

/// The address the client used, as Chrome does, when it's this computer's.
fn host(head: &str, port: u16) -> String {
    header(head, "host")
        .filter(|host| {
            let name = host.rsplit_once(':').map_or(*host, |(name, _)| name);
            matches!(name, "127.0.0.1" | "localhost" | "[::1]")
        })
        .map(str::to_owned)
        .unwrap_or_else(|| format!("127.0.0.1:{port}"))
}

fn send_json(mut client: TcpStream, body: &Value) {
    let body = body.to_string();
    let _ = write!(
        client,
        "HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=UTF-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = client.shutdown(Shutdown::Both);
}

#[cfg(test)]
mod tests {
    use super::host;

    #[test]
    fn hands_back_the_address_the_client_used() {
        let head = "GET /json/version HTTP/1.1\r\nHost: localhost:5000\r\n\r\n";
        assert_eq!(host(head, 5000), "localhost:5000");
        let head = "GET /json/version HTTP/1.1\r\nHost: evil.example:5000\r\n\r\n";
        assert_eq!(host(head, 5000), "127.0.0.1:5000");
        assert_eq!(host("GET / HTTP/1.1\r\n\r\n", 7), "127.0.0.1:7");
    }
}
