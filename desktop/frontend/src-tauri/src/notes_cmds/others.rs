//! Searching the notes of every other project, for a note written down
//! somewhere else.
use super::shared::has_notes;
use super::NotesState;
use crate::config;
use crate::notes_store::SearchHit;
use crate::session_memory_scope::memory_owner;
use serde::Serialize;
use tauri::State;

#[derive(Serialize, Debug)]
pub struct OtherHit {
    pub project: String,
    #[serde(flatten)]
    pub hit: SearchHit,
}

/// Newest first. A project whose notes can't be opened is left out: the search
/// is about the ones that can.
#[tauri::command(async)]
pub fn notes_search_others(
    state: State<'_, NotesState>,
    project: String,
    query: String,
    limit: i64,
) -> Result<Vec<OtherHit>, String> {
    let limit = if limit <= 0 { 50 } else { limit };
    let found = others_with_notes(&project)
        .into_iter()
        .filter_map(|other| {
            let hits = state
                .open_owner(&other)
                .and_then(|b| b.store.search(&query, limit));
            Some((other, hits.ok()?))
        })
        .collect();
    Ok(newest(found, limit as usize))
}

/// Only projects that have notes: opening one's notes makes a database.
fn others_with_notes(project: &str) -> Vec<String> {
    let own = memory_owner(project);
    config::project_names()
        .into_iter()
        .filter(|name| *name != own && has_notes(name) && memory_owner(name) == *name)
        .collect()
}

fn newest(found: Vec<(String, Vec<SearchHit>)>, limit: usize) -> Vec<OtherHit> {
    let mut hits: Vec<OtherHit> = found
        .into_iter()
        .flat_map(|(project, hits)| {
            hits.into_iter().map(move |hit| OtherHit {
                project: project.clone(),
                hit,
            })
        })
        .collect();
    hits.sort_by_key(|h| std::cmp::Reverse(h.hit.timestamp));
    hits.truncate(limit);
    hits
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hit(id: &str, timestamp: i64) -> SearchHit {
        SearchHit {
            message_id: id.into(),
            chat_id: "c".into(),
            chat_title: "General".into(),
            timestamp,
            snippet: String::new(),
            files: Vec::new(),
        }
    }

    #[test]
    fn every_projects_hits_are_listed_newest_first() {
        let found = vec![
            ("api".to_string(), vec![hit("a", 30), hit("b", 10)]),
            ("web".to_string(), vec![hit("c", 20)]),
        ];
        let listed = newest(found, 2);
        assert_eq!(
            listed
                .iter()
                .map(|h| (h.project.as_str(), h.hit.message_id.as_str()))
                .collect::<Vec<_>>(),
            [("api", "a"), ("web", "c")]
        );
        assert_eq!(
            serde_json::to_value(&listed[0]).unwrap()["chatTitle"],
            "General"
        );
    }
}
