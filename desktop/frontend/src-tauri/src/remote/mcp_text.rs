//! The words a phone wrote into an MCP form's text fields. Claude Code shows a
//! long one in part: the end of it while its field is highlighted, the start and
//! "…" after. So the form a phone is sent keeps all of it, to read and to change.
//! The twin of src/agentDialogMcpText.ts.
use crate::agent_dialog::{plain_text, McpForm, McpFormField};
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};

struct Written {
    form: String,
    texts: HashMap<String, String>,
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
    let key = form_key(form);
    let mut written = WRITTEN.lock().unwrap();
    let kept = written
        .entry(terminal.to_string())
        .or_insert_with(|| Written {
            form: key.clone(),
            texts: HashMap::new(),
        });
    if kept.form != key {
        *kept = Written {
            form: key,
            texts: HashMap::new(),
        };
    }
    kept.texts.insert(field.label.clone(), plain_text(text));
}

fn shows(field: &McpFormField, text: &str) -> bool {
    match field.value.strip_suffix('…') {
        Some(start) => text.starts_with(start.trim_end()),
        None => !field.value.is_empty() && field.current && text.ends_with(&field.value),
    }
}

/// Puts the whole of each text written into `form` where its rows show a part.
pub(super) fn complete(terminal: &str, form: &mut McpForm) {
    let written = WRITTEN.lock().unwrap();
    let Some(kept) = written
        .get(terminal)
        .filter(|kept| kept.form == form_key(form))
    else {
        return;
    };
    for field in &mut form.fields {
        if let Some(text) = kept
            .texts
            .get(&field.label)
            .filter(|text| shows(field, text))
        {
            field.value = text.clone();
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
            read("mcp-text-2", form("made by hand", true)),
            "made by hand"
        );
        forget("mcp-text-1");
        assert_eq!(
            read("mcp-text-1", form("made by hand", true)),
            "made by hand"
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
