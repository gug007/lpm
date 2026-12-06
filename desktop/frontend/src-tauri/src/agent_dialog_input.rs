// The rows of Claude Code's dialogs that aren't a plain answer: a text box,
// whose answer is what's written in it (a question's "Type something.", a
// plan's "Tell Claude what to change"), and "Chat about this", which ends the
// question to talk it over in a message. Text typed into a box shows in place
// of its label, so a box is also known by where it sits: over "Chat about
// this", past the rule, or over the hint that Shift+Tab approves a plan with it.
// The twin of src/agentDialogInput.ts: keep the two in step.
use super::{is_blank, re, AgentDialog, AgentDialogOption, ANY_RULE, SUBMIT_KEY};
use regex::Regex;
use std::sync::LazyLock;

static PLACEHOLDER: LazyLock<Regex> = LazyLock::new(|| {
    re(r"(?i)^(?:type something\.?|tell \S+ what to change|yes, and tell \S+ what to do next)$")
});
static CHAT: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^chat about this$"));
static APPROVE_HINT: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^\s*shift\+tab to approve with this feedback\s*$"));
// Beside a preview, "Chat about this" is drawn past a rule without a number.
static CHAT_ROW: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^(\s*[❯›▶]\s*|\s*)chat about this\s*$"));
static CANCEL_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\besc to cancel\b"));

const OWN_ANSWER: &str = "Type something.";
const PLAN_CHANGE: &str = "Tell Claude what to change";
const CHAT_LABEL: &str = "Chat about this";
const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";
const CLEAR_LINE: &str = "\x15";
const SHIFT_TAB: &str = "\x1b[Z";
/// Anything longer belongs in the terminal.
const MAX_TEXT_CHARS: usize = 1000;

/// `options`, read top down (`ruled`: which had a rule drawn above them), with
/// their text boxes and "Chat about this" marked. A box holding text is named
/// by what it is, and holds the text. `below` is the rows under the last.
pub(super) fn with_inputs<S: AsRef<str>>(
    options: Vec<AgentDialogOption>,
    ruled: &[bool],
    below: &[S],
) -> Vec<AgentDialogOption> {
    let plan = below
        .iter()
        .take(4)
        .any(|row| APPROVE_HINT.is_match(row.as_ref()));
    let chats: Vec<bool> = options.iter().map(|o| CHAT.is_match(&o.label)).collect();
    let last = options.len().saturating_sub(1);
    options
        .into_iter()
        .enumerate()
        .map(|(i, mut option)| {
            if chats[i] {
                option.typed = true;
                option.chat = true;
                return option;
            }
            let placeholder = PLACEHOLDER.is_match(&option.label);
            let own = chats.get(i + 1) == Some(&true) && ruled.get(i + 1) == Some(&true);
            let approves = plan && i == last;
            option.typed = placeholder || own || approves;
            if !option.typed {
                return option;
            }
            option.input = true;
            option.approves = approves;
            if placeholder {
                option.text = Some(String::new());
            } else {
                let name = if approves { PLAN_CHANGE } else { OWN_ANSWER };
                option.text = Some(std::mem::replace(&mut option.label, name.into()));
            }
            option
        })
        .collect()
}

/// The rows with a preview's numberless "Chat about this" blanked out.
pub(super) struct ChatRow {
    pub rows: Vec<String>,
    pub selected: bool,
}

/// A preview's numberless "Chat about this" at the bottom of `lines`, and
/// whether it is highlighted; None when the screen ends in no such row.
pub(super) fn cut_chat_row<S: AsRef<str>>(lines: &[S]) -> Option<ChatRow> {
    let filled = |line: &S| !is_blank(line.as_ref());
    let hint = lines.iter().rposition(filled)?;
    if !CANCEL_HINT.is_match(lines[hint].as_ref()) {
        return None;
    }
    let at = lines[..hint].iter().rposition(filled)?;
    let row = CHAT_ROW.captures(lines[at].as_ref())?;
    let rule = lines[..at].iter().rposition(filled)?;
    if !ANY_RULE.is_match(lines[rule].as_ref()) {
        return None;
    }
    let rows = lines
        .iter()
        .enumerate()
        .map(|(i, line)| {
            if i == at {
                String::new()
            } else {
                line.as_ref().to_string()
            }
        })
        .collect();
    Some(ChatRow {
        rows,
        selected: !row[1].trim().is_empty(),
    })
}

/// `dialog` with the numberless "Chat about this" under it, keyed after its
/// last option. While it's highlighted the options keep their marker, on the
/// one the preview shows, but Enter picks it.
pub(super) fn with_chat_row(mut dialog: AgentDialog, selected: bool) -> AgentDialog {
    if dialog.options.iter().any(|o| o.chat) || dialog.options.len() >= 9 {
        return dialog;
    }
    if selected {
        dialog.options.iter_mut().for_each(|o| o.selected = false);
    }
    dialog.options.push(AgentDialogOption {
        key: (dialog.options.len() + 1).to_string(),
        label: CHAT_LABEL.into(),
        selected,
        typed: true,
        chat: true,
        unnumbered: true,
        ..Default::default()
    });
    dialog
}

/// The rows the arrow keys move through, top down: a pick-many question's
/// Submit row sits under its boxes.
fn rows(dialog: &AgentDialog) -> Vec<&AgentDialogOption> {
    let mut list: Vec<&AgentDialogOption> = dialog.options.iter().collect();
    if let Some(submit) = &dialog.submit {
        let end = dialog
            .options
            .iter()
            .position(|o| o.checked.is_none())
            .unwrap_or(list.len());
        list.insert(end, submit);
    }
    list
}

/// The arrow keys from the highlighted row to `option`'s, or None when the
/// screen shows none highlighted.
fn arrows_to(dialog: &AgentDialog, option: &AgentDialogOption) -> Option<String> {
    let list = rows(dialog);
    let from = list.iter().position(|o| o.selected)?;
    let to = list.iter().position(|o| o.key == option.key)?;
    Some(if to < from { UP } else { DOWN }.repeat(to.abs_diff(from)))
}

/// Whether a number key wouldn't pick from where the highlight is: a text box
/// takes it as text, and a preview's "Chat about this" ignores it.
fn off_numbers(dialog: &AgentDialog) -> bool {
    dialog
        .options
        .iter()
        .any(|o| o.selected && (o.input || o.unnumbered))
}

/// What to type to pick `option` where a number can't: the arrow keys to it and
/// Enter, or for a text box only the arrows, which put the cursor in it. None
/// when a number can.
pub(super) fn arrow_answer(dialog: &AgentDialog, option: &AgentDialogOption) -> Option<String> {
    if option.input {
        return arrows_to(dialog, option);
    }
    if option.key == SUBMIT_KEY && dialog.submit.as_ref().is_some_and(|s| s.selected) {
        return Some("\r".into());
    }
    if !option.unnumbered && !off_numbers(dialog) {
        return None;
    }
    arrows_to(dialog, option).map(|arrows| format!("{arrows}\r"))
}

/// The writes that leave `text` as the answer in `option`'s box: move there,
/// clear what it held, type, then send it with Enter, or with Shift+Tab to
/// approve a plan with it. A pick-many box is ticked by its text and waits for
/// Submit. Each is its own write, as a key the terminal reads apart.
pub fn input_writes(
    dialog: &AgentDialog,
    option: &AgentDialogOption,
    text: &str,
    approve: bool,
) -> Vec<String> {
    let words: Vec<&str> = text.split_whitespace().collect();
    let line: String = words.join(" ").chars().take(MAX_TEXT_CHARS).collect();
    let to = arrows_to(dialog, option).unwrap_or_else(|| option.key.clone());
    let mut writes: Vec<String> = [to, CLEAR_LINE.into(), line.clone()]
        .into_iter()
        .filter(|w| !w.is_empty())
        .collect();
    if approve && option.approves {
        writes.push(SHIFT_TAB.into());
    } else if option.checked.is_none() && !line.is_empty() {
        writes.push("\r".into());
    }
    writes
}

/// The Up that takes the highlight off a preview's "Chat about this", where n
/// can't open the note.
pub fn off_chat_row(dialog: &AgentDialog) -> Option<&'static str> {
    dialog
        .options
        .iter()
        .any(|o| o.selected && o.unnumbered)
        .then_some(UP)
}
