//! Claude's artifacts on lines of their own: "Updated artifact Q3 plan", with the
//! page to open, where the call would read "Used publish_files". A publish names
//! its artifact by slug alone, so the title it was made with is kept by slug for
//! the publishes after it.
use crate::agent_conversation::{str_of, ToolCall, ToolState, What};
use crate::agent_conversation_tools::one_line;
use serde_json::Value;
use std::collections::HashMap;

#[derive(Default)]
pub(crate) struct Artifacts {
    /// Each artifact's title, by its slug.
    titles: HashMap<String, String>,
    /// The calls that publish one, by id, until their result says where it is,
    /// and whether each makes a new one.
    publishing: HashMap<String, bool>,
}

impl Artifacts {
    /// Words `call` as making or changing an artifact, when that is what it does.
    pub(crate) fn started(
        &mut self,
        id: &str,
        server: &str,
        tool: &str,
        input: &Value,
        call: &mut ToolCall,
    ) {
        if !server.to_ascii_lowercase().contains("artifact") {
            return;
        }
        let slug = str_of(input, "slug");
        let made = match tool {
            // Its slug is the type's.
            "create_from_type" => true,
            "publish_files" | "publish_version" => slug.is_empty(),
            "edit_version" => false,
            _ => return,
        };
        let title = match one_line(str_of(input, "title")) {
            title if title.is_empty() && !made => {
                self.titles.get(slug).cloned().unwrap_or_default()
            }
            title => title,
        };
        *call = if made {
            ToolCall::new(What::Other, "Creating artifact", title).then("Created artifact")
        } else {
            ToolCall::new(What::Other, "Updating artifact", title).then("Updated artifact")
        };
        self.publishing.insert(id.to_string(), made);
    }

    /// Where a published artifact is, from the call's `result`, and its title.
    pub(crate) fn settled(&mut self, id: &str, result: Option<&Value>, call: &mut ToolCall) {
        let Some(made) = self.publishing.remove(id) else {
            return;
        };
        if call.state == ToolState::Failed {
            call.verb = if made {
                "Tried to create artifact"
            } else {
                "Tried to update artifact"
            }
            .into();
            return;
        }
        if call.state != ToolState::Done {
            return;
        }
        let Some(answer) = result.and_then(answer) else {
            return;
        };
        let slug = str_of(&answer, "slug");
        let title = [one_line(str_of(&answer, "title")), call.subject.clone()]
            .into_iter()
            .find(|title| !title.is_empty())
            .or_else(|| self.titles.get(slug).cloned())
            .unwrap_or_default();
        if !slug.is_empty() && !title.is_empty() {
            self.titles.insert(slug.to_string(), title.clone());
        }
        call.subject = title;
        let url = str_of(&answer, "url");
        if url.starts_with("https://") {
            call.link = url.to_string();
        }
    }
}

/// What the artifact server answered: JSON, in the result's first text.
fn answer(result: &Value) -> Option<Value> {
    let text = match result.get("content")? {
        Value::String(text) => text.as_str(),
        Value::Array(blocks) => blocks
            .iter()
            .find(|block| str_of(block, "type") == "text")
            .map(|block| str_of(block, "text"))?,
        _ => return None,
    };
    serde_json::from_str(text.trim())
        .ok()
        .filter(Value::is_object)
}

#[cfg(test)]
#[path = "agent_conversation_artifact_tests.rs"]
mod tests;
