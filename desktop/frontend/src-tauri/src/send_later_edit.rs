//! Changing what a scheduled prompt says while it stays on the schedule: it is
//! held for as long as someone edits it, and keeps its time and its repeat.

use crate::rt::AppHandle;
use crate::send_later::{keep_images, SendLaterStore, GONE};
use crate::send_later_model::ScheduledPrompt;
use std::collections::BTreeMap;
use std::sync::Arc;
use tauri::State;

/// Hold a prompt for an edit, or let it go as it was. One that has left the
/// schedule can't be edited, and has nothing left to let go.
fn hold(items: &mut [ScheduledPrompt], id: &str, editing: bool) -> Result<(), String> {
    match items.iter_mut().find(|i| i.id == id) {
        Some(item) => item.editing = editing,
        None if editing => return Err(GONE.into()),
        None => {}
    }
    Ok(())
}

fn rewrite(
    items: &mut [ScheduledPrompt],
    id: &str,
    text: String,
    images: BTreeMap<String, String>,
) -> Result<ScheduledPrompt, String> {
    let item = items.iter_mut().find(|i| i.id == id).ok_or(GONE)?;
    item.text = text;
    item.images = images;
    item.editing = false;
    Ok(item.clone())
}

#[tauri::command(async)]
pub fn send_later_edit(
    app: AppHandle,
    store: State<'_, Arc<SendLaterStore>>,
    id: String,
    editing: bool,
) -> Result<(), String> {
    store.mutate(&app, |items| hold(items, &id, editing))
}

#[tauri::command(async)]
pub fn send_later_save(
    app: AppHandle,
    store: State<'_, Arc<SendLaterStore>>,
    id: String,
    text: String,
    images: BTreeMap<String, String>,
) -> Result<ScheduledPrompt, String> {
    if text.trim().is_empty() {
        return Err("There's nothing to send.".into());
    }
    let images = keep_images(&id, &images);
    store.mutate(&app, |items| rewrite(items, &id, text, images))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn daily() -> ScheduledPrompt {
        serde_json::from_value(json!({
            "id": "a", "projectName": "app", "historyKey": "t1", "text": "check the links",
            "images": { "1": "/pics/a.png" }, "dueAt": 500, "createdAt": 1, "state": "scheduled",
            "kind": "time", "repeatMs": 86_400_000,
        }))
        .unwrap()
    }

    #[test]
    fn saving_changes_the_words_and_nothing_else() {
        let mut items = vec![daily()];
        hold(&mut items, "a", true).unwrap();
        assert!(items[0].editing);
        let images = BTreeMap::from([("2".to_string(), "/pics/b.png".to_string())]);
        let saved = rewrite(&mut items, "a", "check the docs".into(), images.clone()).unwrap();
        let expected = ScheduledPrompt { text: "check the docs".into(), images, ..daily() };
        assert_eq!((&saved, &items[0]), (&expected, &expected));
    }

    #[test]
    fn letting_go_leaves_it_as_it_was() {
        let mut items = vec![daily()];
        hold(&mut items, "a", true).unwrap();
        hold(&mut items, "a", false).unwrap();
        assert_eq!(items, [daily()]);
    }

    #[test]
    fn one_that_went_out_meanwhile_cannot_be_edited() {
        assert!(hold(&mut [], "a", true).is_err());
        assert!(hold(&mut [], "a", false).is_ok());
        assert!(rewrite(&mut [], "a", "x".into(), BTreeMap::new()).is_err());
    }
}
