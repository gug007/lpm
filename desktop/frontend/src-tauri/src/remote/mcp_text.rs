//! The words a phone wrote into an MCP form's text fields. Claude Code shows a
//! long one in part, or over rows that don't tell a break from a space: the end of
//! it while its field is highlighted, the start and "…" after. So the form a phone
//! is sent keeps all of it, to read and to change. One written in the terminal is
//! known by its start alone, which stays here (`cut`) while its field shows the end.
//! The twin of src/agentDialogMcpText.ts.
use crate::agent_dialog::{packed, plain_text, McpForm, McpFormField};
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};

#[derive(Default)]
struct Written {
    form: String,
    texts: HashMap<String, String>,
    starts: HashMap<String, String>,
}

/// What is kept for `form` in one terminal, anew for another form.
fn kept_for<'a>(kept: &'a mut Written, form: &McpForm) -> &'a mut Written {
    let key = form_key(form);
    if kept.form != key {
        *kept = Written {
            form: key,
            ..Written::default()
        };
    }
    kept
}

static WRITTEN: LazyLock<Mutex<HashMap<String, Written>>> = LazyLock::new(Default::default);

fn form_key(form: &McpForm) -> String {
    format!("{}\0{}", form.server, form.message)
}

/// Keeps `text`, written into the highlighted field of the form `terminal` shows.
pub(super) fn keep(terminal: &str, form: &McpForm, text: &str) {
    let Some(field) = form.fields.iter().find(|f| f.current) else {
        return;
    };
    let mut written = WRITTEN.lock().unwrap();
    let kept = kept_for(written.entry(terminal.to_string()).or_default(), form);
    kept.starts.remove(&field.label);
    kept.texts.insert(field.label.clone(), plain_text(text));
}

fn shows(field: &McpFormField, text: &str) -> bool {
    let (shown, whole) = (packed(&field.value), packed(text));
    match shown.strip_suffix('…') {
        Some(start) => whole.starts_with(start),
        None if shown.is_empty() => false,
        None if field.current => whole.ends_with(&shown),
        None => whole == shown,
    }
}

/// Puts the whole of each text written into `form` where its rows show a part.
pub(super) fn complete(terminal: &str, form: &mut McpForm) {
    let mut written = WRITTEN.lock().unwrap();
    let known = written
        .get(terminal)
        .is_some_and(|kept| kept.form == form_key(form));
    if !known && !form.fields.iter().any(|field| field.cut) {
        return;
    }
    let kept = kept_for(written.entry(terminal.to_string()).or_default(), form);
    for field in &mut form.fields {
        let text = kept.texts.get(&field.label);
        if let Some(text) = text.filter(|text| shows(field, text)) {
            field.value = text.clone();
            field.cut = false;
            continue;
        }
        if field.cut {
            kept.texts.remove(&field.label);
            kept.starts.insert(field.label.clone(), field.value.clone());
        } else if !field.current || field.value.is_empty() {
            kept.starts.remove(&field.label);
        } else if let Some(start) = kept.starts.get(&field.label) {
            field.value = start.clone();
            field.cut = true;
        }
    }
}

pub(super) fn forget(terminal: &str) {
    WRITTEN.lock().unwrap().remove(terminal);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn form(value: &str, current: bool) -> McpForm {
        McpForm {
            server: "shop".into(),
            message: "Tell us about the shop".into(),
            fields: vec![McpFormField {
                label: "Bio".into(),
                value: value.into(),
                current,
                ..Default::default()
            }],
            ..Default::default()
        }
    }

    fn read(terminal: &str, mut form: McpForm) -> String {
        complete(terminal, &mut form);
        form.fields[0].value.clone()
    }

    #[test]
    fn a_long_text_written_here_reads_whole_where_the_row_shows_a_part_of_it() {
        let text = "We sell lamps and shades, made by hand";
        keep("mcp-text-1", &form("", true), text);
        assert_eq!(read("mcp-text-1", form("made by hand", true)), text);
        assert_eq!(read("mcp-text-1", form("We sell lamps …", false)), text);
        assert_eq!(
            read("mcp-text-1", form("Something else", true)),
            "Something else"
        );
        assert_eq!(read("mcp-text-1", form("", true)), "");
        assert_eq!(
            read(
                "mcp-text-1",
                form("We sell lamps and shades, madeby hand", false)
            ),
            text
        );
        assert_eq!(
            read("mcp-text-2", form("made by hand", true)),
            "made by hand"
        );
        forget("mcp-text-1");
        assert_eq!(
            read("mcp-text-1", form("made by hand", true)),
            "made by hand"
        );
    }

    fn cut(value: &str) -> McpForm {
        let mut cut = form(value, false);
        cut.fields[0].cut = true;
        cut
    }

    fn field(terminal: &str, mut form: McpForm) -> (String, bool) {
        complete(terminal, &mut form);
        (form.fields[0].value.clone(), form.fields[0].cut)
    }

    #[test]
    fn a_long_text_written_in_the_terminal_is_known_by_its_start() {
        let start = ("We sell lamps …".to_string(), true);
        assert_eq!(field("mcp-text-4", cut("We sell lamps …")), start);
        assert_eq!(field("mcp-text-4", form("made by hand", true)), start);
        keep("mcp-text-4", &form("made by hand", true), "Lamps");
        assert_eq!(
            field("mcp-text-4", form("Lamps", true)),
            ("Lamps".into(), false)
        );
        assert_eq!(field("mcp-text-4", cut("We sell lamps …")), start);
        assert_eq!(field("mcp-text-4", form("", true)), (String::new(), false));
        assert_eq!(
            field("mcp-text-4", form("made by hand", true)),
            ("made by hand".into(), false)
        );
    }

    #[test]
    fn another_form_in_the_same_terminal_starts_over() {
        keep("mcp-text-3", &form("", true), "The first one, made by hand");
        let mut other = form("", true);
        other.message = "And the second".into();
        keep("mcp-text-3", &other, "x");
        assert_eq!(
            read("mcp-text-3", form("made by hand", true)),
            "made by hand"
        );
    }
}
