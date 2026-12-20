// A tab of lpm's own, as a connection of its own on the pipe to Chrome.

use super::lpmtab::{answer_to, drain, Tab};
use super::pipe::{Client, Link};
use super::reach::ANSWER_WAIT;
use super::wsio::Frame;
use super::Visit;
use serde_json::{json, Value};
use std::sync::{mpsc, Arc};
use std::time::{Duration, Instant};

pub struct PipeTab {
    link: Arc<Link>,
    client: Arc<Client>,
    heard: mpsc::Receiver<Frame>,
    id: String,
    next: u64,
    events: Vec<Value>,
    _visit: Option<Visit>,
}

impl PipeTab {
    pub fn connect(link: Arc<Link>, id: &str, visit: Option<Visit>) -> Result<PipeTab, String> {
        let (out, heard) = mpsc::channel();
        let client = link.join(Some(id), out)?;
        Ok(PipeTab {
            link,
            client,
            heard,
            id: id.to_string(),
            next: 0,
            events: Vec::new(),
            _visit: visit,
        })
    }
}

/// The next message by `deadline`.
fn read(heard: &mpsc::Receiver<Frame>, deadline: Instant) -> Option<Value> {
    let left = deadline.checked_duration_since(Instant::now())?;
    match heard.recv_timeout(left) {
        Ok(Frame::Text(text)) => serde_json::from_str(&text).ok(),
        Ok(Frame::Close) | Err(_) => None,
    }
}

impl Tab for PipeTab {
    fn call(&mut self, method: &str, params: Value) -> Result<Value, String> {
        self.next += 1;
        let message = json!({ "id": self.next, "method": method, "params": params });
        self.link.forward(&self.client, &message.to_string());
        let deadline = Instant::now() + ANSWER_WAIT;
        answer_to(self.next, &mut self.events, || read(&self.heard, deadline))
    }

    fn events(&mut self, wait: Duration) -> Vec<Value> {
        let deadline = Instant::now() + wait;
        drain(&mut self.events, || read(&self.heard, deadline))
    }

    fn close(self: Box<Self>) {
        let _ = self.link.call(
            "Target.closeTarget",
            json!({ "targetId": self.id }),
            Duration::from_secs(3),
        );
    }
}

impl Drop for PipeTab {
    fn drop(&mut self) {
        self.link.leave(&self.client);
    }
}
