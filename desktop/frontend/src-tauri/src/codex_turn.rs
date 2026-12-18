// What a Codex session's rollout says about the turn it was in.
//
// Codex runs no hook when a turn dies on an error — the plan's limit reached, a
// request refused — so its tab went on as working until the sweep
// (agentturn.rs) took its silence for an ending, and never said it failed. The
// rollout does: the turn's last record holds the error.
use crate::agent_conversation_codex::error;
use crate::agent_last_answer::{collect_tail, complete_lines, transcript_path};
use crate::agent_usage::timestamp_millis;
use crate::agentkind::AgentKind;
use crate::rt::AppHandle;
use crate::status::StatusEntry;
use serde_json::Value;
use tauri::Manager;

const TAIL_BYTES: u64 = 64 << 10;
/// A turn that has written this much since it began is taken to be going on.
const MAX_TAIL: usize = 4 << 20;
/// A turn refused at once can fail before the hook that announced it is heard.
const HOOK_LAG_MS: i64 = 2_000;

/// Whether the turn the Codex tab of `running` reported has died on an error.
pub fn failed(app: &AppHandle, project: &str, running: &StatusEntry) -> bool {
    if AgentKind::of_key(&running.key) != Some(AgentKind::Codex) {
        return false;
    }
    let hub = app.state::<crate::remote::RemoteHub>();
    let Some(session) = hub
        .agent_session(&running.pane_id)
        .filter(|session| session.provider == AgentKind::Codex.id())
    else {
        return false;
    };
    let Ok(Some(rollout)) = transcript_path(project, &session.provider, &session.session_id) else {
        return false;
    };
    let since = running.timestamp - HOOK_LAG_MS;
    collect_tail(&rollout, TAIL_BYTES, 1, |window, _| {
        let gave_up = (window.len() >= MAX_TAIL).then_some(None);
        failed_at(window).or(gave_up).into_iter().collect()
    })
    .is_ok_and(|found: Vec<Option<i64>>| found.first().copied().flatten() >= Some(since))
}

/// When the newest turn in `window` failed, or `Some(None)` when it didn't;
/// `None` when the window doesn't reach a record that says.
fn failed_at(window: &str) -> Option<Option<i64>> {
    complete_lines(window).rev().find_map(|line| {
        if !line.contains("\"task_") && !line.contains("\"turn_aborted\"") {
            return None;
        }
        let record = serde_json::from_str::<Value>(line).ok()?;
        let payload = record.get("payload")?;
        match payload.get("type")?.as_str()? {
            "task_complete" if !error(payload).is_empty() => Some(timestamp_millis(&record)),
            "task_started" | "task_complete" | "turn_aborted" => Some(None),
            _ => None,
        }
    })
}

#[cfg(test)]
#[path = "codex_turn_tests.rs"]
mod tests;
