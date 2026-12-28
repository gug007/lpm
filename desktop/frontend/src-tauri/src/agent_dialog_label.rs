//! What an answer's rows say, put as it was written: Claude draws a line break in its
//! own answers as "�", and an invisible character by its code. A few of its own
//! dialogs draw what each answer does in a column beside it. The twin of
//! src/agentDialogLabel.ts.
use super::{re, AgentDialogOption};
use regex::Regex;
use std::sync::LazyLock;

static COLOR_CODE: LazyLock<Regex> = LazyLock::new(|| re(r"�\[[\d;]*m"));
static UNSEEN: LazyLock<Regex> = LazyLock::new(|| re(r"<U\+[0-9A-F]{4,6}>"));
static LINE_BREAK: LazyLock<Regex> = LazyLock::new(|| re(r"\s*�[\s�]*"));
static COLUMNS: LazyLock<Regex> = LazyLock::new(|| re(r"^(\S.*?)\s{2,}(\S.*)$"));

fn written(text: &str, line_break: &str) -> String {
    let text = COLOR_CODE.replace_all(text, "");
    let text = UNSEEN.replace_all(&text, "");
    LINE_BREAK.replace_all(&text, line_break).trim().to_string()
}

/// Puts an answer of the agent's own as it wrote it.
pub(super) fn as_written(option: &mut AgentDialogOption) {
    option.label = written(&option.label, " ");
    option.description = written(&option.description, "\n");
}

/// Takes what's in a column beside each label for its description, where every one
/// has it there.
pub(super) fn in_columns(options: &mut [AgentDialogOption]) {
    let mut column = None;
    let mut parts = Vec::new();
    for option in options.iter() {
        let Some(m) = COLUMNS.captures(&option.label) else {
            return;
        };
        let at = option.label.chars().count() - m[2].chars().count();
        if *column.get_or_insert(at) != at {
            return;
        }
        parts.push((m[1].to_string(), m[2].to_string()));
    }
    if parts.len() < 2 {
        return;
    }
    for (option, (label, beside)) in options.iter_mut().zip(parts) {
        option.label = label;
        option.description = format!("{beside} {}", option.description)
            .trim_end()
            .to_string();
    }
}
