// Claude Code folds the top of a dialog taller than the screen away, its rule
// and tabs first, and says so in a row over the hint: "↑ 6 more lines". The twin
// of src/agentDialogFold.ts.
use super::{is_blank, re};
use regex::Regex;
use std::sync::LazyLock;

static FOLD: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*↑ (\d+) more lines?\s*$"));
// The row sits right over the hint, which wraps in a narrow pane.
const MAX_HINT_ROWS: usize = 4;

/// Where `lines` say how much of the dialog is folded away, and how many rows it is.
fn fold<S: AsRef<str>>(lines: &[S]) -> Option<(usize, u16)> {
    let said = lines
        .iter()
        .map(AsRef::as_ref)
        .enumerate()
        .rev()
        .filter(|(_, line)| !is_blank(line));
    said.take(MAX_HINT_ROWS)
        .find_map(|(i, line)| Some((i, FOLD.captures(line)?[1].parse().ok()?)))
}

/// `lines` without the row that says how much of the dialog is folded away, and
/// how many rows it is: 0 for a dialog drawn whole.
pub(super) fn cut_fold<S: AsRef<str>>(lines: &[S]) -> (Vec<&str>, u16) {
    let mut rows: Vec<&str> = lines.iter().map(AsRef::as_ref).collect();
    let Some((at, folded)) = fold(lines) else {
        return (rows, 0);
    };
    rows.remove(at);
    (rows, folded)
}

/// How many rows of a dialog's top a screen ending in `lines` has no room for.
pub fn folded_rows<S: AsRef<str>>(lines: &[S]) -> u16 {
    let asked = super::above_draft(lines).unwrap_or(lines);
    fold(asked).map_or(0, |(_, folded)| folded)
}
