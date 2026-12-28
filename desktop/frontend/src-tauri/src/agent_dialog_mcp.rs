//! The form Claude Code draws when an MCP server asks for input (an
//! elicitation), read for the phone as the desktop reads it
//! (agentDialogMcpForm.ts): its fields, one highlighted, under the server's
//! message and over Accept and Decline — or no fields, only the question, or a
//! link the server asks to open. agent_dialog_mcp_keys.rs fills it in.
use super::mcp_value::{Drawn, ValueRow};
use super::wrap::Ink;
use super::{indent, re, GUTTER};
use regex::{Captures, Regex};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

static HEADER: LazyLock<Regex> = LazyLock::new(|| {
    re(r#"^\s*MCP server [“"](.+?)[”"] (requests your input|wants to open a URL)\s*$"#)
});
static BUTTONS: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*(❯\s+)?Accept\s+(❯\s+)?Decline\s*$"));
static HINT_END: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\bEsc to cancel\b"));
static HINT_MOVE: LazyLock<Regex> = LazyLock::new(|| re(r"↑/↓ to navigate|←/→ to switch"));
static HINT_TOGGLE: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\bSpace to toggle\b"));
// Its value is beside it, or on a screen too narrow for that, on the row below.
static FIELD: LazyLock<Regex> =
    LazyLock::new(|| re(r"^(\s*)(❯\s+)?(\S.*?)(\*)?:(?:\s{2,}(\S.*?))?\s*$"));
const VALUE_INDENT: usize = 2;
static CHOICE: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*(❯\s+)?([◯◉☐☒])\s+(.+?)\s*$"));
static MORE: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*([↑↓]) (\d+) more\s*$"));

const PLACEHOLDER: &str = "Type something…";
const UNSET: &str = "not set";

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct McpFormChoice {
    pub label: String,
    pub picked: bool,
    pub current: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum McpFieldKind {
    Text,
    List,
    Toggle,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct McpFormField {
    pub label: String,
    pub required: bool,
    /// What it holds, "" while it holds nothing.
    pub value: String,
    /// The screen has room for the start of `value` only, and "…" after it.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub cut: bool,
    pub current: bool,
    /// How the highlighted field takes an answer; the others don't say.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kind: Option<McpFieldKind>,
    /// A list opened under it: its choices, any number of them picked when `many`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub choices: Option<Vec<McpFormChoice>>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub many: bool,
    /// Choices scrolled out of sight above and below the ones shown.
    #[serde(rename = "choicesAbove", skip_serializing_if = "is_zero")]
    pub choices_above: usize,
    #[serde(rename = "choicesBelow", skip_serializing_if = "is_zero")]
    pub choices_below: usize,
    /// What the form says is wrong with it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    /// What the server says it's for, shown under it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum McpButton {
    Accept,
    Decline,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct McpForm {
    pub server: String,
    pub message: String,
    pub fields: Vec<McpFormField>,
    /// Fields scrolled out of sight above and below the ones shown.
    pub above: usize,
    pub below: usize,
    /// The button highlighted, when no field is.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub button: Option<McpButton>,
    /// The link the server asks to open, in place of fields.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum McpFormAction {
    /// Move to field `to`: -1 is the first hidden above, the field count the
    /// first hidden below.
    Field {
        to: i64,
    },
    Text {
        text: String,
    },
    Open,
    Close,
    Choose {
        to: usize,
    },
    /// Turn a list longer than the screen by a page: down, or up when negative.
    More {
        by: i64,
    },
    Toggle {
        to: String,
    },
    Unset,
    Accept,
    Decline,
}

fn is_zero(count: &usize) -> bool {
    *count == 0
}

fn is_hint(line: &str) -> bool {
    HINT_END.is_match(line) && HINT_MOVE.is_match(line)
}

/// The MCP form at the bottom of `lines`, or None when there is none. `wrong`
/// says whether row `i` is drawn red, as what's wrong with a field is and what
/// it's for isn't, and `ink` what its characters are drawn in: a text's rows are as
/// its first is. One over unsent text (`held`) has another hint, already cut off `lines`.
pub(super) fn read<S: AsRef<str>>(
    lines: &[S],
    wrong: &dyn Fn(usize) -> bool,
    cols: usize,
    ink: Ink,
    held: bool,
) -> Option<McpForm> {
    let line = |i: usize| lines[i].as_ref();
    let top = (0..lines.len()).rev().find(|&i| HEADER.is_match(line(i)))?;
    // The hint wraps on a narrow screen.
    let hint_at = |i: usize| {
        let rest = lines.get(i + 1).map_or("", |line| line.as_ref().trim());
        format!("{} {rest}", line(i).trim_end())
    };
    let hint = if held {
        lines.len()
    } else {
        (top + 1..lines.len()).find(|&i| is_hint(&hint_at(i)))?
    };
    let buttons = (top + 1..lines.len()).find(|&i| BUTTONS.is_match(line(i)))?;
    if buttons > hint {
        return None;
    }
    let header = HEADER.captures(line(top))?;
    let link = &header[2] != "requests your input";
    let mut i = top + 1;
    if link {
        while i < buttons && line(i).trim().is_empty() {
            i += 1;
        }
    }
    let mut message = Vec::new();
    while i < buttons && !line(i).trim().is_empty() {
        message.push(line(i).trim());
        i += 1;
    }
    // A form's message goes on at the header's column, where its fields sit further in.
    for at in i..buttons {
        let row = line(at);
        if link || indent(row) > indent(line(top)) || row.trim_start().starts_with('❯') {
            break;
        }
        if !row.trim().is_empty() {
            message.push(row.trim());
            i = at + 1;
        }
    }
    let mut form = McpForm {
        server: header[1].to_string(),
        message: message.join(" "),
        ..Default::default()
    };
    if link {
        form.url = Some(read_link(&lines[i..buttons]));
    } else {
        let drawn = Drawn {
            wrong,
            cols,
            ink,
            grey: lines.get(hint).and_then(|row| ink(row.as_ref(), None)),
        };
        read_fields(lines, i..buttons, &mut form, &drawn);
    }
    let pressed = BUTTONS.captures(line(buttons))?;
    form.button = if pressed.get(1).is_some() {
        Some(McpButton::Accept)
    } else if pressed.get(2).is_some() {
        Some(McpButton::Decline)
    } else {
        None
    };
    if let Some(current) = form.fields.iter_mut().find(|field| field.current) {
        let toggles = if held {
            matches!(current.value.as_str(), "Yes" | "No")
        } else {
            HINT_TOGGLE.is_match(&hint_at(hint))
        };
        current.kind = Some(
            if current.choices.is_some() || current.kind == Some(McpFieldKind::List) {
                McpFieldKind::List
            } else if toggles {
                McpFieldKind::Toggle
            } else {
                McpFieldKind::Text
            },
        );
        if let Some(choices) = &current.choices {
            current.value = choices
                .iter()
                .filter(|choice| choice.picked)
                .map(|choice| choice.label.as_str())
                .collect::<Vec<_>>()
                .join(", ");
        }
    }
    Some(form)
}

/// A link's rows as one link: it holds no spaces, so a row without any carries on
/// the one above.
fn read_link<S: AsRef<str>>(rows: &[S]) -> Vec<String> {
    let mut link: Vec<String> = Vec::new();
    for row in rows {
        let row = GUTTER.replace(row.as_ref(), "");
        let row = row.trim();
        if row.is_empty() {
            continue;
        }
        match link.last_mut() {
            Some(above) if !above.contains(' ') && !row.contains(' ') => above.push_str(row),
            _ => link.push(row.to_string()),
        }
    }
    link
}

fn read_fields<S: AsRef<str>>(
    lines: &[S],
    rows: std::ops::Range<usize>,
    form: &mut McpForm,
    drawn: &Drawn,
) {
    let mut column: Option<usize> = None;
    let mut value_below = false;
    let mut text: Option<ValueRow> = None;
    for at in rows {
        let line = lines[at].as_ref();
        if line.trim().is_empty() {
            continue;
        }
        if let Some(more) = MORE.captures(line) {
            let hidden = more[2].parse().unwrap_or(0);
            let up = &more[1] == "↑";
            let in_list = |field: &&mut McpFormField| {
                field.current && column.is_some_and(|column| indent(line) > column)
            };
            *match (form.fields.last_mut().filter(in_list), up) {
                (Some(list), true) => &mut list.choices_above,
                (Some(list), false) => &mut list.choices_below,
                (None, true) => &mut form.above,
                (None, false) => &mut form.below,
            } = hidden;
            continue;
        }
        if let Some(field) = FIELD.captures(line) {
            let starts =
                field[1].chars().count() + field.get(2).map_or(0, |m| m.as_str().chars().count());
            if column.is_none_or(|column| starts <= column) {
                column = Some(starts);
                let mut added = read_field(&field);
                drawn.cut_short(&mut added, line);
                let written = field
                    .get(5)
                    .map_or(0, |value| value.as_str().chars().count());
                let at = line.trim_end().chars().count() - written;
                text = drawn.value(line, at, &added.value);
                form.fields.push(added);
                value_below = field.get(5).is_none();
                continue;
            }
        }
        let Some(last) = form.fields.last_mut() else {
            continue;
        };
        if indent(line) <= column.unwrap_or(0) {
            continue;
        }
        if std::mem::take(&mut value_below) && indent(line) <= column.unwrap_or(0) + VALUE_INDENT {
            set_value(last, line.trim());
            drawn.cut_short(last, line);
            text = drawn.value(line, indent(line), &last.value);
            continue;
        }
        text = text.and_then(|above| drawn.carry_on(above, last, line));
        if text.is_some() {
            continue;
        }
        // Under a field: the choices of its open list, what it's for, or what is wrong with it.
        if let Some(choice) = CHOICE.captures(line) {
            let mark = &choice[2];
            last.many = mark == "☐" || mark == "☒";
            last.choices
                .get_or_insert_with(Vec::new)
                .push(McpFormChoice {
                    label: choice[3].to_string(),
                    picked: mark == "◉" || mark == "☒",
                    current: choice.get(1).is_some(),
                });
        } else {
            let note = if (drawn.wrong)(at) {
                &mut last.error
            } else {
                &mut last.description
            };
            let said = line.trim();
            *note = Some(match note.take() {
                Some(before) => format!("{before} {said}"),
                None => said.to_string(),
            });
        }
    }
}

fn read_field(m: &Captures) -> McpFormField {
    let mut field = McpFormField {
        label: m[3].to_string(),
        required: m.get(4).is_some(),
        current: m.get(2).is_some(),
        ..Default::default()
    };
    set_value(&mut field, m.get(5).map_or("", |value| value.as_str()));
    field
}

fn set_value(field: &mut McpFormField, shown: &str) {
    let rest = shown.strip_prefix("▸ ");
    if rest.is_some() {
        field.kind = Some(McpFieldKind::List);
    }
    let value = rest.unwrap_or(shown);
    let holds = value != "▾" && value != UNSET && value != PLACEHOLDER;
    field.value = if holds {
        value.to_string()
    } else {
        String::new()
    };
}

/// What names a form whatever is filled in on it, as `sameMcpForm` compares
/// two, with what it says is wrong with each field.
pub fn fingerprint(form: &McpForm) -> String {
    let mut text = format!("\u{5}{}\0{}", form.server, form.message);
    for row in form.url.iter().flatten() {
        text.push('\u{6}');
        text.push_str(row);
    }
    for field in &form.fields {
        text.push('\0');
        text.push_str(&field.label);
        text.push('\u{1}');
        text.push_str(field.error.as_deref().unwrap_or_default());
    }
    text
}
