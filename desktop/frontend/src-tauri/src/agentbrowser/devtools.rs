// What Chrome's debugging port would answer, for a Chrome that has none: the
// HTTP endpoints agents' tools look a browser up with, and the browser's and
// each page's WebSocket, carried over lpm's own pipe to it (pipe.rs).

use super::gateway::{host, refuse, send_json, upgrade};
use super::pipe::Link;
use super::reach::ANSWER_WAIT;
use super::wsio::{self, Frame};
use serde_json::{json, Value};
use std::net::TcpStream;
use std::sync::Arc;

const BROWSER_PATH: &str = "/devtools/browser";
const PAGE_PATH: &str = "/devtools/page/";
const SERVER_ERROR: &str = "500 Internal Server Error";

pub fn serve(client: TcpStream, head: &[u8], port: u16, link: &Arc<Link>) {
    let head = String::from_utf8_lossy(head).into_owned();
    let mut request = head.lines().next().unwrap_or_default().split_whitespace();
    let method = request.next().unwrap_or_default();
    let target = request.next().unwrap_or_default();
    let (path, query) = target.split_once('?').unwrap_or((target, ""));
    let path = path.trim_end_matches('/');
    let host = host(&head, port);
    if upgrade(&head) {
        let page = path.strip_prefix(PAGE_PATH);
        if page.is_none() && !path.starts_with(BROWSER_PATH) {
            return refuse(client, "404 Not Found", "no such endpoint");
        }
        return connect(client, &head, page, link);
    }
    let reply =
        match path {
            "/json/version" => version(link, &host),
            "/json" | "/json/list" => targets(link).map(|all| {
                all.iter()
                    .map(|info| listed(info, &host))
                    .collect::<Vec<_>>()
                    .into()
            }),
            "/json/new" if method != "PUT" => {
                return refuse(client, "405 Method Not Allowed", "use PUT to open a tab")
            }
            "/json/new" => open(link, query, &host),
            _ => match path
                .strip_prefix("/json/")
                .and_then(|rest| rest.split_once('/'))
            {
                Some(("activate", id)) => on_target(link, "Target.activateTarget", id),
                Some(("close", id)) => on_target(link, "Target.closeTarget", id),
                _ => return refuse(
                    client,
                    "404 Not Found",
                    "no such endpoint (for the protocol's description, use the copy your DevTools \
                     client comes with)",
                ),
            },
        };
    match reply {
        Ok(body) => send_json(client, &body),
        Err(why) => refuse(client, SERVER_ERROR, &why),
    }
}

/// Carry one agent's WebSocket until either side ends it.
fn connect(client: TcpStream, head: &str, page: Option<&str>, link: &Arc<Link>) {
    if let Some(id) = page {
        let known = targets(link).is_ok_and(|all| all.iter().any(|info| info["targetId"] == id));
        if !known {
            return refuse(client, "404 Not Found", &format!("No such target id: {id}"));
        }
    }
    let Ok((mut reader, out)) = wsio::accept(client, head) else {
        return;
    };
    let Ok(agent) = link.join(page, out.clone()) else {
        let _ = out.send(Frame::Close);
        return;
    };
    while let Some(text) = reader.next() {
        link.forward(&agent, &text);
    }
    link.leave(&agent);
    let _ = out.send(Frame::Close);
}

fn version(link: &Link, host: &str) -> Result<Value, String> {
    let version = link.call("Browser.getVersion", json!({}), ANSWER_WAIT)?;
    Ok(json!({
        "Browser": version["product"],
        "Protocol-Version": version["protocolVersion"],
        "User-Agent": version["userAgent"],
        "V8-Version": version["jsVersion"],
        "WebKit-Version": format!("537.36 ({})", version["revision"].as_str().unwrap_or_default()),
        "webSocketDebuggerUrl": format!("ws://{host}{BROWSER_PATH}/{}", link.id),
    }))
}

/// The pages, frames and workers the browser has, as it describes them.
pub fn targets(link: &Link) -> Result<Vec<Value>, String> {
    let mut found = link.call("Target.getTargets", json!({}), ANSWER_WAIT)?;
    Ok(match found["targetInfos"].take() {
        Value::Array(all) => all,
        _ => Vec::new(),
    })
}

fn listed(info: &Value, host: &str) -> Value {
    let id = info["targetId"].as_str().unwrap_or_default();
    let mut entry = json!({
        "description": "",
        "id": id,
        "title": info["title"],
        "type": info["type"],
        "url": info["url"],
        "webSocketDebuggerUrl": format!("ws://{host}{PAGE_PATH}{id}"),
    });
    if let Some(parent) = info.get("parentFrameId").filter(|p| p.is_string()) {
        entry["parentId"] = parent.clone();
    }
    entry
}

fn open(link: &Link, query: &str, host: &str) -> Result<Value, String> {
    let url = urlencoding::decode(query)
        .map(|url| url.into_owned())
        .unwrap_or_default();
    let url = if url.is_empty() { "about:blank" } else { &url };
    let made = link.call("Target.createTarget", json!({ "url": url }), ANSWER_WAIT)?;
    let info = link.call(
        "Target.getTargetInfo",
        json!({ "targetId": made["targetId"] }),
        ANSWER_WAIT,
    )?;
    Ok(listed(&info["targetInfo"], host))
}

fn on_target(link: &Link, method: &str, id: &str) -> Result<Value, String> {
    link.call(method, json!({ "targetId": id }), ANSWER_WAIT)
        .map(|_| json!({}))
        .map_err(|_| format!("No such target id: {id}"))
}
