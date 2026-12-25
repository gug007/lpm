//! Prompts sent to a tab while its agent works, held until it finishes (Send
//! later's "done" kind), on the phone: the tray above each tab's input kept in
//! step wherever it changes, and queuing, sending now and taking one off from
//! there. The main window types them in, as it does the desktop's.
use super::{broadcast, has_clients, RemoteHub};
use crate::rt::AppHandle;
use crate::send_later::{self, SendLaterStore, CHANGED_EVENT};
use crate::send_later_model::{NewPrompt, ScheduledPrompt, KIND_DONE};
use crate::send_later_queue::{self, queued};
use serde_json::{json, Value};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use tauri::{Listener, Manager};

/// The phone may send `queued`, `queuePrompt`, `queuedSendNow` and `queuedRemove`,
/// and `queuedResume` for a queue whose prompts say `paused`.
pub(super) const FEATURE: &str = "queuedPrompts";

/// A host with no window has nothing to type a queued prompt in: the phone
/// types into the tab itself there, as before.
pub(super) fn available() -> bool {
    !crate::sys::headless()
}

/// Every tab's queued prompts, oldest first, by the tab's lasting key. `rev`
/// is Send later's, so a reply and its push read as the same list.
fn frame(rev: u64, items: &[ScheduledPrompt]) -> Value {
    let mut list: Vec<&ScheduledPrompt> = items.iter().filter(|item| queued(item)).collect();
    list.sort_by_key(|item| item.created_at);
    let items: Vec<Value> = list
        .into_iter()
        .map(|item| {
            let mut one = json!({
                "id": item.id,
                "project": item.project_name,
                "tabKey": item.history_key,
                "text": item.text,
                "agent": item.agent,
                "at": item.created_at,
            });
            if let Some(todo) = &item.todo_id {
                one["todo"] = json!(todo);
            }
            if let Some(draft) = &item.draft_id {
                one["draft"] = json!(draft);
            }
            if item.paused {
                one["paused"] = json!(true);
            }
            one
        })
        .collect();
    json!({ "t": "queued", "rev": rev, "items": items })
}

/// The phone's own ids of the last prompts taken: one whose answer was lost with
/// the link comes again, and goes in once.
#[derive(Default)]
pub(super) struct Taken(Mutex<VecDeque<String>>);

impl Taken {
    const KEPT: usize = 200;

    fn has(&self, id: &str) -> bool {
        !id.is_empty() && self.0.lock().unwrap().iter().any(|taken| taken == id)
    }

    fn note(&self, id: &str) {
        if id.is_empty() {
            return;
        }
        let mut ids = self.0.lock().unwrap();
        ids.push_back(id.to_string());
        if ids.len() > Self::KEPT {
            ids.pop_front();
        }
    }
}

/// The terminal a prompt is for and its tab's lasting key: the one the phone
/// names or, when a restart has given the tab another since, the one it has now.
fn tab_of(
    keys: &HashMap<String, String>,
    terminal: &str,
    tab_key: &str,
) -> Option<(String, String)> {
    let named = keys.get_key_value(terminal);
    named
        .or_else(|| keys.iter().find(|(_, key)| !tab_key.is_empty() && *key == tab_key))
        .map(|(terminal, key)| (terminal.clone(), key.clone()))
}

/// Hold `text` for the tab's agent: the phone names the terminal, the schedule
/// keeps the tab's lasting key.
fn queue(hub: &RemoteHub, app: &AppHandle, v: &Value) -> Result<(), String> {
    let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
    let id = field("id");
    if hub.inner.prompts_taken.has(id) {
        return Ok(());
    }
    let tab = {
        let keys = hub.inner.tab_keys.lock().unwrap();
        tab_of(&keys, field("terminalId"), field("tabKey"))
    };
    let (terminal, key) = tab.ok_or("That tab isn't open on the Mac any more.")?;
    let terminal = terminal.as_str();
    let agent = hub.inner.clis.lock().unwrap().get(terminal).cloned();
    let agent = agent
        .filter(|a| !a.is_empty())
        .ok_or("Only an agent's tab holds prompts for later.")?;
    let label = hub.inner.labels.lock().unwrap().get(terminal).cloned();
    let mut prompt = done_prompt(
        field("project"),
        key,
        label.unwrap_or_default(),
        agent,
        field("text"),
    );
    // One the phone took off to edit goes back in its place, as the to-do it is,
    // and one opened from a saved draft still becomes that draft's sent message.
    prompt.created_at = v.get("at").and_then(Value::as_i64);
    prompt.todo_id = v.get("todo").and_then(Value::as_str).map(str::to_string);
    prompt.draft_id = v.get("draft").and_then(Value::as_str).map(str::to_string);
    hold(app, prompt)?;
    hub.inner.prompts_taken.note(id);
    Ok(())
}

/// A prompt for a tab's agent, held until it isn't mid-turn: Send later's
/// "done" kind, kept under the tab's lasting key.
pub(crate) fn done_prompt(
    project: &str,
    key: String,
    label: String,
    agent: String,
    text: &str,
) -> NewPrompt {
    NewPrompt {
        project_name: project.to_string(),
        history_key: key,
        terminal_label: label,
        agent,
        text: text.to_string(),
        images: Default::default(),
        due_at: chrono::Utc::now().timestamp_millis(),
        kind: KIND_DONE.into(),
        force: false,
        repeat_ms: 0,
        after: None,
        created_at: None,
        todo_id: None,
        draft_id: None,
    }
}

/// Queues a prompt the way the phone does, so it shows in the same tray on
/// the desktop and the phone. `lpm send` (tabsend.rs) comes through here too.
pub(crate) fn hold(app: &AppHandle, prompt: NewPrompt) -> Result<ScheduledPrompt, String> {
    send_later::send_later_add(app.clone(), app.state::<Arc<SendLaterStore>>(), prompt)
}

/// The reply to every verb: the whole list, and the error when it was refused.
/// A prompt that couldn't be queued comes back with its tab, to go back in
/// that tab's input.
pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, t: &str, v: &Value) -> Value {
    let id = || {
        v.get("id")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string()
    };
    let store = || app.state::<Arc<SendLaterStore>>();
    let result = match t {
        "queuePrompt" => queue(hub, app, v),
        "queuedSendNow" => send_later::send_later_send_now(app.clone(), store(), id()),
        "queuedResume" => {
            let key = v.get("tabKey").and_then(Value::as_str).unwrap_or_default();
            send_later_queue::send_later_resume_queue(app.clone(), store(), key.to_string())
        }
        "queuedRemove" => send_later::send_later_remove(app.clone(), store(), id()).map(drop),
        _ => Ok(()),
    };
    let list = send_later::send_later_list(store());
    let mut reply = frame(list.rev, &list.items);
    reply["ok"] = json!(result.is_ok());
    if let Err(error) = result {
        reply["error"] = json!(error);
        if t == "queuePrompt" {
            reply["terminalId"] = v["terminalId"].clone();
            reply["text"] = v["text"].clone();
        }
    }
    if let Some(req) = v.get("reqId").filter(|r| !r.is_null()) {
        reply["reqId"] = req.clone();
    }
    reply
}

/// Every phone hears each change, wherever it was made.
pub(super) fn install(hub: &RemoteHub, app: &AppHandle) {
    let h = hub.clone();
    app.listen(CHANGED_EVENT, move |e| {
        if !has_clients(&h) {
            return;
        }
        let Ok(snapshot) = serde_json::from_str::<Value>(e.payload()) else {
            return;
        };
        let rev = snapshot["rev"].as_u64().unwrap_or_default();
        let items = serde_json::from_value::<Vec<ScheduledPrompt>>(snapshot["items"].clone());
        broadcast(&h, frame(rev, &items.unwrap_or_default()));
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::send_later_model::PromptState;

    fn prompt(id: &str, kind: &str, created_at: i64) -> ScheduledPrompt {
        serde_json::from_value(json!({
            "id": id, "projectName": "app", "historyKey": "tab-1", "text": id, "agent": "claude",
            "dueAt": 0, "createdAt": created_at, "state": "due", "kind": kind,
        }))
        .unwrap()
    }

    #[test]
    fn the_frame_holds_each_tabs_queued_prompts_oldest_first() {
        let mut missed = prompt("missed", "done", 0);
        missed.state = PromptState::Missed;
        let items = [
            prompt("b", "done", 2),
            prompt("at a time", "time", 0),
            missed,
            prompt("a", "done", 1),
        ];
        let f = frame(3, &items);
        let ids: Vec<&str> = f["items"]
            .as_array()
            .unwrap()
            .iter()
            .map(|i| i["id"].as_str().unwrap())
            .collect();
        assert_eq!(ids, ["a", "b"]);
        assert_eq!(f["items"][0]["tabKey"], "tab-1");
        assert_eq!(f["items"][0]["agent"], "claude");
        assert_eq!(
            (f["t"].as_str(), f["rev"].as_u64()),
            (Some("queued"), Some(3))
        );
    }

    #[test]
    fn a_queued_to_do_is_named_and_a_plain_prompt_is_not() {
        let mut fix = prompt("a", "done", 1);
        fix.todo_id = Some("t1".into());
        let f = frame(1, &[fix, prompt("b", "done", 2)]);
        assert_eq!(f["items"][0]["todo"], "t1");
        assert!(f["items"][1].get("todo").is_none());
    }

    #[test]
    fn a_prompt_held_by_a_stop_says_so() {
        let mut held = prompt("a", "done", 1);
        held.paused = true;
        let f = frame(1, &[held, prompt("b", "done", 2)]);
        assert_eq!(f["items"][0]["paused"], true);
        assert!(f["items"][1].get("paused").is_none());
    }

    #[test]
    fn a_prompt_kept_across_a_restart_finds_its_tab_by_its_lasting_key() {
        let keys = [("term-1", "tab-1"), ("term-9", "tab-2")]
            .map(|(terminal, key)| (terminal.to_string(), key.to_string()))
            .into();
        let tab = |terminal: &str, key: &str| tab_of(&keys, terminal, key).map(|(t, _)| t);
        assert_eq!(tab("term-1", "").as_deref(), Some("term-1"));
        assert_eq!(tab("term-2", "tab-2").as_deref(), Some("term-9"));
        assert_eq!(tab("term-2", "tab-3"), None, "the tab was closed");
        assert_eq!(tab("term-2", ""), None, "an older phone names no key");
    }

    #[test]
    fn a_prompt_sent_twice_is_taken_once() {
        let taken = Taken::default();
        assert!(!taken.has("a"));
        taken.note("a");
        assert!(taken.has("a"));
        taken.note("");
        assert!(!taken.has(""), "an older phone sends no id");
        (0..Taken::KEPT).for_each(|i| taken.note(&i.to_string()));
        assert!(!taken.has("a"), "only the last ones are kept");
    }
}
