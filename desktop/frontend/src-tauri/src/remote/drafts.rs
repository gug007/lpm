//! The text of each terminal's prompt box, mirrored between the desktop and every
//! paired phone. A prompt that is a to-do (todoTab.ts) names it, so a phone that
//! sends the prompt can say the to-do runs.
use super::{broadcast, RemoteHub};
use serde_json::{json, Value};
use std::collections::HashMap;

struct Draft {
    text: String,
    /// The to-do the prompt is, "" for none.
    todo: String,
    /// The revision it was written at, so a stale frame is dropped.
    rev: u64,
}

impl Draft {
    fn wire(&self) -> Value {
        let mut draft = json!({ "text": self.text, "rev": self.rev });
        if !self.todo.is_empty() {
            draft["todo"] = json!(self.todo);
        }
        draft
    }
}

/// Live terminal id -> what is typed there and not sent. An empty box has no entry.
#[derive(Default)]
pub(super) struct Drafts {
    boxes: HashMap<String, Draft>,
    /// The last revision used by any terminal, so a draft cleared and typed again
    /// still comes after the clear.
    rev: u64,
}

impl Drafts {
    /// Keeps what a box holds now and returns it as it goes to the phones; None when
    /// it was empty and stays so. `todo` is None for a phone, which edits the words
    /// and leaves the to-do as it is; a blank prompt is nobody's to-do.
    fn write(&mut self, id: &str, text: &str, todo: Option<&str>) -> Option<Value> {
        let had = self.boxes.remove(id);
        if text.is_empty() && had.is_none() {
            return None;
        }
        self.rev += 1;
        let kept = || had.map(|d| d.todo).unwrap_or_default();
        let draft = Draft {
            text: text.to_string(),
            todo: match text.trim().is_empty() {
                true => String::new(),
                false => todo.map_or_else(kept, str::to_string),
            },
            rev: self.rev,
        };
        let wire = draft.wire();
        if !text.is_empty() {
            self.boxes.insert(id.to_string(), draft);
        }
        Some(wire)
    }

    fn read(&self, id: &str) -> Option<Value> {
        self.boxes.get(id).map(Draft::wire)
    }
}

/// What `id`'s box holds, for the seed of a phone that opens it.
pub(super) fn held(hub: &RemoteHub, id: &str) -> Option<Value> {
    hub.inner.drafts.lock().unwrap().read(id)
}

/// Keeps a draft typed on `origin` ("mac" or a phone's device id, which drops its
/// own echo by it) and shows it on every phone. The draft, if that changed anything.
pub(super) fn mirror(
    hub: &RemoteHub,
    id: &str,
    text: &str,
    todo: Option<&str>,
    origin: &str,
) -> Option<Value> {
    let draft = hub.inner.drafts.lock().unwrap().write(id, text, todo)?;
    let mut frame = draft.clone();
    frame["t"] = json!("composerDraft");
    frame["id"] = json!(id);
    frame["origin"] = json!(origin);
    broadcast(hub, frame);
    Some(draft)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_draft_is_kept_until_it_is_emptied_and_each_write_is_newer() {
        let mut d = Drafts::default();
        assert_eq!(d.write("t-1", "", None), None);
        assert_eq!(
            d.write("t-1", "ship it", None),
            Some(json!({ "text": "ship it", "rev": 1 }))
        );
        assert_eq!(d.read("t-1"), Some(json!({ "text": "ship it", "rev": 1 })));
        assert_eq!(
            d.write("t-1", "", None),
            Some(json!({ "text": "", "rev": 2 }))
        );
        assert_eq!(d.read("t-1"), None);
        assert_eq!(d.write("t-1", "again", None).unwrap()["rev"], json!(3));
    }

    #[test]
    fn a_to_do_stays_with_its_prompt_as_a_phone_rewords_it() {
        let mut d = Drafts::default();
        d.write("t-1", "Fix the cart", Some("todo-1"));
        let reworded = d.write("t-1", "Repair the basket", None).unwrap();
        assert_eq!(reworded["todo"], json!("todo-1"));
        assert_eq!(d.read("t-1").unwrap()["todo"], json!("todo-1"));
    }

    #[test]
    fn a_to_do_leaves_a_prompt_that_is_blank_or_let_go_of_it() {
        let mut d = Drafts::default();
        d.write("t-1", "Fix the cart", Some("todo-1"));
        assert!(d.write("t-1", "  ", None).unwrap().get("todo").is_none());
        assert!(d.write("t-1", "yes", None).unwrap().get("todo").is_none());

        d.write("t-1", "Fix the cart", Some("todo-1"));
        let detached = d.write("t-1", "Fix the cart", Some("")).unwrap();
        assert!(detached.get("todo").is_none());
    }
}
