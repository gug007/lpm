// Claude with unsent text in its message box keeps the box under what it asks, and
// takes no answer until the text is sent or put away: "Send or clear your message
// to answer · ctrl+s to stash". The box gives it back with the next message sent.
// The twin of src/agentDialogDraft.ts.
use super::{is_blank, re, ANY_RULE};
use regex::Regex;
use std::sync::LazyLock;

static HINT: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*Send or clear your message"));
static WHOLE_HINT: LazyLock<Regex> =
    LazyLock::new(|| re(r"^Send or clear your message to answer(?: · \S+ to \S+)?$"));
static BOX: LazyLock<Regex> = LazyLock::new(|| re(r"^[❯!](?:\s|$)"));
static FIRST_CHOICE: LazyLock<Regex> = LazyLock::new(|| re(r"^(\s*) {2}(1\. )"));

/// The key that puts the text away.
pub const PUT_AWAY: &str = "\x13";

/// The rows of what Claude asks over a box that holds text, None where it doesn't.
pub fn above_draft<S: AsRef<str>>(lines: &[S]) -> Option<&[S]> {
    let hint = lines.iter().rposition(|line| HINT.is_match(line.as_ref()))?;
    let rows: Vec<&str> = lines[hint..]
        .iter()
        .map(AsRef::as_ref)
        .filter(|line| !is_blank(line))
        .collect();
    let rule = rows.iter().position(|line| ANY_RULE.is_match(line))?;
    if !rows.get(rule + 1).is_some_and(|line| BOX.is_match(line)) {
        return None;
    }
    // It wraps in a narrow pane.
    let whole = rows[..rule]
        .iter()
        .map(|line| line.trim())
        .collect::<Vec<_>>()
        .join(" ");
    WHOLE_HINT.is_match(&whole).then(|| &lines[..hint])
}

/// `above_draft` with the first choice highlighted, as Claude draws them once the
/// text is away: until then it highlights none.
pub(super) fn asked_over_draft<S: AsRef<str>>(lines: &[S]) -> Option<Vec<String>> {
    let mut rows: Vec<String> = above_draft(lines)?
        .iter()
        .map(|line| line.as_ref().to_string())
        .collect();
    if let Some(first) = rows.iter_mut().rfind(|line| FIRST_CHOICE.is_match(line)) {
        *first = FIRST_CHOICE.replace(first, "$1❯ $2").into_owned();
    }
    Some(rows)
}
