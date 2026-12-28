use super::{
    flagged, interrupted, is_note, refusal, says, says_in, starts_no_turn, stop_key_at,
    transcript_of, user_text, MAX_TAIL, TAIL_BYTES,
};
use crate::agent_conversation_claude::tool_results;
use crate::agent_last_answer::{collect_tail, complete_lines};
use crate::agent_usage::timestamp_millis;
use serde_json::Value;
use std::cell::Cell;
use std::path::Path;

/// lpm's own hook runs beside what cuts a turn short, and can report after it.
pub(super) const REPORTED_AFTER_MS: i64 = 2_000;

/// How the records of a turn begin that Claude writes for a skill and for a
/// background task reporting back. A command of Claude's own, which starts no
/// turn, opens with its name instead.
const TURN_TEXT: [&str; 2] = ["<command-message>", "<task-notification>"];

/// Whether the quiet turn the Claude session under `key` last reported on at `heard`
/// from `pane` was stopped, or never began as a hook of the user's refused its prompt:
/// no other hook says so.
pub fn cut_short(project: &str, key: &str, pane: &str, account: Option<&str>, heard: i64) -> bool {
    let since = heard - REPORTED_AFTER_MS;
    let stop = stop_key_at(pane).filter(|at| *at >= since);
    transcript_of(project, key, account).is_some_and(|transcript| {
        (stop.is_some() || says_in(transcript.clone()) == Some(false))
            && cut_short_in(&transcript, since, stop)
    })
}

/// `stop` is when a stop key was last pressed: on a turn with no answer yet, it
/// leaves no note.
pub(super) fn cut_short_in(transcript: &Path, since: i64, stop: Option<i64>) -> bool {
    let so_far = Cell::new(false);
    collect_tail(transcript, TAIL_BYTES, 1, |window, _| {
        match read(window, since, stop) {
            Reading::Decided(short) => vec![short],
            Reading::SoFar(short) if window.len() as u64 >= MAX_TAIL => vec![short],
            Reading::SoFar(short) => {
                so_far.set(short);
                Vec::new()
            }
        }
    })
    .is_ok_and(|found| found.first().copied().unwrap_or(so_far.get()))
}

enum Reading {
    Decided(bool),
    /// The window opens after the record that decides, as a chat's first request to
    /// the API is long. What it comes to if there is none, in a chat's first turn.
    SoFar(bool),
}

fn read(window: &str, since: i64, stop: Option<i64>) -> Reading {
    let stopped = |at: Option<i64>| at.zip(stop).is_some_and(|(at, stop)| stop >= at);
    let mut requested = false;
    // When a record that is no prompt began the turn. Claude also writes them in the
    // middle of one, so it counts only with nothing of an answer before it.
    let mut began = None;
    let records = complete_lines(window)
        .rev()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .filter(|record| !flagged(record, "isSidechain"));
    for record in records {
        let kind = record.get("type").and_then(Value::as_str);
        if kind == Some("user") && starts_no_turn(&record) {
            if began.is_none() && (requested || begins_turn(&record)) {
                began = timestamp_millis(&record);
            }
            continue;
        }
        let Some(goes_on) = says(&record) else {
            continue;
        };
        if kind == Some("api-request") && stop.is_some() {
            requested = true;
            continue;
        }
        if goes_on {
            let asked = kind == Some("user") && !is_tool_result(&record);
            // Another began since, when a stop left this one with no answer and no note.
            let at = began.or_else(|| timestamp_millis(&record));
            return Reading::Decided(asked && stopped(at));
        }
        if !requested && began.is_none() && noted_stop(&record) {
            return Reading::Decided(timestamp_millis(&record).is_some_and(|at| at >= since));
        }
        return Reading::Decided(stopped(began));
    }
    Reading::SoFar(stopped(began))
}

fn begins_turn(record: &Value) -> bool {
    let text = record.pointer("/message/content").and_then(user_text);
    !is_note(record)
        && text.is_some_and(|text| TURN_TEXT.iter().any(|start| text.starts_with(start)))
}

fn is_tool_result(record: &Value) -> bool {
    tool_results(record.pointer("/message/content")).is_some()
}

fn noted_stop(record: &Value) -> bool {
    refusal(record).is_some() || record.pointer("/message/content").is_some_and(interrupted)
}
