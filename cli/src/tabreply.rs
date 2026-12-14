//! What `lpm close`, `lpm when-done` and `lpm focus` say when the app can't tell
//! which tab was meant: a usage error (exit 2), as for every command that takes
//! a name.

use crate::error::RunError;
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Tab {
    pub tab: String,
    pub name: String,
}

pub fn with_error(mut reply: Value, error: &str) -> Value {
    if reply.is_object() {
        reply["error"] = json!(error);
    }
    reply
}

/// No one tab matches `wanted`: `result` says why, `tabs` are the ones open in
/// `place`, and `verb` is what to do with one by its id.
pub fn unknown_tab(result: &str, wanted: &str, place: &str, tabs: &[Tab], verb: &str) -> RunError {
    RunError::NotFound(match result {
        "noProject" => {
            format!("no open tab has the id {wanted:?}; to find one by name, pass -p <project>")
        }
        "notOpen" => {
            format!("no tab matches {wanted:?}: {place} hasn't been opened since lpm started")
        }
        "ambiguous" => format!(
            "{wanted:?} is ambiguous — {verb} one by its id:\n{}",
            listed(tabs)
        ),
        _ if tabs.is_empty() => {
            format!("no tab matches {wanted:?}: {place} has no open terminal tabs")
        }
        _ => format!(
            "no tab matches {wanted:?}\nopen in {place}:\n{}",
            listed(tabs)
        ),
    })
}

fn listed(tabs: &[Tab]) -> String {
    tabs.iter()
        .map(|t| format!("  {}  {}", t.tab, t.name))
        .collect::<Vec<_>>()
        .join("\n")
}
