//! Which turn of a Codex conversation a record belongs to, where the order they
//! were written in doesn't say: a command that outlives its turn is written once
//! it ends, among whatever the next turn did by then, and a "!" command and a
//! /compact are turns of their own that open with no prompt.
use crate::agent_conversation::{str_of, Body, Item, NoticeKind};
use serde_json::Value;

/// The turn being read.
#[derive(Default)]
pub(crate) struct Current {
    id: String,
    over: bool,
}

impl Current {
    /// A record that opens a turn, or says what it runs on.
    pub(crate) fn is(&mut self, payload: &Value) {
        let id = str_of(payload, "turn_id");
        if !id.is_empty() && id != self.id {
            self.id = id.to_string();
            self.over = false;
        }
    }

    pub(crate) fn ended(&mut self, payload: &Value) {
        self.over |= str_of(payload, "turn_id") == self.id;
    }

    /// Whether `turn` ended before the record being read.
    pub(crate) fn past(&self, turn: &str) -> bool {
        !self.id.is_empty() && (self.over || self.id != turn)
    }
}

fn of<'a>(turn: &'a str) -> impl Fn(&Item) -> bool + 'a {
    move |item| {
        item.id
            .strip_prefix(turn)
            .is_some_and(|rest| rest.starts_with(':'))
    }
}

/// Where what `turn` started at `at` goes among the entries: ahead of what the
/// turn did after it, its end included. `None` when none of the turn is there.
pub(crate) fn place(items: &[Item], turn: &str, at: i64) -> Option<usize> {
    let ours = of(turn);
    let last = items.iter().rposition(&ours)?;
    let later = |item: &Item| ours(item) && item.at.is_some_and(|its| its > at);
    Some(items.iter().position(later).unwrap_or(last + 1))
}

/// Where what started at `at` goes among the entries, whatever turn they're of.
pub(crate) fn place_by_time(items: &[Item], at: i64) -> usize {
    items
        .iter()
        .rposition(|item| item.at.is_none_or(|its| its <= at))
        .map_or(0, |before| before + 1)
}

/// The compaction that is all `turn` did, as a /compact's is. Codex compacting
/// by itself goes on to the prompt it made room for.
pub(crate) fn compacted_by_hand(items: &[Item], turn: &str) -> Option<usize> {
    let first = items.iter().position(of(turn))?;
    let compacted = matches!(
        items[first].body,
        Body::Notice {
            notice: NoticeKind::Compacted,
            ..
        }
    );
    (compacted && first + 1 == items.len()).then_some(first)
}

#[cfg(test)]
#[path = "agent_conversation_codex_turns_tests.rs"]
mod tests;
