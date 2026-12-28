// What a person leaves open in Claude Code's terminal hides what it asks: the detailed
// view, which says "dialog waiting" at most, a panel of its own, such as its settings
// or tasks, or unsent text, over which Claude only says that there is a question. The
// twin of src/agentDialogCover.ts.
use super::{
    draft::{said_over_box, PUT_AWAY},
    is_blank, re,
};
use crate::agent_box::{LEAVE_VIEW, PANEL_EDGE};
use regex::Regex;
use std::sync::LazyLock;

// It is cut short in a narrow pane: "dialog waiting · Showing detail…".
static DETAILED_VIEW: LazyLock<Regex> =
    LazyLock::new(|| re(r"^\s*(?:dialog waiting · )?Showing detail"));
const ESC: &str = "\x1b";

static HELD: LazyLock<Regex> = LazyLock::new(|| re(r"^Claude has a question for you\b"));
static WHOLE_HELD: LazyLock<Regex> = LazyLock::new(|| {
    re(r"^Claude has a question for you\. It shows once you send or clear what you['’]re typing\.$")
});

static CLOSES: LazyLock<Regex> = LazyLock::new(|| re(r"\besc to (?:close|go back)$"));
// These say "esc to cancel", as a question does, which Esc turns down.
static CANCELLED_PANEL: LazyLock<Regex> =
    LazyLock::new(|| re(r"^\s*(?:Select model|Theme|Export conversation|Rewind)\s*$"));
static CANCELS: LazyLock<Regex> = LazyLock::new(|| re(r"\besc to cancel$"));
const MAX_HINT_ROWS: usize = 3;

/// The key that takes away what hides Claude's question on the screen of `rows`, or None
/// when it isn't sure: Esc on the question itself would turn it down. What it uncovers
/// may be covered again, as a panel's inner page is by the panel.
pub fn cover_key(rows: &[String]) -> Option<&'static str> {
    let last = rows.iter().rfind(|row| !is_blank(row))?;
    if DETAILED_VIEW.is_match(last) {
        Some(LEAVE_VIEW)
    } else if holds_question(rows) {
        Some(PUT_AWAY)
    } else if closes_panel(rows) {
        Some(ESC)
    } else {
        None
    }
}

/// Whether Claude waits for the text in its message box to go. Not when it has put a text
/// away already: it keeps one, and the first would be lost.
fn holds_question(rows: &[String]) -> bool {
    let Some(from) = rows.iter().rposition(|row| HELD.is_match(row)) else {
        return false;
    };
    said_over_box(&rows[from..]).is_some_and(|over| {
        let said: Vec<&str> = over.said.iter().map(|row| row.trim()).collect();
        let typed = over.text.chars().skip(1).any(|c| !c.is_whitespace());
        !over.stashed && typed && WHOLE_HELD.is_match(&said.join(" "))
    })
}

fn closes_panel(rows: &[String]) -> bool {
    let Some(edge) = rows.iter().rposition(|row| PANEL_EDGE.is_match(row)) else {
        return false;
    };
    let panel: Vec<&str> = rows[edge + 1..]
        .iter()
        .map(String::as_str)
        .filter(|row| !is_blank(row))
        .collect();
    let hint: Vec<&str> = panel[panel.len().saturating_sub(MAX_HINT_ROWS)..]
        .iter()
        .map(|row| row.trim())
        .collect();
    let hint = hint.join(" ");
    CLOSES.is_match(&hint) || (CANCELS.is_match(&hint) && CANCELLED_PANEL.is_match(panel[0]))
}
