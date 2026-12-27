//! How long a command ran, kept on its row once it's over. Claude writes down
//! when it starts a call, after a yes it asked for and the calls before it, and
//! until a command is over that time is what its row counts from.
use crate::agent_conversation::{str_of, ToolCall, ToolState, What};
use crate::agent_conversation_background::AWAY;
use serde_json::Value;

/// A command over sooner than this says nothing of its time.
const WORTH_SAYING_SECS: u64 = 10;
/// A command started this much later than it was called waited to.
const WAITED_MS: i64 = 1000;

/// Claude started `call`, called at `called`.
pub(crate) fn began(call: &mut ToolCall, called: Option<i64>, now: Option<i64>) {
    let (Some(called), Some(now)) = (called, now) else {
        return;
    };
    if call.what == What::Run && call.state == ToolState::Running && now - called >= WAITED_MS {
        call.began = Some(now);
    }
}

/// `call`, called at `called`, came back at `now`. One turned down never ran,
/// one sent to the background runs on, and one the reader stopped wasn't done.
pub(crate) fn ended(call: &mut ToolCall, called: Option<i64>, now: Option<i64>) {
    let began = call.began.take().or(called);
    let ran = !call.note.starts_with("denied") && call.note != AWAY && call.note != "stopped";
    if let (Some(began), Some(now), true) = (began, now, ran) {
        took(call, now - began);
    }
}

/// `call` ran for `ms`.
pub(crate) fn took(call: &mut ToolCall, ms: i64) {
    let secs = ms.max(0) as u64 / 1000;
    if call.what == What::Run && call.state != ToolState::Running && secs >= WORTH_SAYING_SECS {
        call.took = Some(secs);
    }
}

/// How long Codex says the command of `item` ran, in ms.
pub(crate) fn codex_ms(item: &Value) -> Option<i64> {
    if str_of(item, "status") == "declined" {
        return None;
    }
    let duration = item.get("duration")?;
    let secs = duration.get("secs").and_then(Value::as_i64)?;
    let nanos = duration.get("nanos").and_then(Value::as_i64).unwrap_or(0);
    Some(secs * 1000 + nanos / 1_000_000)
}

#[cfg(test)]
#[path = "agent_conversation_ran_tests.rs"]
mod tests;
