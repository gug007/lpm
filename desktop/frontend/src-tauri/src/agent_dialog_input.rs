// The rows of Claude Code's dialogs that aren't a plain answer: a text box,
// whose answer is what's written in it (a question's "Type something.", a
// plan's "Tell Claude what to change"), and "Chat about this", which ends the
// question to talk it over in a message. Text typed into a box shows in place
// of its label, so a box is also known by where it sits: over "Chat about
// this", past the rule, last under the "Ask" tabs, or over the hint that
// Shift+Tab approves a plan with it.
// The twin of src/agentDialogInput.ts: keep the two in step.
use super::{
    is_blank, re, refuses, AgentDialog, AgentDialogOption, ANY_RULE, CANCEL_HINT, SUBMIT_KEY,
};
use regex::Regex;
use std::sync::LazyLock;

static PLACEHOLDER: LazyLock<Regex> = LazyLock::new(|| {
    re(
        r"(?i)^(?:type something(?: else)?\.?|tell \S+ what to change|yes, and tell \S+ what to do next)$",
    )
});
static SOMETHING_ELSE: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^type something else\.?$"));
static CHAT: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)^chat about this$"));
static APPROVE_HINT: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^\s*shift\+tab to approve with this feedback\s*$"));
// Beside a preview, "Chat about this" is drawn past a rule without a number.
static CHAT_ROW: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^(\s*[❯›▶]\s*|\s*)chat about this\s*$"));
// A permission prompt's yes and no open a text box on Tab.
pub(super) static AMEND_HINT: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\btab to amend\b"));
// What the hint says while one of those boxes is open.
static OPEN_HINT: LazyLock<Regex> = LazyLock::new(|| {
    re(r"(?i)^\s*(?:ctrl\+x ctrl\+k twice to stop background agents · )?esc to cancel\s*$")
});
// The no's box, open: Codex draws a plain answer with these words.
static AMENDED_NO: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^no, and tell \S+ what to do differently$"));

// Either box Tab opens on an answer.
pub(super) static AMENDED: LazyLock<Regex> =
    LazyLock::new(|| re(r"(?i)^(?:yes|no), and tell \S+ what to do "));
const OWN_ANSWER: &str = "Type something.";
const PLAN_CHANGE: &str = "Tell Claude what to change";
const CHAT_LABEL: &str = "Chat about this";
pub(super) const UP: &str = "\x1b[A";
pub(super) const DOWN: &str = "\x1b[B";
const CLEAR_LINE: &str = "\x15";
/// Claude takes a longer run of keys for pasted text.
const CLEARS_AT_ONCE: usize = 16;
const MAX_CLEARS: usize = 96;
pub(super) const SHIFT_TAB: &str = "\x1b[Z";
const TAB: &str = "\t";
// Pasted, a picture's path goes as the picture, and its words are gone from the box.
static PICTURE: LazyLock<Regex> = LazyLock::new(|| {
    re(r#"(?i)^['"]?(?:[~/]|[a-z]:[\\/]|\\\\)[^\r]*\.(?:png|jpe?g|gif|webp)['"]?$"#)
});
// What can't be seen in a text, and the screen may leave out of it.
static UNSEEN: LazyLock<Regex> = LazyLock::new(|| re(r"[\s\p{Cf}\x{FE0F}]+"));

/// `options`, read top down (`ruled`: which had a rule drawn above them), with
/// their text boxes and "Chat about this" marked. A box holding text is named
/// by what it is, and holds the text. `below` is the rows under the last. Where
/// its hint offers Tab to amend, the first yes and the no are marked `amends`;
/// where it doesn't, such a box may be open, and its words its row's label.
/// Under the "Ask" tabs (`ask`) the last is a box, unless more follow it that the
/// screen has no room for (`goes_on`).
pub(super) fn with_inputs<S: AsRef<str>>(
    options: Vec<AgentDialogOption>,
    ruled: &[bool],
    below: &[S],
    ask: bool,
    goes_on: bool,
) -> Vec<AgentDialogOption> {
    let plan = below
        .iter()
        .take(4)
        .any(|row| APPROVE_HINT.is_match(row.as_ref()));
    let amend = below
        .iter()
        .take(4)
        .any(|row| AMEND_HINT.is_match(row.as_ref()));
    let open = !amend
        && below
            .iter()
            .take(4)
            .any(|row| OPEN_HINT.is_match(row.as_ref()));
    let yes = options.iter().position(|o| !refuses(o));
    let chats: Vec<bool> = options.iter().map(|o| CHAT.is_match(&o.label)).collect();
    let last = options.len().saturating_sub(1);
    options
        .into_iter()
        .enumerate()
        .map(|(i, mut option)| {
            if chats[i] && !(ask && (i < last || goes_on)) {
                option.typed = true;
                option.chat = true;
                return option;
            }
            let own = match chats.get(i + 1) {
                Some(chat) => *chat && ruled.get(i + 1) == Some(&true),
                None => ask && !goes_on,
            };
            // Under the "Ask" tabs a box is drawn last: "Type something" above it is an answer.
            let placeholder = (PLACEHOLDER.is_match(&option.label) && (own || !ask))
                || ((amend || open) && AMENDED_NO.is_match(&option.label));
            let approves = plan && i == last;
            option.typed = placeholder || own || approves;
            if !option.typed {
                option.amends = amend && (Some(i) == yes || refuses(&option));
                option.unnumbered = open && option.selected;
                return option;
            }
            option.input = true;
            option.approves = approves;
            if placeholder && !SOMETHING_ELSE.is_match(&option.label) {
                option.text = Some(String::new());
            } else {
                let name = if approves { PLAN_CHANGE } else { OWN_ANSWER };
                let mut text = std::mem::replace(&mut option.label, name.into());
                let rest = if own {
                    std::mem::take(&mut option.description)
                } else {
                    String::new()
                };
                if placeholder {
                    text.clear();
                } else if !rest.is_empty() {
                    text = format!("{text} {rest}");
                }
                option.text = Some(text);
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
pub(super) fn arrows_to(dialog: &AgentDialog, option: &AgentDialogOption) -> Option<String> {
    let list = rows(dialog);
    let from = list.iter().position(|o| o.selected)?;
    let to = list.iter().position(|o| o.key == option.key)?;
    Some(if to < from { UP } else { DOWN }.repeat(to.abs_diff(from)))
}

/// Whether a number key wouldn't pick from where the highlight is: a text box,
/// or a yes or no with one open, takes it as text, and a preview's "Chat about
/// this" and a pick-many question's Submit ignore it.
fn off_numbers(dialog: &AgentDialog) -> bool {
    dialog.submit.as_ref().is_some_and(|submit| submit.selected)
        || dialog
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
/// Submit. A row Tab amends opens its box with Tab instead, and takes nothing
/// without text or where the screen shows no row highlighted. Each is its own
/// write, as a key the terminal reads apart.
pub fn input_writes(
    dialog: &AgentDialog,
    option: &AgentDialogOption,
    text: &str,
    approve: bool,
) -> Vec<String> {
    let answer = typed_in(text);
    if option.amends {
        return match arrows_to(dialog, option) {
            Some(to) if !answer.is_empty() => [to, TAB.into(), answer, "\r".into()]
                .into_iter()
                .filter(|w| !w.is_empty())
                .collect(),
            _ => Vec::new(),
        };
    }
    let to = arrows_to(dialog, option).unwrap_or_else(|| option.key.clone());
    let mut writes: Vec<String> = std::iter::once(to)
        .chain(clears(option.text.as_deref().unwrap_or_default()))
        .chain([answer.clone()])
        .filter(|w| !w.is_empty())
        .collect();
    if approve && option.approves {
        writes.push(SHIFT_TAB.into());
    } else if option.checked.is_none() && !answer.is_empty() {
        writes.push("\r".into());
    }
    writes
}

/// The writes that empty a box holding `held`. Each key clears one row, then the
/// break before it, and an empty box ignores it: enough go for a row a word, and
/// more where a long one is cut across rows.
fn clears(held: &str) -> Vec<String> {
    let rows = held.split_whitespace().count().max(1) + held.chars().count() / 30;
    let keys = (2 * rows - 1).min(MAX_CLEARS);
    (0..keys)
        .step_by(CLEARS_AT_ONCE)
        .map(|sent| CLEAR_LINE.repeat(CLEARS_AT_ONCE.min(keys - sent)))
        .collect()
}

/// `text` as a box takes it: in one paste, where a line break typed would send the
/// first line, and words an agent was too busy to read would run into the keys
/// before and after them. Empty lines go, as the box's rows end at one for the
/// parser. A "\" right before Enter is a line break to Claude, so a space goes
/// after it.
fn typed_in(text: &str) -> String {
    let mut kept: String = text
        .replace('\x1b', "")
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .split('\n')
        .map(|line| line.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\r");
    if kept.ends_with('\\') {
        kept.push(' ');
    }
    if kept.is_empty() || PICTURE.is_match(&kept) {
        return kept;
    }
    format!("\x1b[200~{kept}\x1b[201~")
}

/// What `text` says whatever rows it's drawn over, without what can't be seen in it.
pub fn packed(text: &str) -> String {
    UNSEEN.replace_all(text, "").into_owned()
}

/// The box of `dialog` whose words Claude would send along with `option`, a listed
/// answer picked in its place; None where a pick leaves them out or is meant to go
/// with them.
pub fn box_to_empty<'a>(
    dialog: &'a AgentDialog,
    option: &AgentDialogOption,
) -> Option<&'a AgentDialogOption> {
    if option.typed || option.checked.is_some() || dialog.submit.is_some() {
        return None;
    }
    let holds = |o: &&AgentDialogOption| o.input && o.text.as_ref().is_some_and(|t| !t.is_empty());
    dialog.options.iter().find(holds)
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

/// The Ups that take the highlight out of the box of an answer in your own words,
/// which takes the arrows and Tab as its own, or off Submit under it, so a form can
/// go to another of its questions.
pub fn off_own_answer(dialog: &AgentDialog) -> Option<String> {
    if dialog.options.iter().any(|o| o.selected && o.input) {
        return Some(UP.into());
    }
    dialog.submit.as_ref().filter(|submit| submit.selected)?;
    let last = dialog.options.iter().rfind(|o| o.checked.is_some());
    let rows = if last.is_some_and(|o| o.input) { 2 } else { 1 };
    Some(UP.repeat(rows))
}
