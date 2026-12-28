//! What a Claude session runs, for the composer's model button. Claude states
//! its model and reasoning level on screen only in passing — a startup banner, a
//! confirmation line, a chip that fades — so a pane looked at an hour into a
//! conversation names neither. Two sources do: what the session said live
//! (claude_live_model.rs), and its transcript, where every assistant record
//! carries both and whose tail answers the question for a session of any age.
//! Each half comes from whichever said it last.
use crate::agent_last_answer::{collect_tail, complete_lines};
use crate::agent_session_titles::validate_project_name;
use crate::agent_usage::timestamp_millis;
use crate::claude_live_model::LiveReading;
use crate::config;
use serde::Serialize;
use serde_json::Value;

// One record is wanted and it is usually the last line of the file; this window
// covers a turn's worth of tool records before it without reading the megabytes
// a long conversation puts in front of them.
const TAIL_BYTES: u64 = 256 << 10;
// The model an SDK-side synthetic message is attributed to — no session ever
// runs it.
const SYNTHETIC_MODEL: &str = "<synthetic>";

/// The model and level a session runs, each with when it was true — the stamps
/// are what tell this reading from a fresher one taken off the pane. `at` is the
/// level's.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct ClaudeSessionState {
    pub(crate) model: String,
    pub(crate) effort: String,
    pub(crate) at: Option<i64>,
    #[serde(rename = "modelAt")]
    pub(crate) model_at: Option<i64>,
}

#[tauri::command(async)]
pub fn claude_session_state(
    project_name: String,
    session_id: String,
) -> Result<Option<ClaudeSessionState>, String> {
    if !crate::socketsrv::valid_session_id(&session_id) {
        return Err("invalid agent session id".into());
    }
    validate_project_name(&project_name)?;
    let live = crate::claude_live_model::reading(&session_id);
    let project = config::spawn_info(&project_name)?;
    if project.is_remote {
        return match live {
            Some(live) => Ok(newer(Some(live), None)),
            None => Err("agent session state is only available for local projects".into()),
        };
    }
    let transcript = crate::claude_dirs::transcript_for(&project, &session_id);
    let found =
        collect_tail(&transcript, TAIL_BYTES, 1, newest_state).map_err(|e| e.to_string())?;
    Ok(newer(live, found.into_iter().next()))
}

/// Each half from whichever source said it last. A transcript record without a
/// stamp loses to anything said live.
fn newer(
    live: Option<LiveReading>,
    recorded: Option<ClaudeSessionState>,
) -> Option<ClaudeSessionState> {
    let pick = |live: (String, i64), recorded: (String, Option<i64>)| {
        if !live.0.is_empty() && (recorded.0.is_empty() || live.1 >= recorded.1.unwrap_or(0)) {
            (live.0, Some(live.1))
        } else {
            recorded
        }
    };
    let live = live.unwrap_or_default();
    let recorded = recorded.unwrap_or_default();
    let (model, model_at) = pick(
        (live.model, live.model_at),
        (recorded.model, recorded.model_at),
    );
    let (effort, at) = pick(
        (live.effort, live.effort_at),
        (recorded.effort, recorded.at),
    );
    if model.is_empty() && effort.is_empty() {
        return None;
    }
    Some(ClaudeSessionState {
        model,
        effort,
        at,
        model_at,
    })
}

/// The newest model in the window and the newest level the session stood at,
/// which can be different records: a turn that ran at a one-off level still
/// names the model. Walked backwards so a long window costs the same as a
/// short one. Empty when the window says nothing, so the caller reads further.
fn newest_state(window: &str, _want: usize) -> Vec<ClaudeSessionState> {
    let mut state = ClaudeSessionState::default();
    for line in complete_lines(window).rev() {
        if !line.contains("\"type\":\"assistant\"") {
            continue;
        }
        let Some(record) = session_record(line) else {
            continue;
        };
        if state.model.is_empty() && !record.model.is_empty() {
            state.model = record.model;
            state.model_at = record.at;
        }
        if state.effort.is_empty() && !record.effort.is_empty() {
            state.effort = record.effort;
            state.at = record.at;
        }
        if !state.model.is_empty() && !state.effort.is_empty() {
            break;
        }
    }
    if state.model.is_empty() && state.effort.is_empty() {
        return Vec::new();
    }
    vec![state]
}

/// One assistant record's model, and its level when that is the level the
/// session stands at — empty otherwise.
pub(crate) fn session_record(line: &str) -> Option<ClaudeSessionState> {
    let record: Value = serde_json::from_str(line).ok()?;
    if record.get("type").and_then(Value::as_str) != Some("assistant") {
        return None;
    }
    // A sidechain is a spawned agent answering on its own model and level; what
    // it ran at says nothing about the session that spawned it.
    if record.get("isSidechain") == Some(&Value::Bool(true)) {
        return None;
    }
    let effort = record
        .get("effort")
        .and_then(Value::as_str)
        .unwrap_or_default();
    // Claude Code writes the level each turn ran at beside the session's own.
    // Where the two differ the turn was a one-off, and its level is not the one
    // the session stands at.
    let one_off = record
        .get("perTurnEffort")
        .and_then(Value::as_str)
        .is_some_and(|turn| turn != effort);
    let effort = if one_off { "" } else { effort };
    let model = record
        .get("message")
        .and_then(|message| message.get("model"))
        .and_then(Value::as_str)
        .filter(|model| *model != SYNTHETIC_MODEL)
        .unwrap_or_default();
    if effort.is_empty() && model.is_empty() {
        return None;
    }
    let at = timestamp_millis(&record);
    Some(ClaudeSessionState {
        model: model.to_string(),
        effort: effort.to_string(),
        at,
        model_at: at,
    })
}

#[cfg(test)]
#[path = "claude_session_state_tests.rs"]
mod tests;
