//! How long an answer in the user's own words may be. A longer one is refused
//! before anything is typed, never cut.
use super::answer::Request;
use crate::agent_dialog::{FormAction, McpFormAction};

const MAX_CHARS: usize = 1000;

pub(super) fn check(r: &Request) -> Result<(), String> {
    if let Some(FormAction::Note { text }) = &r.form {
        return within("note", text.trim());
    }
    match &r.mcp_form {
        Some(McpFormAction::Text { text }) => within("answer", text),
        _ if r.action == super::answer::INPUT => within("answer", r.text.trim()),
        _ => Ok(()),
    }
}

fn within(what: &str, text: &str) -> Result<(), String> {
    if text.chars().count() > MAX_CHARS {
        return Err(format!(
            "That {what} is too long. Keep it under 1,000 characters."
        ));
    }
    Ok(())
}
