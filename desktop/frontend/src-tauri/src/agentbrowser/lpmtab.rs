// A tab lpm drives itself, in a project's agent browser or, in My Chrome mode,
// through the extension: to see whether a site still lets agents in, or to watch
// the person sign in so it can offer to save what they typed (logins/capture).
use serde_json::{json, Value};
use std::time::Duration;

pub trait Tab: Send {
    /// A CDP command on the tab's page.
    fn call(&mut self, method: &str, params: Value) -> Result<Value, String>;
    /// The page's events within `wait`, for a tab that hears them.
    fn events(&mut self, wait: Duration) -> Vec<Value>;
    fn close(self: Box<Self>);
    /// The person cancelled: nothing more reaches the page.
    fn stopped(&self) -> bool {
        false
    }
    /// The site letting this tab in lets agents in at once: it's a tab of the
    /// person's own Chrome, not of a browser agents can't reach.
    fn lets_agents_in(&self) -> bool {
        false
    }
    /// Closes the tab from another thread, whatever this one is waiting on.
    fn closer(&self) -> Option<Closer> {
        None
    }
}

pub type Closer = Box<dyn FnOnce() + Send>;

/// A command's result from Chrome's reply to it, or why it refused.
pub fn answer(reply: &Value) -> Result<Value, String> {
    match reply.get("error") {
        Some(error) => Err(error["message"]
            .as_str()
            .unwrap_or("Chrome refused")
            .to_string()),
        None => Ok(reply["result"].clone()),
    }
}

/// The reply to command `id`, from what `next` hears until it comes. Events
/// heard before it are kept.
pub fn answer_to(
    id: u64,
    events: &mut Vec<Value>,
    mut next: impl FnMut() -> Option<Value>,
) -> Result<Value, String> {
    while let Some(message) = next() {
        if message["id"].as_u64() == Some(id) {
            return answer(&message);
        }
        keep(events, message);
    }
    Err("the tab stopped answering".into())
}

/// The events kept so far and all that `next` still hears.
pub fn drain(events: &mut Vec<Value>, mut next: impl FnMut() -> Option<Value>) -> Vec<Value> {
    while let Some(message) = next() {
        keep(events, message);
    }
    std::mem::take(events)
}

fn keep(events: &mut Vec<Value>, message: Value) {
    if message.get("method").is_some() {
        events.push(message);
    }
}

/// What `expression` comes to in the tab's page. A promise isn't waited for:
/// Chrome would ask an object lpm's script made to settle too, and a page can
/// give every object a `then` that answers for it.
pub fn evaluate(tab: &mut dyn Tab, expression: &str) -> Result<Value, String> {
    run(tab, expression, false)
}

/// The same once the promise it makes settles, with a value the page can make up.
pub fn settled(tab: &mut dyn Tab, expression: &str) -> Result<Value, String> {
    run(tab, expression, true)
}

fn run(tab: &mut dyn Tab, expression: &str, wait: bool) -> Result<Value, String> {
    let reply = tab.call(
        "Runtime.evaluate",
        json!({ "expression": expression, "returnByValue": true, "awaitPromise": wait }),
    )?;
    if reply.get("exceptionDetails").is_some() {
        return Err("the page stopped lpm's script".into());
    }
    Ok(reply["result"]["value"].clone())
}

/// A tab of its own in the project's browser, at `url`.
pub fn open(project: &str, url: &str) -> Result<Box<dyn Tab>, String> {
    let slot = super::slot_for(project)?;
    if super::mychrome::uses(&slot.owner) {
        return super::mychrome::lpm_tab(&slot.owner, url);
    }
    let visit = slot.visit();
    let (reach, _) = slot.ensure(None)?;
    let id = reach.open(url, true)?;
    reach.tab(&id, Some(visit))
}

/// A tab of a Chrome the caller started, for tests that drive a real one.
#[cfg(test)]
pub fn attach(port: u16, target: &Value) -> Result<Box<dyn Tab>, String> {
    let id = target["id"].as_str().ok_or("Chrome named no tab")?;
    super::reach::Reach::Port(port).tab(id, None)
}
