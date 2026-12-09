// A tab lpm drives itself, in a project's agent browser or, in My Chrome mode,
// through the extension: to type a saved login in (logins/fill), or to watch the
// person sign in so it can offer to save what they typed (logins/capture).
use super::{chrome, Slot, Visit};
use serde_json::{json, Value};
use std::net::TcpStream;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tungstenite::{Message, WebSocket};

const ANSWER_WAIT: Duration = Duration::from_secs(20);

pub trait Tab: Send {
    /// A CDP command on the tab's page.
    fn call(&mut self, method: &str, params: Value) -> Result<Value, String>;
    /// The page's events within `wait`, for a tab that hears them.
    fn events(&mut self, wait: Duration) -> Vec<Value>;
    fn close(self: Box<Self>);
}

/// A tab of its own in the project's browser, at `url`.
pub fn open(project: &str, url: &str) -> Result<Box<dyn Tab>, String> {
    let slot = super::slot_for(project)?;
    if super::mychrome::uses(&slot.owner) {
        return super::mychrome::lpm_tab(&slot.owner, url);
    }
    let visit = slot.visit();
    let (port, _) = slot.ensure(None)?;
    let made = open_behind(port, url)?;
    CdpTab::connect(port, &made, Some(visit)).map(|tab| Box::new(tab) as Box<dyn Tab>)
}

/// A tab behind the window's others, so lpm signing an agent in never brings
/// Chrome in front of what the person is doing (`/json/new` would).
fn open_behind(port: u16, url: &str) -> Result<Value, String> {
    const REFUSED: &str = "the agent browser didn't open a tab";
    let version = chrome::http_within(port, "GET", "/json/version", ANSWER_WAIT)
        .and_then(|body| serde_json::from_str::<Value>(&body).ok())
        .ok_or(REFUSED)?;
    let path = version["webSocketDebuggerUrl"]
        .as_str()
        .and_then(|address| address.find("/devtools/").map(|at| &address[at..]))
        .ok_or(REFUSED)?;
    let stream = chrome::connect(port, ANSWER_WAIT).ok_or(REFUSED)?;
    let (mut socket, _) = tungstenite::client(format!("ws://127.0.0.1:{port}{path}"), stream)
        .map_err(|e| e.to_string())?;
    let ask = json!({
        "id": 1,
        "method": "Target.createTarget",
        "params": { "url": url, "background": true },
    });
    socket
        .send(Message::text(ask.to_string()))
        .map_err(|_| REFUSED.to_string())?;
    let made = loop {
        match socket.read() {
            Ok(Message::Text(text)) => {
                let reply: Value = serde_json::from_str(&text).unwrap_or_default();
                if reply["id"] == 1 {
                    break reply["result"]["targetId"]
                        .as_str()
                        .map(|id| json!({ "id": id }));
                }
            }
            Ok(_) => {}
            Err(_) => break None,
        }
    };
    let _ = socket.close(None);
    made.ok_or_else(|| REFUSED.to_string())
}

/// A tab of a Chrome the caller started, for tests that drive a real one.
#[cfg(test)]
pub fn attach(port: u16, target: &Value) -> Result<Box<dyn Tab>, String> {
    CdpTab::connect(port, target, None).map(|tab| Box::new(tab) as Box<dyn Tab>)
}

/// Show `url` where the person signs in, and hand back that tab when lpm can
/// watch it: in the agent browser, not in the person's own Chrome.
pub fn show_for_signin(project: &str, url: &str) -> Result<Option<Box<dyn Tab>>, String> {
    let slot = super::slot_for(project)?;
    if super::mychrome::uses(&slot.owner) {
        super::mychrome::show(url)?;
        return Ok(None);
    }
    let before = slot
        .running()
        .then(|| pages(&slot))
        .flatten()
        .unwrap_or_default();
    slot.open(Some(url))?;
    let deadline = Instant::now() + Duration::from_secs(5);
    while Instant::now() < deadline {
        let fresh = pages(&slot)
            .unwrap_or_default()
            .into_iter()
            .find(|page| !before.iter().any(|b| b["id"] == page["id"]));
        if let Some(page) = fresh {
            let port = slot
                .state()
                .chrome
                .as_ref()
                .map(|c| c.port)
                .unwrap_or_default();
            return CdpTab::connect(port, &page, Some(slot.visit()))
                .map(|tab| Some(Box::new(tab) as Box<dyn Tab>));
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    Ok(None)
}

fn pages(slot: &Arc<Slot>) -> Option<Vec<Value>> {
    let port = slot.state().chrome.as_ref()?.port;
    let body = chrome::http_within(port, "GET", "/json/list", Duration::from_secs(3))?;
    let all: Vec<Value> = serde_json::from_str(&body).ok()?;
    Some(all.into_iter().filter(|t| t["type"] == "page").collect())
}

struct CdpTab {
    socket: WebSocket<TcpStream>,
    port: u16,
    id: String,
    next: u64,
    events: Vec<Value>,
    _visit: Option<Visit>,
}

impl CdpTab {
    fn connect(port: u16, target: &Value, visit: Option<Visit>) -> Result<CdpTab, String> {
        let id = target["id"]
            .as_str()
            .ok_or("Chrome named no tab")?
            .to_string();
        let address = format!("ws://127.0.0.1:{port}/devtools/page/{id}");
        let stream =
            chrome::connect(port, ANSWER_WAIT).ok_or("the agent browser isn't answering")?;
        let (socket, _) = tungstenite::client(address, stream).map_err(|e| e.to_string())?;
        Ok(CdpTab {
            socket,
            port,
            id,
            next: 0,
            events: Vec::new(),
            _visit: visit,
        })
    }

    fn read(&mut self, wait: Duration) -> Option<Value> {
        let _ = self
            .socket
            .get_ref()
            .set_read_timeout(Some(wait.max(Duration::from_millis(1))));
        match self.socket.read() {
            Ok(Message::Text(text)) => serde_json::from_str(&text).ok(),
            Ok(_) => Some(Value::Null),
            Err(_) => None,
        }
    }
}

impl Tab for CdpTab {
    fn call(&mut self, method: &str, params: Value) -> Result<Value, String> {
        self.next += 1;
        let id = self.next;
        let message = json!({ "id": id, "method": method, "params": params });
        self.socket
            .send(Message::text(message.to_string()))
            .map_err(|_| "the tab closed".to_string())?;
        let deadline = Instant::now() + ANSWER_WAIT;
        while let Some(left) = deadline.checked_duration_since(Instant::now()) {
            let Some(reply) = self.read(left) else {
                break;
            };
            if reply["id"].as_u64() == Some(id) {
                return match reply.get("error") {
                    Some(error) => Err(error["message"]
                        .as_str()
                        .unwrap_or("Chrome refused")
                        .to_string()),
                    None => Ok(reply["result"].clone()),
                };
            }
            if reply.get("method").is_some() {
                self.events.push(reply);
            }
        }
        Err("the tab stopped answering".into())
    }

    fn events(&mut self, wait: Duration) -> Vec<Value> {
        let deadline = Instant::now() + wait;
        while let Some(left) = deadline.checked_duration_since(Instant::now()) {
            match self.read(left) {
                Some(event) if event.get("method").is_some() => self.events.push(event),
                Some(_) => {}
                None => break,
            }
        }
        std::mem::take(&mut self.events)
    }

    fn close(mut self: Box<Self>) {
        let _ = self.socket.close(None);
        let _ = chrome::http_within(
            self.port,
            "GET",
            &format!("/json/close/{}", self.id),
            Duration::from_secs(3),
        );
    }
}
