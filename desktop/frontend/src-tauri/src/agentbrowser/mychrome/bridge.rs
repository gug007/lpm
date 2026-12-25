// Where the lpm extension in the person's Chrome connects: a loopback WebSocket
// on a port kept in browser/bridge.json, with a secret only the extension's
// folder holds. One Chrome profile at a time; another is told it's busy.

use super::{tabs, write_extension};
use crate::agentbrowser::gateway;
use crate::agentbrowser::wsio::{self, Frame, Out, Reader};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::net::TcpStream;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Condvar, Mutex, OnceLock};
use std::time::Duration;

const FILE: &str = "bridge.json";
const ANSWER_WAIT: Duration = Duration::from_secs(20);
const HELLO_WAIT: Duration = Duration::from_secs(5);

struct Bridge {
    token: String,
    link: Mutex<Option<Arc<Link>>>,
    linked: Condvar,
}

static BRIDGE: OnceLock<Bridge> = OnceLock::new();
static STARTING: Mutex<()> = Mutex::new(());

/// One connection from the extension.
pub struct Link {
    out: Out,
    next: AtomicU64,
    pending: Mutex<HashMap<u64, Pending>>,
    pub product: String,
    pub user_agent: String,
    pub browser_id: String,
}

enum Pending {
    Call(mpsc::Sender<Result<Value, String>>),
    Agent(ReplyTo),
    Ignore,
}

/// Where the answer to an agent's command goes, under the agent's own id.
pub struct ReplyTo {
    pub out: Out,
    pub id: Value,
    pub session: Option<String>,
}

impl ReplyTo {
    pub fn send(self, answer: Result<Value, Value>) {
        let mut message = match answer {
            Ok(result) => json!({ "id": self.id, "result": result }),
            Err(error) => json!({ "id": self.id, "error": error }),
        };
        if let Some(session) = self.session {
            message["sessionId"] = session.into();
        }
        let _ = self.out.send(Frame::Text(message.to_string()));
    }
}

impl Link {
    /// Ask the extension and wait for its answer.
    pub fn call(&self, method: &str, params: Value) -> Result<Value, String> {
        let (tx, rx) = mpsc::channel();
        let id = self.post(method, params, Pending::Call(tx))?;
        rx.recv_timeout(ANSWER_WAIT).unwrap_or_else(|_| {
            self.pending.lock().unwrap().remove(&id);
            Err("Chrome didn't answer".into())
        })
    }

    /// Ask the extension without waiting for its answer.
    pub fn notify(&self, method: &str, params: Value) {
        let _ = self.post(method, params, Pending::Ignore);
    }

    /// Run an agent's command on a tab (or a frame or worker in it), answering
    /// the agent directly when Chrome does.
    pub fn forward(
        &self,
        tab: i64,
        session: Option<&str>,
        method: &str,
        params: Value,
        reply: ReplyTo,
    ) {
        let params =
            json!({ "tabId": tab, "sessionId": session, "method": method, "params": params });
        let _ = self.post("cdp", params, Pending::Agent(reply));
    }

    fn post(&self, method: &str, params: Value, pending: Pending) -> Result<u64, String> {
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        self.pending.lock().unwrap().insert(id, pending);
        let message = json!({ "id": id, "method": method, "params": params }).to_string();
        if self.out.send(Frame::Text(message)).is_err() {
            if let Some(Pending::Agent(reply)) = self.pending.lock().unwrap().remove(&id) {
                reply.send(Err(gone()));
            }
            return Err("Chrome disconnected".into());
        }
        Ok(id)
    }

    fn answered(&self, id: u64, answer: Result<Value, Value>) {
        match self.pending.lock().unwrap().remove(&id) {
            Some(Pending::Call(tx)) => {
                let _ = tx.send(answer.map_err(|e| {
                    e["message"]
                        .as_str()
                        .unwrap_or("Chrome refused")
                        .to_string()
                }));
            }
            Some(Pending::Agent(reply)) => reply.send(answer),
            Some(Pending::Ignore) | None => {}
        }
    }

    fn end(&self) {
        let _ = self.out.send(Frame::Close);
        for (_, pending) in self.pending.lock().unwrap().drain() {
            match pending {
                Pending::Call(tx) => {
                    let _ = tx.send(Err("Chrome disconnected".into()));
                }
                Pending::Agent(reply) => reply.send(Err(gone())),
                Pending::Ignore => {}
            }
        }
    }
}

fn gone() -> Value {
    json!({ "code": -32000, "message": "Chrome disconnected from lpm" })
}

/// Start listening, if not yet, and keep the extension's folder current.
pub fn ensure() -> Result<(), String> {
    if BRIDGE.get().is_some() {
        return Ok(());
    }
    let _starting = STARTING.lock().unwrap();
    if BRIDGE.get().is_some() {
        return Ok(());
    }
    let saved = load();
    let listener = gateway::bind(saved.as_ref().map(|s| s.0))
        .map_err(|e| format!("listen for the lpm extension: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let token = saved.map(|s| s.1).unwrap_or_else(new_token);
    save(port, &token)?;
    write_extension(port, &token)?;
    let _ = BRIDGE.set(Bridge {
        token,
        link: Mutex::new(None),
        linked: Condvar::new(),
    });
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            std::thread::spawn(move || welcome(stream));
        }
    });
    Ok(())
}

pub fn link() -> Option<Arc<Link>> {
    BRIDGE.get()?.link.lock().unwrap().clone()
}

/// The extension's connection, waiting up to `limit` for it, as when Chrome
/// was just opened or lpm just started and the extension hasn't come back.
pub fn wait_for_link(limit: Duration) -> Option<Arc<Link>> {
    let bridge = BRIDGE.get()?;
    let link = bridge.link.lock().unwrap();
    let (link, _) = bridge
        .linked
        .wait_timeout_while(link, limit, |link| link.is_none())
        .unwrap();
    link.clone()
}

fn welcome(mut stream: TcpStream) {
    let Some(bridge) = BRIDGE.get() else {
        return;
    };
    let Some(head) = gateway::read_head(&mut stream) else {
        return;
    };
    let head = String::from_utf8_lossy(&head).into_owned();
    // Only an extension can send this origin: no web page can pose as it.
    let from_extension = gateway::header(&head, "origin")
        .is_some_and(|origin| origin.starts_with("chrome-extension://"));
    if !from_extension {
        return gateway::refuse(
            stream,
            "403 Forbidden",
            "only the lpm extension connects here",
        );
    }
    let Ok((mut reader, out)) = wsio::accept(stream, &head) else {
        return;
    };
    reader.wait_at_most(Some(HELLO_WAIT));
    let hello: Value = reader
        .next()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    reader.wait_at_most(None);
    let token = hello["token"].as_str().unwrap_or_default();
    if hello["event"] != "hello" || !crate::peer::ct_eq(token.as_bytes(), bridge.token.as_bytes()) {
        let _ = out.send(Frame::Close);
        return;
    }
    let user_agent = hello["userAgent"].as_str().unwrap_or_default().to_string();
    let link = Arc::new(Link {
        out: out.clone(),
        next: AtomicU64::new(1),
        pending: Mutex::new(HashMap::new()),
        product: product(&user_agent),
        user_agent,
        browser_id: uuid::Uuid::new_v4().simple().to_string().to_uppercase(),
    });
    {
        let mut current = bridge.link.lock().unwrap();
        if current.is_some() {
            let _ = out.send(Frame::Text(json!({ "event": "busy" }).to_string()));
            let _ = out.send(Frame::Close);
            return;
        }
        *current = Some(link.clone());
    }
    let welcome = json!({ "event": "welcome", "version": super::extension_version() });
    let _ = out.send(Frame::Text(welcome.to_string()));
    bridge.linked.notify_all();
    super::link_changed();
    listen(&mut reader, &link);
    {
        let mut current = bridge.link.lock().unwrap();
        if current.as_ref().is_some_and(|c| Arc::ptr_eq(c, &link)) {
            *current = None;
        }
    }
    link.end();
    tabs::browser_gone();
    super::link_changed();
}

fn listen(reader: &mut Reader, link: &Arc<Link>) {
    while let Some(text) = reader.next() {
        let Ok(mut message) = serde_json::from_str::<Value>(&text) else {
            continue;
        };
        if let Some(id) = message["id"].as_u64() {
            let answer = match message.get_mut("error") {
                Some(error) => Err(error.take()),
                None => Ok(message["result"].take()),
            };
            link.answered(id, answer);
            continue;
        }
        let tab = message["tabId"].as_i64().unwrap_or_default();
        match message["event"].as_str().unwrap_or_default() {
            "cdp" => {
                let session = message["sessionId"].as_str().map(str::to_owned);
                let method = message["method"].as_str().unwrap_or_default().to_owned();
                tabs::chrome_event(tab, session, &method, message["params"].take());
            }
            "closed" | "detached" => tabs::closed(tab),
            "reattached" => tabs::reattached(link, tab),
            "popup" => tabs::popup(link, &message),
            _ => {}
        }
    }
}

/// "Chrome/158.0.1.2" (or Edg/…) as Browser.getVersion's product, from the
/// extension's user agent.
fn product(user_agent: &str) -> String {
    ["Edg/", "Chrome/"]
        .iter()
        .find_map(|name| {
            let at = user_agent.find(name)?;
            user_agent[at..]
                .split_whitespace()
                .next()
                .map(str::to_owned)
        })
        .unwrap_or_else(|| "Chrome/0".into())
}

fn new_token() -> String {
    let mut raw = [0u8; 32];
    getrandom::fill(&mut raw).expect("csprng");
    hex::encode(raw)
}

fn load() -> Option<(u16, String)> {
    let text = std::fs::read_to_string(super::super::profiles_dir().join(FILE)).ok()?;
    let saved: Value = serde_json::from_str(&text).ok()?;
    let port = u16::try_from(saved["port"].as_u64()?).ok()?;
    let token = saved["token"].as_str().filter(|t| t.len() == 64)?;
    Some((port, token.to_string()))
}

fn save(port: u16, token: &str) -> Result<(), String> {
    let dir = super::super::profiles_dir();
    super::private_dir(&dir)?;
    let body = json!({ "port": port, "token": token }).to_string();
    crate::fsatomic::write(
        &dir.join(FILE),
        body.as_bytes(),
        crate::fsatomic::Mode::Exact(0o600),
    )
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::product;

    #[test]
    fn reads_the_browser_from_the_user_agent() {
        let chrome = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.108 Safari/537.36";
        assert_eq!(product(chrome), "Chrome/158.0.8127.108");
        let edge = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.3.4";
        assert_eq!(product(edge), "Edg/158.0.3.4");
    }
}
