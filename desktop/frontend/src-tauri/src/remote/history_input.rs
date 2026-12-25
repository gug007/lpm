//! A prompt a phone sent, or left in its prompt box, for the shared history.
use crate::message_history::AddInput;
use serde_json::Value;
use std::collections::HashMap;

pub(super) fn of(v: &Value, text: String, images: HashMap<String, String>) -> AddInput {
    let field = |key: &str| v.get(key).and_then(Value::as_str).map(str::to_string);
    AddInput {
        text,
        project_name: field("project").unwrap_or_default(),
        terminal_id: field("id").unwrap_or_default(),
        terminal_label: field("label").unwrap_or_default(),
        images,
        original_project: String::new(),
        draft_id: field("draft"),
    }
}
