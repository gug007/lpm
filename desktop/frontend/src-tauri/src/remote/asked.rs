//! What an agent's screen asked at one moment, to tell the question that came up
//! behind an answered one from the same question still there.
use super::agent_screen::unwrapped;
use crate::agent_dialog::{self, AgentDialog};

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Asked {
    id: String,
    /// Which of the questions waiting it is: 2 for "2 of 3".
    nth: u32,
    question: String,
    /// What it is about, without the spaces and line breaks another width draws
    /// it with. None while a short screen folds some of it away.
    about: Option<String>,
}

impl Asked {
    pub(crate) fn of(dialog: &AgentDialog) -> Self {
        let about = || {
            dialog
                .details
                .iter()
                .chain(&dialog.more)
                .map(|l| unwrapped(l))
                .collect()
        };
        Asked {
            id: agent_dialog::fingerprint(dialog),
            nth: nth(dialog),
            question: unwrapped(&dialog.question),
            about: (dialog.folded == 0).then(about),
        }
    }

    /// Whether `dialog` is this very question, drawn as it was.
    pub(super) fn names(&self, dialog: &AgentDialog) -> bool {
        self.id == agent_dialog::fingerprint(dialog) && self.nth == nth(dialog)
    }

    /// Whether this is a question after `before`, rather than the same one with
    /// words typed in its box or drawn at another size.
    pub(crate) fn another(&self, before: &Asked) -> bool {
        self.nth != before.nth
            || self.question != before.question
            || matches!((&self.about, &before.about), (Some(now), Some(then)) if now != then)
    }
}

/// Claude numbers the questions only while several wait.
fn nth(dialog: &AgentDialog) -> u32 {
    let first = dialog.place.as_deref().and_then(|p| p.split(' ').next());
    first.and_then(|n| n.parse().ok()).unwrap_or(1)
}

#[cfg(test)]
#[path = "asked_tests.rs"]
mod tests;
