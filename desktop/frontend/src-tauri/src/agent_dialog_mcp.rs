//! The form Claude Code draws when an MCP server asks for input (an
//! elicitation), read for the phone as the desktop reads it
//! (agentDialogMcpForm.ts): its fields, one highlighted, under the server's
//! message and over Accept and Decline — or no fields, only the question, or a
//! link the server asks to open. Filled in with the keys the terminal takes: ↑/↓
//! from field to field, letters into a text field, → opening a list and ←
//! closing it, Space picking in a list or flipping a yes/no, Backspace clearing.
use super::re;
use regex::{Captures, Regex};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

static HEADER: LazyLock<Regex> = LazyLock::new(|| {
    re(r#"^\s*MCP server [“"](.+?)[”"] (requests your input|wants to open a URL)\s*$"#)
});
static BUTTONS: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*(❯\s+)?Accept\s+(❯\s+)?Decline\s*$"));
static HINT_END: LazyLock<Regex> = LazyLock::new(|| re(r"(?i)\bEsc to cancel\b"));
static HINT_MOVE: LazyLock<Regex> = LazyLock::new(|| re(r"↑/↓ to navigate|←/→ to switch"));
static HINT_TOGGLE: LazyLock<Regex> = LazyLock::new(|| re(r"(?i) Space to toggle\b"));
static FIELD: LazyLock<Regex> =
    LazyLock::new(|| re(r"^(\s*)(❯\s+)?(\S.*?)(\*)?:\s{2,}(\S.*?)\s*$"));
static CHOICE: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*(❯\s+)?([◯◉☐☒])\s+(.+?)\s*$"));
static MORE: LazyLock<Regex> = LazyLock::new(|| re(r"^\s*([↑↓]) (\d+) more\s*$"));

const PLACEHOLDER: &str = "Type something…";
const UNSET: &str = "not set";
const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";
const RIGHT: &str = "\x1b[C";
const LEFT: &str = "\x1b[D";
const BACKSPACE: &str = "\x7f";
/// The most a text field takes from the phone, as a written answer does.
const MAX_TEXT_CHARS: usize = 1000;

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
    pub current: bool,
    /// How the highlighted field takes an answer; the others don't say.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kind: Option<McpFieldKind>,
    /// A list opened under it: its choices, any number of them picked when `many`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub choices: Option<Vec<McpFormChoice>>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub many: bool,
    /// What the form says is wrong with it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    /// What the server says it's for, shown faint under it.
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
    /// The link the server asks to open, as its rows show it, in place of fields.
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
    Toggle {
        to: String,
    },
    Unset,
    Accept,
    Decline,
}

fn indent(line: &str) -> usize {
    line.chars().take_while(|c| c.is_whitespace()).count()
}

fn is_hint(line: &str) -> bool {
    HINT_END.is_match(line) && HINT_MOVE.is_match(line)
}

/// The MCP form at the bottom of `lines`, or None when there is none. `faint`
/// says whether row `i` is drawn faint, as a field's description is and what's
/// wrong with it isn't.
pub fn read<S: AsRef<str>>(lines: &[S], faint: &dyn Fn(usize) -> bool) -> Option<McpForm> {
    let line = |i: usize| lines[i].as_ref();
    let top = (0..lines.len()).rev().find(|&i| HEADER.is_match(line(i)))?;
    let hint = (top + 1..lines.len()).find(|&i| is_hint(line(i)))?;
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
    let mut form = McpForm {
        server: header[1].to_string(),
        message: message.join(" "),
        ..Default::default()
    };
    if link {
        form.url = Some(
            (i..buttons)
                .map(|at| line(at).trim().to_string())
                .filter(|row| !row.is_empty())
                .collect(),
        );
    } else {
        read_fields(lines, i..buttons, &mut form, faint);
    }
    let pressed = BUTTONS.captures(line(buttons))?;
    form.button = if pressed.get(1).is_some() {
        Some(McpButton::Accept)
    } else if pressed.get(2).is_some() {
        Some(McpButton::Decline)
    } else {
        None
    };
    let toggles = HINT_TOGGLE.is_match(line(hint));
    if let Some(current) = form.fields.iter_mut().find(|field| field.current) {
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

fn read_fields<S: AsRef<str>>(
    lines: &[S],
    rows: std::ops::Range<usize>,
    form: &mut McpForm,
    faint: &dyn Fn(usize) -> bool,
) {
    let mut column: Option<usize> = None;
    for at in rows {
        let line = lines[at].as_ref();
        if line.trim().is_empty() {
            continue;
        }
        if let Some(more) = MORE.captures(line) {
            let count = more[2].parse().unwrap_or(0);
            if &more[1] == "↑" {
                form.above = count;
            } else {
                form.below = count;
            }
            continue;
        }
        if let Some(field) = FIELD.captures(line) {
            let starts =
                field[1].chars().count() + field.get(2).map_or(0, |m| m.as_str().chars().count());
            if column.is_none_or(|column| starts <= column) {
                column = Some(starts);
                form.fields.push(read_field(&field));
                continue;
            }
        }
        let Some(last) = form.fields.last_mut() else {
            continue;
        };
        if indent(line) <= column.unwrap_or(0) {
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
            let note = if faint(at) {
                &mut last.description
            } else {
                &mut last.error
            };
            let text = line.trim();
            *note = Some(match note.take() {
                Some(before) => format!("{before} {text}"),
                None => text.to_string(),
            });
        }
    }
}

fn read_field(m: &Captures) -> McpFormField {
    let mut field = McpFormField {
        label: m[3].to_string(),
        required: m.get(4).is_some(),
        value: m[5].to_string(),
        current: m.get(2).is_some(),
        ..Default::default()
    };
    if field.value == "▾" {
        field.value.clear();
    } else if let Some(rest) = field.value.strip_prefix("▸ ") {
        field.kind = Some(McpFieldKind::List);
        field.value = rest.to_string();
    }
    if field.value == UNSET || field.value == PLACEHOLDER {
        field.value.clear();
    }
    field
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

fn keys(key: &str, count: usize) -> std::iter::RepeatN<String> {
    std::iter::repeat_n(key.to_string(), count)
}

fn moves(by: i64) -> std::iter::RepeatN<String> {
    keys(if by > 0 { DOWN } else { UP }, by.unsigned_abs() as usize)
}

/// What the phone may type into a text field: one line, without control keys,
/// at most `MAX_TEXT_CHARS`, and without spaces at its ends, which the field's
/// row doesn't show: the next change clears only as many as it reads there.
fn plain_text(text: &str) -> String {
    let line: String = text
        .chars()
        .map(|c| if c == '\r' || c == '\n' { ' ' } else { c })
        .filter(|c| !c.is_control())
        .take(MAX_TEXT_CHARS)
        .collect();
    line.trim().to_string()
}

/// The writes that do `action` on `form` as it shows now, one key each, so the
/// form draws each before the next. None for an action the form can't take now.
pub fn writes(form: &McpForm, action: &McpFormAction) -> Option<Vec<String>> {
    let at = form.fields.iter().position(|field| field.current);
    let field = at.map(|i| &form.fields[i]);
    let kind = field.and_then(|field| field.kind);
    // ↓ moves through an open list's choices, so a move first closes it.
    let closing: Vec<String> = if field.is_some_and(|field| field.choices.is_some()) {
        vec![LEFT.into()]
    } else {
        Vec::new()
    };
    let at = at.map_or(-1, |i| i as i64);
    let count = form.fields.len() as i64;
    Some(match action {
        // A field shown, or the one just past either end the form scrolls to.
        McpFormAction::Field { to } if !(-1..=count).contains(to) => return None,
        McpFormAction::Field { to } => {
            let from = if at >= 0 { at } else { count };
            let off = (form.button == Some(McpButton::Decline)).then(|| LEFT.to_string());
            off.into_iter()
                .chain(closing)
                .chain(moves(to - from))
                .collect()
        }
        McpFormAction::Text { text } => {
            let field = field.filter(|_| kind == Some(McpFieldKind::Text))?;
            let text = plain_text(text);
            let clear = keys(BACKSPACE, field.value.chars().count());
            clear.chain((!text.is_empty()).then_some(text)).collect()
        }
        McpFormAction::Open => {
            if kind != Some(McpFieldKind::List) || field.is_some_and(|f| f.choices.is_some()) {
                return None;
            }
            vec![RIGHT.into()]
        }
        McpFormAction::Close => closing,
        McpFormAction::Choose { to } => {
            let choices = field.and_then(|field| field.choices.as_ref())?;
            choices.get(*to)?;
            let from = choices
                .iter()
                .position(|choice| choice.current)
                .unwrap_or(0);
            moves(*to as i64 - from as i64)
                .chain([" ".to_string()])
                .collect()
        }
        McpFormAction::Toggle { to } => {
            let field = field.filter(|_| kind == Some(McpFieldKind::Toggle))?;
            if to != "Yes" && to != "No" {
                return None;
            }
            if &field.value == to {
                Vec::new()
            } else if !field.value.is_empty() || to == "Yes" {
                vec![" ".into()]
            } else {
                vec![" ".into(), " ".into()]
            }
        }
        McpFormAction::Unset => {
            field.filter(|_| kind != Some(McpFieldKind::Text))?;
            vec![BACKSPACE.into()]
        }
        McpFormAction::Accept | McpFormAction::Decline => {
            let accept = *action == McpFormAction::Accept;
            let this = if accept {
                McpButton::Accept
            } else {
                McpButton::Decline
            };
            match form.button {
                Some(button) if button == this => vec!["\r".into()],
                Some(_) => vec![(if accept { LEFT } else { RIGHT }).into(), "\r".into()],
                None => {
                    let down = (count - at + form.below as i64).max(0) as usize;
                    let across = (!accept).then(|| RIGHT.to_string());
                    closing
                        .into_iter()
                        .chain(keys(DOWN, down))
                        .chain(across)
                        .chain(["\r".to_string()])
                        .collect()
                }
            }
        }
    })
}
