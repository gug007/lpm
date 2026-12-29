//! Whether a question's text box shows the words typed into it, so they can be sent.
//! The twin of what src/agentDialogWrite.ts looks for.
use super::{fingerprint, packed, AgentDialog, CANCEL_HINT};

/// The end of an answer, to look for on a screen it fills, whose question isn't all
/// there to read.
const TAIL: usize = 30;

/// What became of words typed into a question's box.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Holds {
    Shown,
    NotYet,
    /// Something else is asked, or nothing.
    Gone,
}

/// Whether `now` asks what `asked` did, whatever `key`'s own row says: a yes or no is
/// named by the words in its box. Ticks made since don't matter.
pub fn still_asks(now: &AgentDialog, asked: &AgentDialog, key: &str) -> bool {
    let besides = |dialog: &AgentDialog| {
        let mut dialog = dialog.clone();
        for option in &mut dialog.options {
            if option.key == key {
                option.label.clear();
                option.checked = None;
            } else {
                option.checked = option.checked.map(|_| false);
            }
        }
        for tab in dialog.tabs.iter_mut().flatten() {
            tab.done = false;
        }
        fingerprint(&dialog)
    };
    besides(now) == besides(asked)
}

/// What `dialog` asks about: every command's prompt asks the same question.
fn about(dialog: &AgentDialog) -> String {
    packed(&[dialog.details.concat(), dialog.more.concat()].concat())
}

/// Whether `part` can be what shows of `whole` with its first rows gone.
fn is_end_of(part: &AgentDialog, whole: &AgentDialog) -> bool {
    whole.question.ends_with(&part.question) && about(whole).ends_with(&about(part))
}

/// Whether `now` asks the question `asked` did, about the same thing. The words in its box
/// push its first rows off the screen, or have Claude fold them away.
fn same_question(now: &AgentDialog, asked: &AgentDialog) -> bool {
    ((now.folded > 0 || now.question == asked.question) && is_end_of(now, asked))
        || (asked.folded > 0 && is_end_of(asked, now))
}

/// `asked` with what was folded away of it as `now`, the same question, shows it.
pub fn unfolded(asked: &AgentDialog, now: &AgentDialog) -> AgentDialog {
    let mut whole = asked.clone();
    if asked.folded > 0 && same_question(now, asked) {
        whole.question.clone_from(&now.question);
        whole.details.clone_from(&now.details);
        whole.more.clone_from(&now.more);
        whole.tabs.clone_from(&now.tabs);
    }
    whole
}

/// What became of `text`, typed into the box of `asked`'s option `key`, as the screen
/// reads `now` and its `rows` say. A box that is shut, or empty in a question that reads
/// otherwise, is the next one's: its question can be the same, and its rows say the words.
pub fn holds(
    now: Option<&AgentDialog>,
    rows: &[String],
    asked: &AgentDialog,
    key: &str,
    text: &str,
) -> Holds {
    let words = packed(text);
    let boxed = now.and_then(|now| now.options.iter().find(|o| o.key == key));
    if boxed.is_some_and(|o| o.amends) {
        return Holds::Gone;
    }
    if let Some(o) = boxed.filter(|_| now.is_some_and(|now| still_asks(now, asked, key))) {
        let shown = if o.input {
            packed(o.text.as_deref().unwrap_or_default()) == words
        } else {
            packed(&format!("{}{}", o.label, o.description)).ends_with(&words)
        };
        return if shown { Holds::Shown } else { Holds::NotYet };
    }
    let another = now.is_some_and(|now| !same_question(now, asked))
        || boxed.is_some_and(|o| o.text.as_deref() == Some(""));
    let skip = words.chars().count().saturating_sub(TAIL);
    let tail: String = words.chars().skip(skip).collect();
    let fills = !another
        && !tail.is_empty()
        && rows.iter().any(|row| CANCEL_HINT.is_match(row))
        && packed(&rows.concat()).contains(&tail);
    if fills {
        Holds::Shown
    } else {
        Holds::Gone
    }
}

#[cfg(test)]
#[path = "agent_dialog_holds_tests.rs"]
mod tests;
