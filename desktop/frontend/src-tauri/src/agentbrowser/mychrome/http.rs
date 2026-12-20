// LPM_BROWSER for a project in My Chrome mode: the HTTP endpoints of Chrome's
// debugging port (/json/version, /json/list, /json/new) and its browser
// WebSocket, answered from lpm, which reaches Chrome through the extension.

use super::{agent, bridge, tabs};
use crate::agentbrowser::gateway::{host, refuse, send_json, upgrade};
use serde_json::json;
use std::net::TcpStream;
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
