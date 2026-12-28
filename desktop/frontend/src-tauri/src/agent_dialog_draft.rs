// Claude with unsent text in its message box keeps the box under what it asks, and
// takes no answer until the text is sent or put away: "Send or clear your message
// to answer · ctrl+s to stash". The box gives it back with the next message sent.
// What it can't draw over the box, a plan, it only says is there
// (agent_dialog_cover.rs). The twin of src/agentDialogDraft.ts.
use super::{indent, is_blank, re, wrap::row_width, ANY_RULE, NAMED_RULE};
use regex::Regex;
use std::sync::LazyLock;

static HINT: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*Send or clear your message"));
static WHOLE_HINT: LazyLock<Regex> =
    LazyLock::new(|| re(r"^Send or clear your message to answer(?: · \S+ to \S+)*$"));
// Cut short in a narrow pane, where it doesn't wrap.
static CUT_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"^Send or clear your message\b.*…$"));
static BOX: LazyLock<Regex> = LazyLock::new(|| re(r"^[❯!](?:\s|$)"));
static STASHED: LazyLock<Regex> = LazyLock::new(|| re(r"\bdraft stashed\s*$"));
static FIRST_CHOICE: LazyLock<Regex> = LazyLock::new(|| re(r"^(\s*) {2}(1\. )"));
// How far short of the edge the notices Claude draws over its box end.
const EDGE: usize = 4;

/// The key that puts the text away.
pub const PUT_AWAY: &str = "\x13";

/// What Claude says right over its message box.
pub(super) struct OverBox<'a> {
    pub said: Vec<&'a str>,
    /// Whether it has a text put away.
    pub stashed: bool,
    /// The box's first row.
    pub text: &'a str,
}

/// What Claude says right over its message box, on the rows of `lines`: None where the box
/// isn't right under it. The notices it draws at the right edge there ("◐ medium ·
/// /effort", "draft stashed") aren't part of what it says.
pub(super) fn said_over_box<S: AsRef<str>>(lines: &[S]) -> Option<OverBox<'_>> {
    let rows: Vec<&str> = lines
        .iter()
        .map(AsRef::as_ref)
        .filter(|line| !is_blank(line))
        .collect();
    let rule = rows
        .iter()
        .position(|line| ANY_RULE.is_match(line) || NAMED_RULE.is_match(line))?;
    let text = *rows.get(rule + 1)?;
    if !BOX.is_match(text) {
        return None;
    }
    let edge = row_width(rows[rule]);
    let notice = |line: &&str| indent(line) > indent(rows[0]) && row_width(line) + EDGE >= edge;
    let (notices, said): (Vec<&str>, Vec<&str>) =
        rows[..rule].iter().copied().partition(|line| notice(line));
    Some(OverBox {
        said,
        stashed: notices.iter().any(|line| STASHED.is_match(line)),
        text,
    })
}

/// The rows of what Claude asks over a box that holds text, None where it doesn't.
pub fn above_draft<S: AsRef<str>>(lines: &[S]) -> Option<&[S]> {
    let hint = lines
        .iter()
        .rposition(|line| HINT.is_match(line.as_ref()))?;
    // It wraps in a narrow pane.
    let said: Vec<&str> = said_over_box(&lines[hint..])?
        .said
        .iter()
        .map(|line| line.trim())
        .collect();
    let whole =
        WHOLE_HINT.is_match(&said.join(" ")) || (said.len() == 1 && CUT_HINT.is_match(said[0]));
    whole.then(|| &lines[..hint])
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
