// Claude Code shortens a dialog taller than the screen. It folds the top away, its rule
// and tabs first, and says so in a row over the hint: "↑ 6 more lines". It leaves answers
// out too, said in that row ("↑ 1 more line · +2 more options") or in the list, where the
// missing ones go ("↓ 3 more"), and draws an arrow in the marker's place on the answer they
// come before or after. The twin of src/agentDialogFold.ts.
use super::{indent, is_blank, re, SOLID_RULE};
use regex::Regex;
use std::borrow::Cow;
use std::sync::LazyLock;

/// What a screen has no room for: `folded` rows of a dialog's top, and `unlisted` answers.
#[derive(Clone, Copy, Default)]
pub(super) struct Lacks {
    pub folded: u16,
    pub unlisted: u16,
}

// It also says that the answer in your own words is ticked, and is cut short in a narrow
// pane: "↑ 2 more lines · +2 more options · Option 5 selected".
static FOLD: LazyLock<Regex> = LazyLock::new(|| {
    re(concat!(
        r"^\s*(?:↑ (\d+) more lines?|\+(\d+) more options?|Option \d+ selected)",
        r"(?: · \+(\d+) more(?: options?| ?[a-z]*…))?",
        r"(?: · Option \d+ selected| ?·? ?[^·]*…)?\s*$"
    ))
});
// Over a message box that holds text it folds the end away instead: "↓ 5 more lines".
static CUT_BELOW: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*↓ (\d+) more lines?\s*$"));
static MORE_ANSWERS: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*[↑↓] (\d+) more\s*$"));
static NUMBERED: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*(?:\S\s+)?\d{1,2}\.\s"));
static MORE_PAST: LazyLock<Regex> = LazyLock::new(|| re(r"^( {0,3})[↑↓](\s+\d{1,2}\.\s)"));
// What the hint of an "Ask" question says, which drops its first parts where they
// don't fit.
static ASK_HINT: LazyLock<Regex> = LazyLock::new(|| {
    re(
        r"^(?:↑/↓ to navigate · |(?:←/→ to switch|space to toggle|enter to (?:select|submit)) · .*esc to cancel$)",
    )
});
// On the answer in your own words of a pick-many question, and on its Submit: other
// dialogs say it too.
static BOXED_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"^enter to confirm · .*esc to cancel$"));
const MAX_HINT_LINES: usize = 3;
// The row sits right over the hint, which wraps in a narrow pane.
const MAX_HINT_ROWS: usize = 4;
// Claude doesn't say how tall the answers it left out are: enough for one with a long
// description, as a terminal no one sees may be taller than it needs.
const ANSWER_ROWS: u16 = 12;

fn count(said: Option<regex::Match>) -> u16 {
    said.and_then(|n| n.as_str().parse().ok()).unwrap_or(0)
}

/// Whether a dialog whose tabs are folded away is one of the "Ask" questions, by the
/// hint at its end, which wraps in a narrow pane. `boxed`: its answers have boxes.
pub(super) fn asks_under_hint<S: AsRef<str>>(lines: &[S], boxed: bool) -> bool {
    let mut hint = String::new();
    lines
        .iter()
        .rev()
        .map(|line| line.as_ref().trim())
        .filter(|line| !line.is_empty())
        .take(MAX_HINT_LINES)
        .any(|line| {
            hint = if hint.is_empty() {
                line.to_string()
            } else {
                format!("{line} {hint}")
            };
            ASK_HINT.is_match(&hint) || (boxed && BOXED_HINT.is_match(&hint))
        })
}

/// `lines` with the row that says what is folded away blanked out, and what it says.
pub(super) fn cut_fold<S: AsRef<str>>(lines: &[S]) -> (Vec<&str>, Lacks) {
    let mut rows: Vec<&str> = lines.iter().map(AsRef::as_ref).collect();
    let said = rows
        .iter()
        .enumerate()
        .rev()
        .filter(|(_, line)| !is_blank(line))
        .take(MAX_HINT_ROWS)
        .find_map(|(i, line)| Some((i, FOLD.captures(line)?)));
    let Some((at, m)) = said else {
        return (rows, Lacks::default());
    };
    let lacks = Lacks {
        folded: count(m.get(1)),
        unlisted: count(m.get(2).or(m.get(3))),
    };
    rows[at] = "";
    (rows, lacks)
}

/// The rows of the dialog at the end of `lines`: those under the last full-width rule.
fn dialog_start<S: AsRef<str>>(lines: &[S]) -> usize {
    lines
        .iter()
        .rposition(|line| SOLID_RULE.is_match(line.as_ref()))
        .map_or(0, |rule| rule + 1)
}

/// `lines` without what says that answers are missing from the dialog at their end, and
/// how many the list itself says are.
pub(super) fn cut_unlisted<'a>(lines: &[&'a str]) -> (Vec<Cow<'a, str>>, u16) {
    let start = dialog_start(lines);
    let mut unlisted: u16 = 0;
    let mut rows = Vec::with_capacity(lines.len());
    for (i, line) in lines.iter().enumerate() {
        if i < start {
            rows.push(Cow::Borrowed(*line));
        } else if let Some(more) = MORE_ANSWERS.captures(line) {
            unlisted = unlisted.saturating_add(count(more.get(1)));
        } else {
            rows.push(MORE_PAST.replace(line, "${1} ${2}"));
        }
    }
    (rows, unlisted)
}

/// Whether the numbered answers of a dialog go on where row `i` says there are more: a
/// settings panel's list, or a form's, scrolls however tall the screen is.
fn in_answers(lines: &[&str], i: usize) -> bool {
    let by = if lines[i].contains('↑') {
        lines.get(i + 1)
    } else {
        let mut over = lines[..i].iter();
        over.rfind(|line| !is_blank(line) && indent(line) <= indent(lines[i]))
    };
    by.is_some_and(|line| NUMBERED.is_match(line))
}

/// How many rows taller a screen ending in `lines` has to be to hold the dialog whole:
/// 0 when it does.
pub fn folded_rows<S: AsRef<str>>(lines: &[S]) -> u16 {
    let held = super::above_draft(lines);
    let below = held
        .and_then(|rows| rows.iter().rfind(|line| !is_blank(line.as_ref())))
        .and_then(|line| CUT_BELOW.captures(line.as_ref()))
        .map_or(0, |m| count(m.get(1)));
    let (rows, lacks) = cut_fold(held.unwrap_or(lines));
    let listed = (dialog_start(&rows)..rows.len())
        .filter_map(|i| Some((i, MORE_ANSWERS.captures(rows[i])?)))
        .filter(|(i, _)| in_answers(&rows, *i))
        .fold(0, |sum: u16, (_, more)| {
            sum.saturating_add(count(more.get(1)))
        });
    let answers = lacks.unlisted.saturating_add(listed);
    lacks
        .folded
        .saturating_add(below)
        .saturating_add(answers.saturating_mul(ANSWER_ROWS))
}
