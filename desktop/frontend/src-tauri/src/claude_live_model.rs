//! What a running Claude session last said about itself, in Claude's own words:
//! the status line input names its model and level, how full its context window
//! is and what it has cost on every redraw, and lpm's SessionStart hook names the
//! model as a session starts or resumes. The transcript only catches up after a
//! reply, so these are the newest word on a session — the composer's model
//! button reads them through `claude_session_state`, the Conversation view's
//! context meter through `agent_conversation_usage`. Held in memory: Claude says
//! it all again on its next redraw after a restart.
use crate::rt::AppHandle;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use tauri::Emitter;

// Status lines arrive from every Claude session on the machine, inside lpm or
// not; the oldest are dropped past this many.
const KEEP: usize = 256;

pub(crate) const CHANGED_EVENT: &str = "claude-live-model";

/// One session's latest model, level and usage, each stamped with when it was
/// said.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct LiveReading {
    pub model: String,
    pub model_at: i64,
    pub effort: String,
    pub effort_at: i64,
    pub usage: LiveUsage,
}

/// Only sessions whose status line lpm forwards (the plan limits setting) say
/// it; the context meter reads the transcript for the rest.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct LiveUsage {
    /// Percent of the window left.
    pub left: Option<f64>,
    pub window: Option<u64>,
    /// The tokens `left` was worked out from.
    pub tokens: Option<u64>,
    /// Dollars, as Claude Code counts them.
    pub cost: Option<f64>,
    pub at: i64,
}

fn readings() -> &'static Mutex<HashMap<String, LiveReading>> {
    static READINGS: OnceLock<Mutex<HashMap<String, LiveReading>>> = OnceLock::new();
    READINGS.get_or_init(Default::default)
}

pub(crate) fn reading(session_id: &str) -> Option<LiveReading> {
    readings().lock().ok()?.get(session_id).cloned()
}

/// A model id as Claude reports it: `claude-fable-5-2`, `claude-opus-5[1m]`,
/// a Bedrock or Vertex id. It ends up in the socket frame of a hook that remote
/// hosts may also send, so only a plain token is kept.
pub(crate) fn valid_model(model: &str) -> bool {
    !model.is_empty()
        && model.len() <= 100
        && model
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "._:@/[]-".contains(c))
}

fn valid_effort(effort: &str) -> bool {
    !effort.is_empty() && effort.len() <= 24 && effort.chars().all(|c| c.is_ascii_lowercase())
}

fn statusline_fields(payload: &Value) -> Option<(&str, Option<&str>, Option<&str>)> {
    let session = payload
        .get("session_id")
        .and_then(Value::as_str)
        .filter(|id| crate::socketsrv::valid_session_id(id))?;
    let model = payload
        .get("model")
        .and_then(|m| m.get("id"))
        .and_then(Value::as_str);
    let effort = payload
        .get("effort")
        .and_then(|e| e.get("level"))
        .and_then(Value::as_str);
    Some((session, model, effort))
}

fn usage_of(payload: &Value) -> Option<LiveUsage> {
    let number = |pointer: &str| {
        payload
            .pointer(pointer)
            .and_then(Value::as_f64)
            .filter(|n| n.is_finite() && *n >= 0.0)
    };
    let usage = LiveUsage {
        left: number("/context_window/remaining_percentage").map(|n| n.min(100.0)),
        window: number("/context_window/context_window_size").map(|n| n as u64),
        tokens: number("/context_window/total_input_tokens").map(|n| n as u64),
        cost: number("/cost/total_cost_usd"),
        at: 0,
    };
    let said = usage.left.is_some() || usage.window.is_some() || usage.cost.is_some();
    said.then_some(usage)
}

/// Record what was said, returning whether it changed the model or level. A
/// redraw that repeats itself still moves the stamps: the reading is true as of
/// now. Usage is no news: the context meter polls for it.
fn record_in(
    map: &mut HashMap<String, LiveReading>,
    session: &str,
    model: Option<&str>,
    effort: Option<&str>,
    usage: Option<LiveUsage>,
    now: i64,
) -> bool {
    let model = model.filter(|m| valid_model(m));
    let effort = effort.filter(|e| valid_effort(e));
    if model.is_none() && effort.is_none() && usage.is_none() {
        return false;
    }
    let entry = map.entry(session.to_string()).or_default();
    let mut changed = false;
    if let Some(model) = model {
        changed |= entry.model != model;
        entry.model = model.to_string();
        entry.model_at = now;
    }
    if let Some(effort) = effort {
        changed |= entry.effort != effort;
        entry.effort = effort.to_string();
        entry.effort_at = now;
    }
    if let Some(usage) = usage {
        entry.usage = LiveUsage { at: now, ..usage };
    }
    if map.len() > KEEP {
        let oldest = map
            .iter()
            .min_by_key(|(_, r)| r.model_at.max(r.effort_at).max(r.usage.at))
            .map(|(id, _)| id.clone());
        if let Some(oldest) = oldest {
            map.remove(&oldest);
        }
    }
    changed
}

fn store(
    session: &str,
    model: Option<&str>,
    effort: Option<&str>,
    usage: Option<LiveUsage>,
) -> bool {
    readings().lock().is_ok_and(|mut map| {
        record_in(
            &mut map,
            session,
            model,
            effort,
            usage,
            crate::status::now_millis(),
        )
    })
}

/// Record a status line input, returning its session when the model or level
/// changed.
pub(crate) fn record_statusline(payload: &Value) -> Option<&str> {
    let (session, model, effort) = statusline_fields(payload)?;
    store(session, model, effort, usage_of(payload)).then_some(session)
}

// Only the news: a status line redraws far more often than it changes.
fn changed(app: &AppHandle, session: &str) {
    let _ = app.emit(CHANGED_EVENT, serde_json::json!({ "sessionId": session }));
}

/// A status line input, as the usage-limit forwarder hands it over.
pub(crate) fn note_statusline(app: &AppHandle, payload: &Value) {
    if let Some(session) = record_statusline(payload) {
        changed(app, session);
    }
}

/// The model a session started or resumed on, from lpm's SessionStart hook.
pub(crate) fn note_session_start(app: &AppHandle, session: &str, model: &str) {
    if store(session, Some(model), None, None) {
        changed(app, session);
    }
}

#[cfg(test)]
#[path = "claude_live_model_tests.rs"]
mod tests;
