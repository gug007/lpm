//! Copies of a project open its notes, as they do its memory
//! (session_memory_scope.rs): what is written down in one of them is there in
//! all, and outlives the copy it was written in.
use super::{NotesBundle, NotesState};
use crate::config;
use crate::notes_store::Store;
use crate::session_memory_scope::memory_owner;
use std::path::Path;
use std::sync::Mutex;

pub(crate) fn has_notes(project: &str) -> bool {
    config::notes_dir(project).join("notes.db").is_file()
}

/// Every copy of `owner` that has notes of its own, from before it shared them.
pub(super) fn copies_with_notes(owner: &str) -> Vec<String> {
    config::project_names()
        .into_iter()
        .filter(|name| name != owner && has_notes(name) && memory_owner(name) == owner)
        .collect()
}

/// One that can't move over now keeps its folder, and is tried again the next
/// time lpm opens these notes.
pub(super) fn adopt_copies(owner: &str, to: &NotesBundle, key: &[u8; 32]) {
    for copy in copies_with_notes(owner) {
        let named = config::project_display_name(&copy);
        if let Err(e) = adopt(&config::notes_dir(&copy), &named, to, key) {
            eprintln!("warning: notes: {copy}'s notes stay in its own folder: {e}");
        }
    }
}

fn adopt(dir: &Path, copy: &str, to: &NotesBundle, key: &[u8; 32]) -> Result<(), String> {
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let _turn = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    if !dir.join("notes.db").is_file() {
        return Ok(());
    }
    {
        let from = Store::open(dir, key)?;
        copy_blobs(&from.blobs_dir(), &to.store.blobs_dir())
            .map_err(|e| format!("copy attachments: {e}"))?;
        to.store.adopt(&from, copy)?;
    }
    config::remove_dir_all_retry(dir)
}

/// Encrypted with the same key and named by their contents, so they are copied
/// as they are. The originals go with their folder once the notes are in.
fn copy_blobs(from: &Path, to: &Path) -> std::io::Result<()> {
    let entries = match std::fs::read_dir(from) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e),
    };
    std::fs::create_dir_all(to)?;
    for entry in entries {
        let path = entry?.path();
        let Some(name) = path
            .file_name()
            .filter(|_| path.extension().is_some_and(|e| e == "enc"))
        else {
            continue;
        };
        let dest = to.join(name);
        if !dest.exists() {
            std::fs::copy(&path, dest)?;
        }
    }
    Ok(())
}

impl NotesState {
    /// Lets go of a removed copy's own notes folder, so a later copy under its
    /// name starts clean. Notes still in it from before copies shared their
    /// original's move there first, and stay put when they can't.
    pub fn purge_copy(&self, copy: &str) {
        if has_notes(copy) && memory_owner(copy) != copy {
            // Opening the original's notes brings its copies' over.
            let _ = self.open(copy);
            if has_notes(copy) {
                return;
            }
        }
        self.inner.lock().unwrap().stores.remove(copy);
        let _ = config::remove_dir_all_retry(&config::notes_dir(copy));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::notes_blobs::BlobStore;
    use crate::notes_store::Attachment;

    const KEY: [u8; 32] = [7u8; 32];

    fn bundle(dir: &Path) -> NotesBundle {
        let store = Store::open(dir, &KEY).unwrap();
        let blobs = BlobStore::new(store.blobs_dir(), &KEY);
        NotesBundle { store, blobs }
    }

    #[test]
    fn a_copys_notes_move_to_a_chat_named_after_it() {
        let root = tempfile::tempdir().unwrap();
        let (web, copy) = (root.path().join("web"), root.path().join("web-2"));
        let to = bundle(&web);
        let general = to.store.create_chat("General").unwrap();
        to.store
            .add_message(&general.id, "in the original", &[])
            .unwrap();
        {
            let from = bundle(&copy);
            let general = from.store.create_chat("General").unwrap();
            let (hash, size) = from.blobs.put(b"PORT=4001").unwrap();
            let file = Attachment {
                hash,
                name: ".env".into(),
                size,
                mime_type: String::new(),
            };
            from.store.add_message(&general.id, "first", &[]).unwrap();
            let second = from
                .store
                .add_message(&general.id, "second", &[file])
                .unwrap();
            from.store
                .edit_message(&second.id, "second, edited")
                .unwrap();
            let deploys = from.store.create_chat("Deploys").unwrap();
            from.store
                .save_draft_text(&deploys.id, "half a note")
                .unwrap();
            from.store.create_chat("Empty").unwrap();
        }

        adopt(&copy, "web-2", &to, &KEY).unwrap();

        assert!(!copy.exists());
        let chats = to.store.list_chats().unwrap();
        let mut titles: Vec<&str> = chats.iter().map(|c| c.title.as_str()).collect();
        titles.sort();
        assert_eq!(titles, ["General", "web-2", "web-2: Deploys"]);
        let moved = chats.iter().find(|c| c.title == "web-2").unwrap();
        let notes = to.store.list_messages(&moved.id, 50, "").unwrap();
        assert_eq!(
            notes.iter().map(|n| n.text.as_str()).collect::<Vec<_>>(),
            ["second, edited", "first"]
        );
        assert!(notes[0].edited_at.is_some());
        let file = &notes[0].attachments.as_ref().unwrap()[0];
        assert_eq!(file.name, ".env");
        assert_eq!(to.blobs.read(&file.hash).unwrap(), b"PORT=4001");
        assert_eq!(to.store.list_drafts().unwrap()[0].text, "half a note");
    }

    #[test]
    fn a_move_cut_short_is_finished_without_doubling_a_note() {
        let root = tempfile::tempdir().unwrap();
        let (web, copy) = (root.path().join("web"), root.path().join("web-2"));
        let to = bundle(&web);
        let from = bundle(&copy);
        let chat = from.store.create_chat("General").unwrap();
        from.store.add_message(&chat.id, "once", &[]).unwrap();
        to.store.adopt(&from.store, "web-2").unwrap();
        drop(from);

        adopt(&copy, "web-2", &to, &KEY).unwrap();

        assert_eq!(to.store.list_messages(&chat.id, 50, "").unwrap().len(), 1);
        assert!(!copy.exists());
        // Nothing left to move.
        adopt(&copy, "web-2", &to, &KEY).unwrap();
        assert!(!copy.exists());
    }

    #[test]
    fn a_copy_that_only_opened_its_notes_leaves_nothing() {
        let root = tempfile::tempdir().unwrap();
        let (web, copy) = (root.path().join("web"), root.path().join("web-2"));
        let to = bundle(&web);
        bundle(&copy).store.create_chat("General").unwrap();
        adopt(&copy, "web-2", &to, &KEY).unwrap();
        assert!(to.store.list_chats().unwrap().is_empty());
        assert!(!copy.exists());
    }
}
