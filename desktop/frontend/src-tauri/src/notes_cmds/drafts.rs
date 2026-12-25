//! A chat's unsent note, saved as it is written (notes_store/drafts.rs).
use super::{gc_orphan_blobs, stash_attachments, NotesAttachmentInput, NotesState};
use crate::notes_store::{Draft, DraftFile};
use tauri::State;

#[tauri::command(async)]
pub fn notes_list_drafts(
    state: State<'_, NotesState>,
    project: String,
) -> Result<Vec<Draft>, String> {
    state.open(&project)?.store.list_drafts()
}

#[tauri::command(async)]
pub fn notes_save_draft_text(
    state: State<'_, NotesState>,
    project: String,
    chat_id: String,
    text: String,
) -> Result<(), String> {
    state.open(&project)?.store.save_draft_text(&chat_id, &text)
}

/// `id` is the window's own name for the file, to take it off again by.
#[tauri::command(async)]
pub fn notes_add_draft_file(
    state: State<'_, NotesState>,
    project: String,
    chat_id: String,
    id: String,
    file: NotesAttachmentInput,
) -> Result<DraftFile, String> {
    let b = state.open(&project)?;
    // Before its bytes are stored, which nothing would then refer to.
    if !b.store.chat_exists(&chat_id)? {
        return Err("notes: that chat is gone".into());
    }
    let file = stash_attachments(&b, &[file])?
        .pop()
        .ok_or("notes: no file to keep")?;
    b.store.add_draft_file(&chat_id, &id, &file)?;
    Ok(DraftFile { id, file })
}

#[tauri::command(async)]
pub fn notes_remove_draft_files(
    state: State<'_, NotesState>,
    project: String,
    ids: Vec<String>,
) -> Result<(), String> {
    let b = state.open(&project)?;
    let orphans = b.store.remove_draft_files(&ids)?;
    gc_orphan_blobs(&b, &orphans);
    Ok(())
}
