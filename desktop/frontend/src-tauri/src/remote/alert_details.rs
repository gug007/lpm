//! The lines an alert shows about what it asks. A command or a change with more of
//! them than fit says how many are left out, on a line of its own at the end, so
//! nobody allows one they saw only the start of.
use crate::action_exec::clip;
use crate::agent_dialog::AgentDialog;
use regex::Regex;
use serde_json::{json, Value};
use std::sync::LazyLock;

const MAX_CHARS: usize = 200;

static LEFT_OUT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^… (\d+) more lines?$").expect("left out pattern"));

pub(super) fn of(dialog: &AgentDialog) -> Vec<String> {
    let mut lines: Vec<String> = dialog.details.iter().map(|d| clip(d, MAX_CHARS)).collect();
    let missing = dialog.more.len() + usize::from(dialog.folded);
    if missing > 0 {
        lines.push(left_out(missing));
    }
    lines
}

fn left_out(count: usize) -> String {
    let lines = if count == 1 { "line" } else { "lines" };
    format!("… {count} more {lines}")
}

/// Leaves out one more of the lines shown. False once only their count is left.
pub(super) fn leave_out_one(details: &mut Vec<Value>) -> bool {
    let counted = details
        .last()
        .and_then(Value::as_str)
        .and_then(|line| LEFT_OUT.captures(line)?[1].parse::<usize>().ok());
    if counted.is_some() {
        details.pop();
    }
    let left = details.pop().is_some();
    let count = counted.unwrap_or(0) + usize::from(left);
    if count > 0 {
        details.push(json!(left_out(count)));
    }
    left
}

#[cfg(test)]
#[path = "alert_details_tests.rs"]
mod tests;
