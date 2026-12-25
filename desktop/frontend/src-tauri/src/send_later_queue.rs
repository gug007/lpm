//! The prompts queued behind a tab's agent, as a line: held when the person
//! stops the agent, let go again, and put in another order.

use crate::rt::AppHandle;
use crate::send_later::SendLaterStore;
use crate::send_later_model::{PromptState, ScheduledPrompt, KIND_DONE};
use std::sync::Arc;
use tauri::State;

/// Whether `item` waits in its own tab's queue, rather than for a time or for
/// another tab's agent.
pub fn queued(item: &ScheduledPrompt) -> bool {
    item.kind == KIND_DONE && item.after.is_none() && item.state != PromptState::Missed
}

fn queue_of<'a>(
    items: &'a mut [ScheduledPrompt],
    history_key: &'a str,
) -> impl Iterator<Item = &'a mut ScheduledPrompt> {
    items
        .iter_mut()
        .filter(move |i| i.history_key == history_key && queued(i))
}

/// Whether a prompt joining the tab's queue has to wait too: the queue is held.
pub fn paused(items: &[ScheduledPrompt], history_key: &str) -> bool {
    items
        .iter()
        .any(|i| i.history_key == history_key && queued(i) && i.paused)
}

/// Hold the tab's queue. One already told to go now still goes.
fn pause(items: &mut [ScheduledPrompt], history_key: &str) {
    queue_of(items, history_key)
        .filter(|i| !i.force)
        .for_each(|i| i.paused = true);
}

fn resume(items: &mut [ScheduledPrompt], history_key: &str) {
    queue_of(items, history_key).for_each(|i| i.paused = false);
}

/// Put the tab's queue in the order of `ids`. The prompts keep the queue's times
/// between them, since the time is the place; any `ids` leaves out go last.
fn reorder(items: &mut [ScheduledPrompt], history_key: &str, ids: &[String]) {
    let mut line: Vec<&mut ScheduledPrompt> = queue_of(items, history_key).collect();
    let mut times: Vec<i64> = line.iter().map(|i| i.created_at).collect();
    times.sort_unstable();
    for at in 1..times.len() {
        times[at] = times[at].max(times[at - 1] + 1);
    }
    let place = |id: &str| ids.iter().position(|i| i == id).unwrap_or(ids.len());
    line.sort_by_key(|i| (place(&i.id), i.created_at));
    for (item, at) in line.into_iter().zip(times) {
        item.created_at = at;
    }
}

#[tauri::command(async)]
pub fn send_later_pause_queue(
    app: AppHandle,
    store: State<'_, Arc<SendLaterStore>>,
    history_key: String,
) -> Result<(), String> {
    store.mutate(&app, |items| {
        pause(items, &history_key);
        Ok(())
    })
}

#[tauri::command(async)]
pub fn send_later_resume_queue(
    app: AppHandle,
    store: State<'_, Arc<SendLaterStore>>,
    history_key: String,
) -> Result<(), String> {
    store.mutate(&app, |items| {
        resume(items, &history_key);
        Ok(())
    })
}

#[tauri::command(async)]
pub fn send_later_reorder_queue(
    app: AppHandle,
    store: State<'_, Arc<SendLaterStore>>,
    history_key: String,
    ids: Vec<String>,
) -> Result<(), String> {
    store.mutate(&app, |items| {
        reorder(items, &history_key, &ids);
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn prompt(id: &str, tab: &str, created_at: i64) -> ScheduledPrompt {
        serde_json::from_value(json!({
            "id": id, "projectName": "app", "historyKey": tab, "text": id, "agent": "claude",
            "dueAt": 0, "createdAt": created_at, "state": "due", "kind": "done",
        }))
        .unwrap()
    }

    fn order(items: &[ScheduledPrompt]) -> Vec<&str> {
        let mut line: Vec<&ScheduledPrompt> = items.iter().collect();
        line.sort_by_key(|i| i.created_at);
        line.into_iter().map(|i| i.id.as_str()).collect()
    }

    #[test]
    fn a_stop_holds_its_own_tabs_queue_until_resumed() {
        let mut timed = prompt("timed", "t1", 1);
        timed.kind = "time".into();
        let mut now = prompt("now", "t1", 2);
        now.force = true;
        let mut items = vec![prompt("a", "t1", 3), prompt("other", "t2", 4), timed, now];
        pause(&mut items, "t1");
        let held: Vec<bool> = items.iter().map(|i| i.paused).collect();
        assert_eq!(held, [true, false, false, false]);
        assert!(paused(&items, "t1"));
        assert!(!paused(&items, "t2"));
        resume(&mut items, "t1");
        assert!(!paused(&items, "t1"));
    }

    #[test]
    fn a_new_order_moves_the_prompts_and_keeps_the_times() {
        let mut items = vec![
            prompt("a", "t1", 10),
            prompt("b", "t1", 20),
            prompt("c", "t1", 20),
        ];
        reorder(&mut items, "t1", &["c".into(), "a".into(), "b".into()]);
        assert_eq!(order(&items), ["c", "a", "b"]);
        assert_eq!(items[2].created_at, 10);
    }

    #[test]
    fn a_prompt_queued_meanwhile_goes_last_and_a_sent_one_is_skipped() {
        let mut items = vec![
            prompt("a", "t1", 10),
            prompt("b", "t1", 20),
            prompt("new", "t1", 30),
        ];
        reorder(&mut items, "t1", &["b".into(), "sent".into(), "a".into()]);
        assert_eq!(order(&items), ["b", "a", "new"]);
    }

    #[test]
    fn only_a_held_prompt_says_so() {
        let mut item = prompt("a", "t1", 1);
        assert!(!serde_json::to_string(&item).unwrap().contains("paused"));
        item.paused = true;
        assert!(serde_json::to_string(&item)
            .unwrap()
            .contains("\"paused\":true"));
    }
}
