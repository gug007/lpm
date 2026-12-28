//! What stands between a message and an agent's input box, and the key that clears
//! it, so a message goes out alone and to the agent. The twin of the desktop's
//! src/components/terminal/clearAgentBox.ts and of mobile/shared/web/submit.js.
use crate::agent_rewind::{input_row, INPUT_BOX};
use regex::Regex;
use std::sync::LazyLock;

fn re(pattern: &str) -> Regex {
    Regex::new(pattern).unwrap()
}

/// Claude's detailed view covers its box, and drops what's typed.
static DETAILED_VIEW: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\bctrl\+o to toggle\b"));
pub(crate) const LEAVE_VIEW: &str = "\x0f";
/// Claude sets its draft aside, and brings it back once the next message is sent.
const SET_ASIDE: &str = "\x13";
/// Codex puts its draft in its history, where ↑ finds it. Pressed on an empty box
/// it would stop the turn instead.
const PUT_AWAY: &str = "\x03";
/// Out of shell mode, where an empty box would run a message as a command.
const LEAVE_SHELL: &str = "\x7f";

static CODEX_BOX: LazyLock<Regex> = LazyLock::new(|| re(r"^[›!](?:\s|$)"));
static PANEL_HINT: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)\besc (?:to )?(?:go )?(?:back|close|cancel|exit)\b"));
const HINT_ROWS: usize = 2;
/// The top of a panel, whose hint is out of sight in one taller than the screen.
pub(crate) static PANEL_EDGE: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*▔{20,}\s*$"));
/// Codex shows this under an empty box only.
const CODEX_EMPTY: &str = "? for shortcuts";

#[derive(Clone, Copy, PartialEq)]
pub(crate) enum BoxAgent {
    Claude,
    Codex,
}

impl BoxAgent {
    pub(crate) fn of(provider: &str) -> Option<Self> {
        match provider {
            "claude" => Some(Self::Claude),
            "codex" => Some(Self::Codex),
            _ => None,
        }
    }

    /// The first row of the box with what's typed there, None while something else
    /// is in its place. `typed` are the rows `drawn` without what's faint.
    pub(crate) fn row(self, typed: &[String], drawn: &[String]) -> Option<String> {
        match self {
            Self::Claude => input_row(typed)
                .filter(|row| INPUT_BOX.is_match(row))
                .cloned(),
            Self::Codex => codex_row(typed, drawn),
        }
    }

    /// The key that clears what's in the way of a message, None once nothing is.
    pub(crate) fn in_the_way(self, typed: &[String], drawn: &[String]) -> Option<&'static str> {
        let Some(row) = self.row(typed, drawn) else {
            let covered = self == Self::Claude && drawn.iter().any(|r| DETAILED_VIEW.is_match(r));
            return covered.then_some(LEAVE_VIEW);
        };
        let mut text = row.chars();
        let marker = text.next();
        if !text.as_str().trim().is_empty() {
            return Some(match self {
                Self::Claude => SET_ASIDE,
                Self::Codex => PUT_AWAY,
            });
        }
        (marker == Some('!')).then_some(LEAVE_SHELL)
    }

    /// Whether a panel a command opened is up in the box's place, and would take a
    /// message as keys.
    pub(crate) fn behind_panel(self, drawn: &[String]) -> bool {
        self.row(drawn, drawn).is_none()
            && (ends_on_panel_hint(drawn) || drawn.iter().any(|row| PANEL_EDGE.is_match(row)))
    }

    pub(crate) fn name(self) -> &'static str {
        match self {
            Self::Claude => "Claude",
            Self::Codex => "Codex",
        }
    }
}

fn ends_on_panel_hint(drawn: &[String]) -> bool {
    let shown = drawn.iter().rev().filter(|row| !row.trim().is_empty());
    shown.take(HINT_ROWS).any(|row| PANEL_HINT.is_match(row))
}

fn codex_row(typed: &[String], drawn: &[String]) -> Option<String> {
    let at = drawn.iter().rposition(|row| CODEX_BOX.is_match(row))?;
    if ends_on_panel_hint(drawn) {
        return None;
    }
    let marker = drawn[at].chars().take(1).collect::<String>();
    if drawn[at + 1..].iter().any(|row| row.contains(CODEX_EMPTY)) {
        return Some(marker);
    }
    let text = typed.get(at).map_or("", |row| row.trim_end());
    Some(if text.is_empty() {
        marker
    } else {
        text.to_string()
    })
}

#[cfg(test)]
#[path = "agent_box_tests.rs"]
mod tests;
