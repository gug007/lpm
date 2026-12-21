//! Prompts sent to a tab while its agent works, held until it finishes (Send
//! later's "done" kind), on the phone: the tray above each tab's input kept in
//! step wherever it changes, and queuing, sending now and taking one off from
//! there. The main window types them in, as it does the desktop's.
use super::{broadcast, has_clients, RemoteHub};
use crate::rt::AppHandle;
use crate::send_later::{self, SendLaterStore, CHANGED_EVENT};
use crate::send_later_model::{NewPrompt, PromptState, ScheduledPrompt, KIND_DONE};
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::{Listener, Manager};

/// The phone may send `queued`, `queuePrompt`, `queuedSendNow` and `queuedRemove`.
pub(super) const FEATURE: &str = "queuedPrompts";

/// A host with no window has nothing to type a queued prompt in: the phone
/// types into the tab itself there, as before.
pub(super) fn available() -> bool {
    !crate::sys::headless()
}

fn queued(item: &ScheduledPrompt) -> bool {
    item.kind == KIND_DONE && item.after.is_none() && item.state != PromptState::Missed
}

/// Every tab's queued prompts, oldest first, by the tab's lasting key. `rev`
/// is Send later's, so a reply and its push read as the same list.
fn frame(rev: u64, items: &[ScheduledPrompt]) -> Value {
    let mut list: Vec<&ScheduledPrompt> = items.iter().filter(|item| queued(item)).collect();
    list.sort_by_key(|item| item.created_at);
    let items: Vec<Value> = list
        .into_iter()
        .map(|item| {
            json!({
                "id": item.id,
                "project": item.project_name,
                "tabKey": item.history_key,
                "text": item.text,
                "at": item.created_at,
            })
        })
        .collect();
    json!({ "t": "queued", "rev": rev, "items": items })
}

/// Hold `text` for the tab's agent: the phone names the terminal, the schedule
/// keeps the tab's lasting key.
fn queue(hub: &RemoteHub, app: &AppHandle, v: &Value) -> Result<(), String> {
    let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
    let terminal = field("terminalId");
    let key = hub.inner.tab_keys.lock().unwrap().get(terminal).cloned();
    let key = key.ok_or("That tab isn't open on the Mac any more.")?;
    let agent = hub.inner.clis.lock().unwrap().get(terminal).cloned();
    let agent = agent
        .filter(|a| !a.is_empty())
        .ok_or("Only an agent's tab holds prompts for later.")?;
    let label = hub.inner.labels.lock().unwrap().get(terminal).cloned();
    let prompt = done_prompt(
        field("project"),
        key,
        label.unwrap_or_default(),
        agent,
        field("text"),
    );
    hold(app, prompt).map(drop)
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
        repeat_ms: 0,
        after: None,
    }
}

/// Queues a prompt the way the phone does, so it shows in the same tray on
/// the desktop and the phone. `lpm send` (tabsend.rs) comes through here too.
pub(crate) fn hold(app: &AppHandle, prompt: NewPrompt) -> Result<ScheduledPrompt, String> {
    send_later::send_later_add(app.clone(), app.state::<Arc<SendLaterStore>>(), prompt)
}

/// Sends a held prompt now, as the tray's "Send now" does (`lpm send --now`),
/// and says where it went: it is already held, so it goes in either way.
pub(crate) fn send_now(app: &AppHandle, item: &ScheduledPrompt) -> &'static str {
    went(send_later::send_later_send_now(
        app.clone(),
        app.state::<Arc<SendLaterStore>>(),
        item.id.clone(),
    ))
}

/// A prompt no longer in the tray has already gone in; one Send now couldn't
/// mark still waits there for the agent to be free.
fn went(now: Result<(), String>) -> &'static str {
    match now {
        Err(error) if error != send_later::GONE => "queued",
        _ => "sent",
    }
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
    #[test]
    fn a_held_prompt_goes_in_now_or_still_waits() {
        assert_eq!(super::went(Ok(())), "sent");
        assert_eq!(super::went(Err(super::send_later::GONE.into())), "sent");
        assert_eq!(super::went(Err("couldn't save".into())), "queued");
    }

    use super::*;

    fn prompt(id: &str, kind: &str, created_at: i64) -> ScheduledPrompt {
        serde_json::from_value(json!({
            "id": id, "projectName": "app", "historyKey": "tab-1", "text": id,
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
        assert_eq!(
            (f["t"].as_str(), f["rev"].as_u64()),
            (Some("queued"), Some(3))
        );
    }
}
