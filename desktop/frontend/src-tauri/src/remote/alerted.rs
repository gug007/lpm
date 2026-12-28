//! What phones were told each agent asks, so an answer to an alert meets the
//! question it was sent for, and the one that comes up behind it is told too.
use super::{dialog, RemoteHub};
use crate::agent_dialog;
use crate::status::StatusEntry;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};

const CHANGED: &str = "The question changed. Open the tab to answer it.";

/// The last alert each terminal's agent was announced with: when its wait began,
/// and the dialog the alert showed.
static ALERTED: LazyLock<Mutex<HashMap<String, (i64, String)>>> = LazyLock::new(Default::default);

pub(super) fn note(terminal: &str, ts: i64, dialog: &Value) {
    if let Some(id) = dialog["id"].as_str() {
        let mut alerted = ALERTED.lock().unwrap();
        alerted.insert(terminal.to_string(), (ts, id.to_string()));
    }
}

pub(super) fn forget(terminal: &str) {
    ALERTED.lock().unwrap().remove(terminal);
}

pub(super) fn shown(terminal: &str, ts: i64) -> Option<String> {
    let alerted = ALERTED.lock().unwrap();
    let (at, id) = alerted.get(terminal)?;
    (*at == ts).then(|| id.clone())
}

/// Whether Deny on an alert may press Esc on `terminal`: only while the screen
/// shows the dialog the alert did (`named`). An older phone doesn't name it, and
/// is refused where another question than the one it was told of is up.
pub(super) fn may_deny(
    hub: &RemoteHub,
    terminal: &str,
    named: &str,
    ts: i64,
) -> Result<(), String> {
    let now = dialog::on_screen(hub, terminal).map(|d| agent_dialog::fingerprint(&d));
    if named.is_empty() {
        return match (shown(terminal, ts), now) {
            (Some(shown), Some(now)) if shown != now => Err(CHANGED.into()),
            _ => Ok(()),
        };
    }
    let now = now.ok_or("The question isn't on the screen any more. Open the tab to answer it.")?;
    if now == named {
        Ok(())
    } else {
        Err(CHANGED.into())
    }
}

/// Forgets what was pushed about agents of `project` that wait on the question
/// after it, which is then news like any other.
pub(super) fn forget_answered(
    pushed: &mut HashMap<(String, String), (String, i64)>,
    project: &str,
    entries: &[StatusEntry],
) {
    for e in entries.iter().filter(|e| e.follows) {
        let key = (project.to_string(), e.key.clone());
        if pushed.get(&key).is_some_and(|(_, at)| *at < e.timestamp) {
            pushed.remove(&key);
        }
    }
}

#[cfg(test)]
#[path = "alerted_tests.rs"]
mod tests;
