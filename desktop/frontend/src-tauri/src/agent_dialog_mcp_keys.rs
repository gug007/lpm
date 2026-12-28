//! The keys that fill in an MCP server's form, as the terminal takes them: ↑/↓
//! from field to field, letters into a text field, → opening a list and ←
//! closing it, Space picking in a list or flipping a yes/no, Backspace clearing.
use super::mcp::{McpButton, McpFieldKind, McpForm, McpFormAction, McpFormChoice};

const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";
const RIGHT: &str = "\x1b[C";
const LEFT: &str = "\x1b[D";
const BACKSPACE: &str = "\x7f";
/// The most a text field takes from the phone, as a written answer does.
const MAX_TEXT_CHARS: usize = 1000;

/// The arrow keys that move by `by` rows, down or up, in one write.
fn moves(by: i64) -> Option<String> {
    let key = if by > 0 { DOWN } else { UP };
    (by != 0).then(|| key.repeat(by.unsigned_abs() as usize))
}

/// The choice highlighted in an open list.
fn marked(choices: &[McpFormChoice]) -> usize {
    choices
        .iter()
        .position(|choice| choice.current)
        .unwrap_or(0)
}

/// What the phone may type into a text field: one line, without control keys or
/// spaces at its ends.
pub fn plain_text(text: &str) -> String {
    let line: String = text
        .chars()
        .map(|c| if c == '\r' || c == '\n' { ' ' } else { c })
        .filter(|c| !c.is_control())
        .collect();
    line.trim().to_string()
}

/// The writes that do `action` on `form` as it shows now, one for each kind of
/// key, so the form draws what it did before the next. None for an action the form can't take now.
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
            // Words added at the end go in there, whatever the row has no room to show.
            let shown = Some(field.value.as_str()).filter(|value| !value.is_empty() && !field.cut);
            if let Some(added) = shown.and_then(|value| text.strip_prefix(value)) {
                let added = (!added.is_empty()).then(|| added.to_string());
                return Some(added.into_iter().collect());
            }
            let clear = (!field.value.is_empty()).then(|| BACKSPACE.repeat(MAX_TEXT_CHARS));
            clear
                .into_iter()
                .chain((!text.is_empty()).then_some(text))
                .collect()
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
            moves(*to as i64 - marked(choices) as i64)
                .into_iter()
                .chain([" ".to_string()])
                .collect()
        }
        McpFormAction::More { by } => {
            let field = field?;
            let choices = field.choices.as_ref()?;
            // The list scrolls to keep the marker in its middle: a page further on.
            let (shown, on) = (choices.len() as i64, marked(choices) as i64);
            let middle = shown / 2;
            let (above, below) = (field.choices_above as i64, field.choices_below as i64);
            let step = match by {
                1.. if below > 0 => (shown + middle - on).min(shown - 1 - on + below),
                ..=-1 if above > 0 => -(shown - middle + on).min(on + above),
                _ => return None,
            };
            moves(step).into_iter().collect()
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
                    let down = (count - at + form.below as i64).max(0);
                    let across = (!accept).then(|| RIGHT.to_string());
                    closing
                        .into_iter()
                        .chain(moves(down))
                        .chain(across)
                        .chain(["\r".to_string()])
                        .collect()
                }
            }
        }
    })
}
