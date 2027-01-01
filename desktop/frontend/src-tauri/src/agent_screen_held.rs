//! What holds Claude Code up, which only its screen says: a request it keeps
//! trying again, a plan's limit it waits out to go on by itself, or its
//! conversation it sums up to free up context. The twin of
//! src/conversation/agentHeld.ts, which the desktop reads it with: keep the two
//! in step.
use crate::agent_screen_tail::is_rule;
use regex::Regex;
use serde::Serialize;
use std::sync::LazyLock;

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub(crate) enum Held {
    /// A request failed, and goes out again in `secs`.
    Retry {
        reason: String,
        secs: u32,
        attempt: u32,
        of: u32,
    },
    /// The turn goes on by itself `when` the limit resets: "at 4am", "shortly".
    Limit { when: String },
    /// The conversation is being summed up.
    Compact,
}

impl Held {
    fn key(&self) -> (&str, u32, u32) {
        match self {
            Held::Retry {
                reason,
                attempt,
                of,
                ..
            } => (reason, *attempt, *of),
            Held::Limit { when } => (when, 0, 0),
            Held::Compact => ("", 0, 0),
        }
    }
}

impl PartialEq for Held {
    /// Two reads of one try are the same, though its seconds run down.
    fn eq(&self, other: &Self) -> bool {
        self.key() == other.key()
    }
}

/// How many rows over the input box, and under it, can say it.
const NEAR: usize = 4;
/// Claude's to-dos and a prompt that waits come between its spinner and the box.
const UNDER_SPINNER: usize = 16;

static RETRY: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"^\s*[^\s\w]\s+(.+?) · [Rr]etrying in (?:(\d+)m ?)?(\d+) ?s(?:econds?)?…? (?:· |\()attempt (\d+)/(\d+)",
    )
    .unwrap()
});
static LIMIT: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"^\s*Continuing (?:automatically )?(.+?) · esc to cancel").unwrap()
});
static COMPACT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^ ?[^\s\w⏺●❯>] Compacting conversation…").unwrap());

pub(crate) fn read(rows: &[String]) -> Option<Held> {
    let rows: Vec<&str> = rows.iter().map(|row| row.trim_end()).collect();
    let rules: Vec<usize> = (0..rows.len()).filter(|&i| is_rule(rows[i])).collect();
    let [.., top, bottom] = rules[..] else {
        return None;
    };
    let above: Vec<&str> = rows[..top]
        .iter()
        .copied()
        .filter(|row| !row.is_empty())
        .collect();
    let spinner = &above[above.len().saturating_sub(UNDER_SPINNER)..];
    if spinner.iter().any(|row| COMPACT.is_match(row)) {
        return Some(Held::Compact);
    }
    retry(&above[above.len().saturating_sub(NEAR)..]).or_else(|| limit(&rows[bottom + 1..]))
}

/// The line is its own, or runs over two rows of a narrow terminal.
fn retry(rows: &[&str]) -> Option<Held> {
    (0..rows.len()).rev().find_map(|i| {
        let wrapped = || Some(format!("{} {}", rows[i], rows.get(i + 1)?.trim_start()));
        let said = RETRY.captures(rows[i]).map(|said| held(&said));
        said.or_else(|| RETRY.captures(&wrapped()?).map(|said| held(&said)))
    })
}

fn held(said: &regex::Captures) -> Held {
    let number = |at: usize| {
        said.get(at)
            .and_then(|n| n.as_str().parse().ok())
            .unwrap_or(0)
    };
    Held::Retry {
        reason: said[1].to_string(),
        secs: number(2) * 60 + number(3),
        attempt: number(4),
        of: number(5),
    }
}

fn limit(rows: &[&str]) -> Option<Held> {
    let said = rows.iter().take(NEAR).find_map(|row| LIMIT.captures(row))?;
    Some(Held::Limit {
        when: said[1].to_string(),
    })
}

#[cfg(test)]
#[path = "agent_screen_held_tests.rs"]
mod tests;
