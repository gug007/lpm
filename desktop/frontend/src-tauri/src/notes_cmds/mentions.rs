//! The project's notes as the composer's "@" list offers them.
use super::shared::has_notes;
use super::NotesState;
use crate::notes_store::MentionNote;
use crate::session_memory_scope::memory_owner;
use tauri::State;

const MAX_NOTES: i64 = 50;
/// What one list may hold, for the link to a phone or another computer. The
/// newest note always goes out whole.
const MAX_BYTES: usize = 512 * 1024;

/// The newest notes, or those with every word of `query`. None for a project
/// without notes: opening them would make a database.
#[tauri::command(async)]
pub fn notes_mentions(
    state: State<'_, NotesState>,
    project: String,
    query: String,
    limit: i64,
) -> Result<Vec<MentionNote>, String> {
    let owner = memory_owner(&project);
    if !has_notes(&owner) {
        return Ok(Vec::new());
    }
    let notes = state
        .open_owner(&owner)?
        .store
        .mentions(&query, limit.clamp(1, MAX_NOTES))?;
    Ok(within(notes, MAX_BYTES))
}

fn within(notes: Vec<MentionNote>, budget: usize) -> Vec<MentionNote> {
    let mut spent = 0;
    notes
        .into_iter()
        .enumerate()
        .take_while(|(i, note)| {
            spent += note.text.len();
            *i == 0 || spent <= budget
        })
        .map(|(_, note)| note)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_list_too_big_to_send_loses_its_oldest() {
        let note = |id: &str, len: usize| MentionNote {
            id: id.into(),
            chat_title: "General".into(),
            timestamp: 0,
            text: "x".repeat(len),
        };
        let ids = |notes: Vec<MentionNote>| -> Vec<String> {
            within(notes, 10).into_iter().map(|n| n.id).collect()
        };
        assert_eq!(
            ids(vec![note("a", 4), note("b", 6), note("c", 1)]),
            ["a", "b"]
        );
        assert_eq!(ids(vec![note("a", 40), note("b", 1)]), ["a"]);
    }
}
