// Chrome with no debugging port: lpm holds both ends of the two pipes Chrome
// speaks DevTools over (--remote-debugging-pipe), so no other program or
// account can drive it. One pipe serves everyone: each agent connection, and
// each tab of lpm's own, is a DevTools session of its own on it, and messages
// are handed on by session, with ids swapped so two agents' never clash.
// Chrome closes when lpm does, as the pipes close with it.

use super::reach::ANSWER_WAIT;
use super::wsio::{Frame, Out};
use serde::Deserialize;
use serde_json::value::RawValue;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, PipeReader, PipeWriter, Write};
use std::os::fd::AsRawFd;
use std::process::{Child, Command};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{mpsc, Arc, Mutex, MutexGuard};
use std::time::Duration;

pub const ARG: &str = "--remote-debugging-pipe";
/// The descriptors Chrome reads its commands from and writes its answers to.
const CHROME_READS: i32 = 3;
const CHROME_WRITES: i32 = 4;
/// Above both, so moving one end never closes the other.
const OUT_OF_THE_WAY: i32 = 10;
/// A screenshot can be many megabytes; a Chrome left open doesn't keep them.
const KEPT_BUFFER: usize = 1 << 20;
const NO_SESSION: &str = r#"{"code":-32001,"message":"Session with given id not found."}"#;

pub struct Link {
    /// Names this run of the browser in the address agents connect to.
    pub id: String,
    to_chrome: Mutex<PipeWriter>,
    next: AtomicU32,
    routes: Mutex<Routes>,
}

#[derive(Default)]
struct Routes {
    waiting: HashMap<u32, Waiting>,
    sessions: HashMap<String, Arc<Client>>,
    gone: bool,
}

enum Waiting {
    Lpm(mpsc::Sender<Result<Value, String>>),
    /// An agent's command, under the id the agent gave it.
    Agent(Arc<Client>, String),
}

/// One agent connection, or one tab of lpm's own.
pub struct Client {
    /// Its session on the pipe. It never learns it: to the agent this is the
    /// connection itself.
    base: String,
    out: Out,
}

/// A message either way. Only what routing needs is read; the rest, such as a
/// screenshot, is passed on as it came.
#[derive(Deserialize)]
struct Envelope<'a> {
    #[serde(borrow)]
    id: Option<&'a RawValue>,
    #[serde(borrow)]
    method: Option<&'a RawValue>,
    #[serde(borrow)]
    params: Option<&'a RawValue>,
    #[serde(borrow)]
    result: Option<&'a RawValue>,
    #[serde(borrow)]
    error: Option<&'a RawValue>,
    #[serde(rename = "sessionId")]
    session: Option<String>,
}

#[derive(Deserialize)]
struct SessionOf {
    #[serde(rename = "sessionId")]
    session: String,
}

/// Start `command` with the pipes in place.
pub fn spawn(command: &mut Command) -> std::io::Result<(Child, Arc<Link>)> {
    use std::os::unix::process::CommandExt;
    let (chrome_reads, to_chrome) = std::io::pipe()?;
    let (from_chrome, chrome_writes) = std::io::pipe()?;
    let (reads, writes) = (chrome_reads.as_raw_fd(), chrome_writes.as_raw_fd());
    unsafe {
        command.pre_exec(move || {
            let reads = moved(libc::fcntl(reads, libc::F_DUPFD_CLOEXEC, OUT_OF_THE_WAY))?;
            let writes = moved(libc::fcntl(writes, libc::F_DUPFD_CLOEXEC, OUT_OF_THE_WAY))?;
            moved(libc::dup2(reads, CHROME_READS))?;
            moved(libc::dup2(writes, CHROME_WRITES))?;
            Ok(())
        });
    }
    let child = command.arg(ARG).spawn()?;
    Ok((child, Link::over(from_chrome, to_chrome)))
}

fn moved(fd: i32) -> std::io::Result<i32> {
    if fd < 0 {
        return Err(std::io::Error::last_os_error());
    }
    Ok(fd)
}

impl Link {
    fn over(from_chrome: PipeReader, to_chrome: PipeWriter) -> Arc<Link> {
        let link = Arc::new(Link {
            id: uuid::Uuid::new_v4().to_string(),
            to_chrome: Mutex::new(to_chrome),
            next: AtomicU32::new(1),
            routes: Mutex::default(),
        });
        let reading = Arc::downgrade(&link);
        std::thread::spawn(move || {
            let mut from_chrome = BufReader::with_capacity(64 * 1024, from_chrome);
            let mut message = Vec::new();
            while from_chrome.read_until(0, &mut message).is_ok_and(|n| n > 0) {
                let Some(link) = reading.upgrade() else {
                    return;
                };
                message.pop();
                if let Ok(text) = std::str::from_utf8(&message) {
                    link.route(text);
                }
                message.clear();
                message.shrink_to(KEPT_BUFFER);
            }
            if let Some(link) = reading.upgrade() {
                link.hang_up();
            }
        });
        link
    }

    fn routes(&self) -> MutexGuard<'_, Routes> {
        self.routes.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Ask the browser itself, and wait for its answer.
    pub fn call(&self, method: &str, params: Value, wait: Duration) -> Result<Value, String> {
        let (answer, answered) = mpsc::channel();
        let id = self.ask(
            Waiting::Lpm(answer),
            None,
            &json!(method).to_string(),
            &params.to_string(),
        )?;
        answered.recv_timeout(wait).unwrap_or_else(|_| {
            self.routes().waiting.remove(&id);
            Err("Chrome didn't answer".into())
        })
    }

    /// A connection of its own to the browser, or to the page `target`.
    pub fn join(&self, target: Option<&str>, out: Out) -> Result<Arc<Client>, String> {
        let joined = match target {
            None => self.call("Target.attachToBrowserTarget", json!({}), ANSWER_WAIT)?,
            Some(id) => self.call(
                "Target.attachToTarget",
                json!({ "targetId": id, "flatten": true }),
                ANSWER_WAIT,
            )?,
        };
        let base = joined["sessionId"]
            .as_str()
            .ok_or("Chrome opened no session")?
            .to_string();
        let client = Arc::new(Client {
            base: base.clone(),
            out,
        });
        self.routes().sessions.insert(base, client.clone());
        Ok(client)
    }

    /// End the connection: Chrome drops everything it attached or turned on.
    pub fn leave(&self, client: &Arc<Client>) {
        {
            let mut routes = self.routes();
            routes.sessions.retain(|_, c| !Arc::ptr_eq(c, client));
            routes.waiting.retain(
                |_, w| !matches!(w, Waiting::Agent(asked, _) if Arc::ptr_eq(asked, client)),
            );
        }
        let (quiet, _) = mpsc::channel();
        let _ = self.ask(
            Waiting::Lpm(quiet),
            None,
            r#""Target.detachFromTarget""#,
            &json!({ "sessionId": client.base }).to_string(),
        );
    }

    /// Pass a client's command on to Chrome, in its own session.
    pub fn forward(&self, client: &Arc<Client>, text: &str) {
        let Ok(message) = serde_json::from_str::<Envelope>(text) else {
            return;
        };
        let (Some(id), Some(method)) = (message.id, message.method) else {
            return;
        };
        let session = match &message.session {
            None => &client.base,
            Some(session) if self.owns(client, session) => session,
            Some(session) => {
                return client.send(format!(
                    r#"{{"id":{},"error":{NO_SESSION},"sessionId":{}}}"#,
                    id.get(),
                    json!(session)
                ))
            }
        };
        let asked = self.ask(
            Waiting::Agent(client.clone(), id.get().to_string()),
            Some(session),
            method.get(),
            message.params.map_or("{}", |params| params.get()),
        );
        if asked.is_err() {
            client.close();
        }
    }

    fn owns(&self, client: &Arc<Client>, session: &str) -> bool {
        *session != *client.base
            && self
                .routes()
                .sessions
                .get(session)
                .is_some_and(|owner| Arc::ptr_eq(owner, client))
    }

    /// `method` and `params` are JSON already.
    fn ask(
        &self,
        waiting: Waiting,
        session: Option<&str>,
        method: &str,
        params: &str,
    ) -> Result<u32, String> {
        const GONE: &str = "Chrome closed";
        let id = self.next.fetch_add(1, Ordering::Relaxed) & i32::MAX as u32;
        {
            let mut routes = self.routes();
            if routes.gone {
                return Err(GONE.into());
            }
            routes.waiting.insert(id, waiting);
        }
        let mut message = format!(r#"{{"id":{id},"method":{method},"params":{params}"#);
        if let Some(session) = session {
            message.push_str(r#","sessionId":"#);
            message.push_str(&json!(session).to_string());
        }
        message.push_str("}\0");
        let mut to_chrome = self.to_chrome.lock().unwrap_or_else(|e| e.into_inner());
        to_chrome.write_all(message.as_bytes()).map_err(|_| {
            self.routes().waiting.remove(&id);
            GONE.to_string()
        })?;
        Ok(id)
    }

    fn route(&self, text: &str) {
        let Ok(message) = serde_json::from_str::<Envelope>(text) else {
            return;
        };
        match message.id.and_then(|id| id.get().parse().ok()) {
            Some(id) => self.answer(id, text, &message),
            None => self.tell(text, &message),
        }
    }

    fn answer(&self, id: u32, text: &str, message: &Envelope) {
        let Some(waiting) = self.routes().waiting.remove(&id) else {
            return;
        };
        match waiting {
            Waiting::Lpm(answer) => {
                let reply = serde_json::from_str(text).unwrap_or_default();
                let _ = answer.send(super::lpmtab::answer(&reply));
            }
            Waiting::Agent(client, theirs) => {
                let (kind, body) = match (message.error, message.result) {
                    (Some(error), _) => ("error", error.get()),
                    (None, Some(result)) => ("result", result.get()),
                    (None, None) => ("result", "{}"),
                };
                let session = client.named(message.session.as_deref());
                client.send(format!(r#"{{"id":{theirs},"{kind}":{body}{session}}}"#));
            }
        }
    }

    /// An event goes to the connection whose session it's on. Sessions opened
    /// under that one belong to it too.
    fn tell(&self, text: &str, message: &Envelope) {
        let Some(method) = message.method.map(RawValue::get) else {
            return;
        };
        let about = || {
            message
                .params
                .and_then(|p| serde_json::from_str::<SessionOf>(p.get()).ok())
                .map(|p| p.session)
        };
        let mut routes = self.routes();
        let Some(session) = &message.session else {
            if method == r#""Target.detachedFromTarget""# {
                if let Some(client) = about().and_then(|s| routes.sessions.remove(&s)) {
                    client.close();
                }
            }
            return;
        };
        let Some(client) = routes.sessions.get(session).cloned() else {
            return;
        };
        match method {
            r#""Target.attachedToTarget""# => {
                if let Some(opened) = about() {
                    routes.sessions.insert(opened, client.clone());
                }
            }
            r#""Target.detachedFromTarget""# => {
                if let Some(closed) = about() {
                    routes.sessions.remove(&closed);
                }
            }
            _ => {}
        }
        drop(routes);
        if *session == client.base {
            let params = message.params.map_or("{}", RawValue::get);
            client.send(format!(r#"{{"method":{method},"params":{params}}}"#));
        } else {
            client.send(text.to_string());
        }
    }

    /// Chrome is gone: nobody waits on it any more.
    fn hang_up(&self) {
        let mut routes = self.routes();
        routes.gone = true;
        routes.waiting.clear();
        for client in std::mem::take(&mut routes.sessions).into_values() {
            client.close();
        }
    }
}

impl Client {
    fn send(&self, text: String) {
        let _ = self.out.send(Frame::Text(text));
    }

    fn close(&self) {
        let _ = self.out.send(Frame::Close);
    }

    /// The `sessionId` an answer carries, for a session the client knows of.
    fn named(&self, session: Option<&str>) -> String {
        match session {
            Some(session) if session != self.base => {
                format!(r#","sessionId":{}"#, json!(session))
            }
            _ => String::new(),
        }
    }
}

#[cfg(test)]
#[path = "pipe_tests.rs"]
mod tests;
