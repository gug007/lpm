//! The ways on from a Claude tab's limit that the phone's bar offers beside
//! another account and another agent: another Claude model when one ran out, and
//! continuing by itself once the limit resets. The main window makes both
//! happen, as it does for the desktop's bar.
use super::{agent_screen, queued, RemoteHub};
use crate::agent_screen_held::{read, Held};
use crate::claude_limit_stops::{alike, view, Kind, StopView};
use crate::rt::AppHandle;
use crate::send_later::{SendLaterStore, CHANGED_EVENT};
use crate::send_later_model::{NewPrompt, PromptState, ScheduledPrompt};
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::sync::{Arc, Mutex};
use tauri::{Emitter, Listener, Manager};

/// The phone may send `continueWithModel` and `continueAtReset`.
pub(super) const FEATURE: &str = "limitWays";

/// Send later's kind for a prompt that waits out a limit.
const KIND_LIMIT: &str = "limit";
/// What tells the agent to go on (CARRY_ON in notices.ts).
const CARRY_ON: &str = "continue";
/// Just after the reset, so the first request lands in the fresh window
/// (AFTER_RESET_MS in limitReset.ts).
const AFTER_RESET_MS: i64 = 30_000;

/// A host with no window has nothing to type either in.
pub(super) fn available() -> bool {
    queued::available()
}

/// The Claude model to offer first for one that ran out: what `/model` takes and
/// its name (claudeModelsLeft in limitModels.ts).
fn other_model(ran_out: &str) -> (&'static str, &'static str) {
    match ran_out.to_lowercase().as_str() {
        "opus" => ("sonnet", "Sonnet"),
        _ => ("opus", "Opus"),
    }
}

fn waits_for_reset(item: &ScheduledPrompt) -> bool {
    item.kind == KIND_LIMIT && item.state != PromptState::Missed
}

/// The stop as the phone lists it. `set` is what already waits for the tab's
/// reset; `waits_itself`, whether Claude Code is waiting the limit out alone;
/// `others`, how many more tabs could be continued with this one.
fn listed(
    stop: &StopView,
    set: Option<&ScheduledPrompt>,
    waits_itself: impl FnOnce() -> bool,
    others: impl FnOnce() -> usize,
) -> Value {
    let mut out = json!(stop);
    match stop.kind {
        Kind::Model => {
            let (model, label) = other_model(stop.model.as_deref().unwrap_or_default());
            out["switchTo"] = json!({ "model": model, "label": label });
        }
        Kind::Limit => {
            if let Some(item) = set {
                out["continues"] = json!({ "id": item.id, "at": item.due_at });
            }
            if stop.resets_at > 0 && !waits_itself() {
                out["continueAt"] = json!(stop.resets_at * 1000 + AFTER_RESET_MS);
                let others = if set.is_none() { others() } else { 0 };
                if others > 0 {
                    out["alike"] = json!(others + 1);
                }
            }
        }
        Kind::Hold => {}
    }
    out
}

fn waits_itself(hub: &RemoteHub, terminal: &str) -> bool {
    matches!(
        read(&agent_screen::on_screen(hub, terminal)),
        Some(Held::Limit { .. })
    )
}

fn tab_key(hub: &RemoteHub, terminal: &str) -> Option<String> {
    hub.inner.tab_keys.lock().unwrap().get(terminal).cloned()
}

fn scheduled(app: &AppHandle) -> Vec<ScheduledPrompt> {
    crate::send_later::send_later_list(app.state::<Arc<SendLaterStore>>()).items
}

fn set_for<'a>(
    items: &'a [ScheduledPrompt],
    project: &str,
    key: &str,
) -> Option<&'a ScheduledPrompt> {
    items.iter().find(|item| {
        waits_for_reset(item) && item.project_name == project && item.history_key == key
    })
}

/// The other tabs `terminal`'s limit stopped that nothing continues yet
/// (useSameLimitTabs.ts).
fn others_to_continue(
    items: &[ScheduledPrompt],
    hub: &RemoteHub,
    terminal: &str,
) -> Vec<(String, String)> {
    alike(terminal)
        .into_iter()
        .filter(|(project, id)| {
            tab_key(hub, id).is_some_and(|key| set_for(items, project, &key).is_none())
                && !waits_itself(hub, id)
        })
        .collect()
}

/// `terminal`'s stop with its ways on, None while it shows none.
pub(super) fn limit_stop(
    app: &AppHandle,
    hub: &RemoteHub,
    project: &str,
    terminal: &str,
) -> Option<Value> {
    let stop = view(terminal)?;
    if !available() {
        return Some(json!(stop));
    }
    let items = scheduled(app);
    let set = tab_key(hub, terminal).and_then(|key| set_for(&items, project, &key));
    Some(listed(
        &stop,
        set,
        || waits_itself(hub, terminal),
        || others_to_continue(&items, hub, terminal).len(),
    ))
}

const OVER: &str = "That limit is over. Send a message to go on.";

/// `continueWithModel`: the main window switches the tab's model, then tells
/// Claude to go on; a switch that fails shows there.
fn with_model(app: &AppHandle, project: &str, terminal: &str) -> Result<(), String> {
    let stop = view(terminal).filter(|stop| stop.kind == Kind::Model);
    let stop = stop.ok_or(OVER)?;
    let (model, _) = other_model(stop.model.as_deref().unwrap_or_default());
    app.emit(
        "remote-terminal-op",
        json!({ "project": project, "op": "model", "id": terminal, "label": model }),
    )
    .map_err(|e| e.to_string())
}

/// `continueAtReset`: told to go on once the limit resets, unless something
/// already waits for that.
fn at_reset(app: &AppHandle, hub: &RemoteHub, project: &str, terminal: &str) -> Result<(), String> {
    let stop = view(terminal).filter(|stop| stop.kind == Kind::Limit && stop.resets_at > 0);
    let stop = stop.ok_or(OVER)?;
    let key = tab_key(hub, terminal).ok_or("That tab isn't open on the Mac any more.")?;
    if set_for(&scheduled(app), project, &key).is_some() {
        return Ok(());
    }
    if waits_itself(hub, terminal) {
        return Err("Claude continues by itself when the limit resets.".into());
    }
    let label = hub.inner.labels.lock().unwrap().get(terminal).cloned();
    let prompt = NewPrompt {
        due_at: stop.resets_at * 1000 + AFTER_RESET_MS,
        kind: KIND_LIMIT.into(),
        ..queued::done_prompt(
            project,
            key,
            label.unwrap_or_default(),
            "claude".into(),
            CARRY_ON,
        )
    };
    queued::hold(app, prompt).map(drop)
}

/// `continueAtReset` with `all`: the same in every tab the limit stopped.
fn all_at_reset(
    app: &AppHandle,
    hub: &RemoteHub,
    project: &str,
    terminal: &str,
) -> Result<(), String> {
    let others = others_to_continue(&scheduled(app), hub, terminal);
    at_reset(app, hub, project, terminal)?;
    let failed: Vec<String> = others
        .iter()
        .filter_map(|(project, id)| at_reset(app, hub, project, id).err())
        .collect();
    match failed.as_slice() {
        [] => Ok(()),
        [one] => Err(format!("Couldn't schedule 1 agent: {one}")),
        [first, ..] => Err(format!(
            "Couldn't schedule {} agents: {first}",
            failed.len()
        )),
    }
}

pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, t: &str, v: &Value) -> Value {
    let field = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default();
    let (project, terminal) = (field("project"), field("id"));
    let result = match t {
        "continueWithModel" => with_model(app, project, terminal),
        _ if v.get("all").and_then(Value::as_bool) == Some(true) => {
            all_at_reset(app, hub, project, terminal)
        }
        _ => at_reset(app, hub, project, terminal),
    };
    match result {
        Ok(()) => json!({ "t": t, "ok": true, "project": project, "id": terminal }),
        Err(error) => {
            json!({ "t": t, "ok": false, "project": project, "id": terminal, "error": error })
        }
    }
}

/// What waits for a reset: its project, its id and when it goes out.
type Waiting = BTreeSet<(String, String, i64)>;

fn waiting(items: &[ScheduledPrompt]) -> Waiting {
    items
        .iter()
        .filter(|item| waits_for_reset(item))
        .map(|item| (item.project_name.clone(), item.id.clone(), item.due_at))
        .collect()
}

/// The projects whose tabs' `continues` changed between two lists.
fn moved(before: &Waiting, now: &Waiting) -> BTreeSet<String> {
    before
        .symmetric_difference(now)
        .map(|(project, ..)| project.clone())
        .collect()
}

/// A continue set or taken back, on the Mac or a phone, lists its project's
/// terminals again.
pub(super) fn install(app: &AppHandle) {
    if !available() {
        return;
    }
    let last = Mutex::new(Waiting::new());
    app.listen(CHANGED_EVENT, move |e| {
        let Ok(snapshot) = serde_json::from_str::<Value>(e.payload()) else {
            return;
        };
        let items = serde_json::from_value::<Vec<ScheduledPrompt>>(snapshot["items"].clone());
        let now = waiting(&items.unwrap_or_default());
        let mut last = last.lock().unwrap();
        for project in moved(&last, &now) {
            // Off this thread, which holds the schedule the listing reads.
            crate::claude_limit_stops::relist(&project);
        }
        *last = now;
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stop(kind: Kind, resets_at: i64) -> StopView {
        StopView {
            kind,
            account: "default".into(),
            account_label: "Main login".into(),
            window: None,
            model: (kind == Kind::Model).then(|| "Opus".into()),
            resets_at,
            offer: None,
            first_free: None,
            agent: None,
        }
    }

    fn prompt(id: &str, project: &str, kind: &str, due_at: i64) -> ScheduledPrompt {
        serde_json::from_value(json!({
            "id": id, "projectName": project, "historyKey": "tab-1", "text": "continue",
            "agent": "claude", "dueAt": due_at, "createdAt": 1, "state": "scheduled", "kind": kind,
        }))
        .unwrap()
    }

    #[test]
    fn a_models_limit_names_the_model_to_switch_to() {
        let v = listed(&stop(Kind::Model, 100), None, || false, || 2);
        assert_eq!(
            v["switchTo"],
            json!({ "model": "sonnet", "label": "Sonnet" })
        );
        assert!(v.get("continueAt").is_none() && v.get("alike").is_none());
        assert_eq!(other_model("Sonnet"), ("opus", "Opus"));
        assert_eq!(other_model("Fable"), ("opus", "Opus"));
    }

    #[test]
    fn an_accounts_limit_says_when_it_can_continue_and_what_is_set() {
        let set = prompt("s1", "app", KIND_LIMIT, 130_000);
        let v = listed(&stop(Kind::Limit, 100), Some(&set), || false, || 2);
        assert_eq!(v["continueAt"], 130_000);
        assert_eq!(v["continues"], json!({ "id": "s1", "at": 130_000 }));
        assert_eq!(v["accountLabel"], "Main login");
        assert!(v.get("alike").is_none());
    }

    #[test]
    fn tabs_the_same_limit_stopped_count_with_this_one() {
        let limit = stop(Kind::Limit, 100);
        assert_eq!(listed(&limit, None, || false, || 2)["alike"], 3);
        assert!(listed(&limit, None, || false, || 0).get("alike").is_none());
        assert!(listed(&limit, None, || true, || 2).get("alike").is_none());
    }

    #[test]
    fn nothing_to_set_without_a_reset_or_while_claude_waits_by_itself() {
        let unknown = listed(&stop(Kind::Limit, 0), None, || false, || 0);
        let itself = listed(&stop(Kind::Limit, 100), None, || true, || 0);
        let hold = listed(&stop(Kind::Hold, 0), None, || false, || 0);
        for v in [unknown, itself, hold] {
            assert!(v.get("continueAt").is_none(), "{v}");
            assert!(v.get("switchTo").is_none(), "{v}");
        }
    }

    #[test]
    fn only_a_change_to_what_waits_for_a_reset_lists_a_project_again() {
        let before = waiting(&[
            prompt("a", "app", KIND_LIMIT, 1),
            prompt("b", "web", KIND_LIMIT, 1),
        ]);
        let mut missed = prompt("b", "web", KIND_LIMIT, 1);
        missed.state = PromptState::Missed;
        let now = waiting(&[
            prompt("a", "app", KIND_LIMIT, 1),
            missed,
            prompt("c", "docs", "time", 1),
        ]);
        assert_eq!(moved(&before, &now), BTreeSet::from(["web".to_string()]));
        assert!(moved(&now, &now).is_empty());
    }
}
