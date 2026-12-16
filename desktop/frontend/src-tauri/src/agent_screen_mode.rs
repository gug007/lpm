//! The permission mode Claude Code is in, which its terminal screen names under
//! the input box as it changes: "⏸ plan mode on (shift+tab to cycle)". Its
//! transcript says it only with the next prompt.
use crate::agent_screen_tail::is_rule;
use regex::Regex;
use serde_json::{json, Value};
use std::sync::LazyLock;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Mode {
    Ask,
    AcceptEdits,
    Plan,
    Auto,
    DontAsk,
    Bypass,
}

/// What ⇧⇥ gets to in every Claude Code. Auto is there only for some accounts.
const ALWAYS: [Mode; 3] = [Mode::Ask, Mode::AcceptEdits, Mode::Plan];

static NAMED: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"^\s*(?:⏵⏵|▶▶|⏸)\s+(manual mode|accept edits|plan mode|auto mode|don.t ask|bypass permissions) on\b",
    )
    .unwrap()
});
/// A Claude Code that doesn't name the mode that asks first shows this in it.
static UNNAMED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s*\? for shortcuts\b").unwrap());

impl Mode {
    /// As Claude Code's transcripts and `--permission-mode` spell it.
    pub(crate) fn value(self) -> &'static str {
        match self {
            Mode::Ask => "default",
            Mode::AcceptEdits => "acceptEdits",
            Mode::Plan => "plan",
            Mode::Auto => "auto",
            Mode::DontAsk => "dontAsk",
            Mode::Bypass => "bypassPermissions",
        }
    }

    pub(crate) fn label(self) -> &'static str {
        match self {
            Mode::Ask => "Ask First",
            Mode::AcceptEdits => "Accept Edits",
            Mode::Plan => "Plan First",
            Mode::Auto => "Auto",
            Mode::DontAsk => "Don't Ask",
            Mode::Bypass => "Skip Permissions",
        }
    }

    /// The mode a phone may ask for: never one that stops asking altogether.
    pub(crate) fn wanted(value: &str) -> Option<Mode> {
        [Mode::Ask, Mode::AcceptEdits, Mode::Plan, Mode::Auto]
            .into_iter()
            .find(|mode| mode.value() == value)
    }

    fn named(words: &str) -> Mode {
        match words {
            "manual mode" => Mode::Ask,
            "accept edits" => Mode::AcceptEdits,
            "plan mode" => Mode::Plan,
            "auto mode" => Mode::Auto,
            "bypass permissions" => Mode::Bypass,
            _ => Mode::DontAsk,
        }
    }
}

/// A tab's mode as a phone shows it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct ShownMode {
    pub mode: Mode,
    /// The tab has been in Auto, so its account has it.
    pub auto: bool,
}

impl ShownMode {
    pub(crate) fn json(self) -> Value {
        let choice = |mode: Mode| json!({ "value": mode.value(), "label": mode.label() });
        let mut shown = choice(self.mode);
        let offered = ALWAYS
            .into_iter()
            .chain(self.auto.then_some(Mode::Auto))
            .map(choice);
        shown["choices"] = offered.collect();
        shown
    }
}

/// The mode named under the input box, the last pair of rules on the screen.
pub(crate) fn read(rows: &[String]) -> Option<Mode> {
    let rule = rows.iter().rposition(|row| is_rule(row))?;
    let under = &rows[rule + 1..];
    let named = under.iter().find_map(|row| NAMED.captures(row));
    if let Some(named) = named {
        return Some(Mode::named(&named[1]));
    }
    under
        .iter()
        .any(|row| UNNAMED.is_match(row))
        .then_some(Mode::Ask)
}

#[cfg(test)]
#[path = "agent_screen_mode_tests.rs"]
mod tests;
