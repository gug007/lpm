//! The ⌘K palette's chat search: what was said in the newest conversations of
//! several projects at once. It keeps one project's search bounds over all of
//! them together: conversations are picked by their metadata alone, newest
//! first, and only that many are opened.
use crate::agent_conversation_opencode_search as opencode;
use crate::agent_conversation_search::{
    search, ticket, ConversationHit, Transcript, MIN_QUERY_CHARS, SESSION_CAP,
};
use crate::agent_last_answer_codex::codex_rollout_path;
use crate::agent_sessions::AgentSessionSummary;
use crate::agent_sessions_claude as claude;
use crate::agent_sessions_codex as codex;
use crate::codex_accounts::{self, CodexHome};
use crate::config;
use serde::Serialize;
use std::cmp::Reverse;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;

/// One place a project's conversation says the words.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProjectHit {
    pub project_name: String,
    #[serde(flatten)]
    pub hit: ConversationHit,
}

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PaletteChatSearch {
    pub hits: Vec<ProjectHit>,
    /// How many conversations were read.
    pub searched: usize,
    /// Older conversations were left unread.
    pub more: bool,
}

/// A conversation known by its metadata, before its file is opened.
pub(crate) enum Found {
    Claude(claude::Candidate),
    /// With the login folder that holds it.
    Codex(PathBuf, AgentSessionSummary),
    OpenCode(Transcript),
}

impl Found {
    fn updated_at(&self) -> i64 {
        match self {
            Found::Claude(c) => c.updated_at(),
            Found::Codex(_, s) => s.updated_at,
            Found::OpenCode(t) => t.summary.updated_at,
        }
    }

    fn session_id(&self) -> &str {
        match self {
            Found::Claude(c) => c.session_id(),
            Found::Codex(_, s) => &s.session_id,
            Found::OpenCode(t) => &t.summary.session_id,
        }
    }

    fn transcript(self) -> Option<Transcript> {
        match self {
            Found::Claude(c) => Some(Transcript {
                summary: claude::summary(&c)?,
                path: c.path().to_path_buf(),
            }),
            Found::Codex(home, summary) => Some(Transcript {
                path: codex_rollout_path(&home, &summary.session_id)?,
                summary,
            }),
            Found::OpenCode(transcript) => Some(transcript),
        }
    }
}

#[tauri::command(async)]
pub fn palette_chat_search(
    projects: Vec<String>,
    query: String,
) -> Result<PaletteChatSearch, String> {
    let stale = ticket("palette");
    let needle = query.trim();
    if needle.chars().count() < MIN_QUERY_CHARS {
        return Ok(PaletteChatSearch::default());
    }
    let mut owners: HashMap<String, String> = HashMap::new();
    let mut transcripts = Vec::new();
    for (name, found) in newest(&local_roots(&projects), &codex_accounts::homes()) {
        if stale() {
            return Ok(PaletteChatSearch::default());
        }
        if let Some(transcript) = found.transcript() {
            owners.insert(transcript.summary.session_id.clone(), name);
            transcripts.push(transcript);
        }
    }
    let found = search(&transcripts, needle, None, &stale);
    Ok(PaletteChatSearch {
        hits: owned(found.hits, &owners),
        searched: found.searched,
        more: found.more,
    })
}

/// The projects asked about that keep their conversations on this computer,
/// by name and folder. An SSH project's live on its server.
fn local_roots(projects: &[String]) -> Vec<(String, String)> {
    projects
        .iter()
        .filter_map(|name| {
            config::validate_name(name).ok()?;
            let project = config::spawn_info(name).ok()?;
            (!project.is_remote).then(|| (name.clone(), project.root))
        })
        .collect()
}

/// The newest conversations in all the folders together, at most
/// SESSION_CAP of them, newest first. A conversation found under two folders
/// counts once, for the first project that names it.
fn newest(roots: &[(String, String)], codex_homes: &[CodexHome]) -> Vec<(String, Found)> {
    let accounts = crate::claude_dirs::account_dirs();
    let data = crate::agentdirs::opencode_data_dir();
    let mut all: Vec<(String, Found)> = Vec::new();
    for (name, root) in roots {
        let dirs = accounts
            .iter()
            .map(|a| (a.id.clone(), crate::claude_dirs::sessions_dir(&a.dir, root)));
        for candidate in claude::candidates_in(dirs).into_iter().take(SESSION_CAP) {
            all.push((name.clone(), Found::Claude(candidate)));
        }
        for home in codex_homes {
            for summary in codex::of_home(home, root, "", SESSION_CAP) {
                all.push((name.clone(), Found::Codex(home.dir.clone(), summary)));
            }
        }
        for transcript in opencode::transcripts(data, root, SESSION_CAP) {
            all.push((name.clone(), Found::OpenCode(transcript)));
        }
    }
    newest_first(all)
}

pub(crate) fn newest_first(mut all: Vec<(String, Found)>) -> Vec<(String, Found)> {
    all.sort_by_key(|(_, found)| Reverse(found.updated_at()));
    let mut seen = HashSet::new();
    all.retain(|(_, found)| seen.insert(found.session_id().to_string()));
    all.truncate(SESSION_CAP);
    all
}

pub(crate) fn owned(
    hits: Vec<ConversationHit>,
    owners: &HashMap<String, String>,
) -> Vec<ProjectHit> {
    hits.into_iter()
        .filter_map(|hit| {
            let project_name = owners.get(&hit.session.session_id)?.clone();
            Some(ProjectHit { project_name, hit })
        })
        .collect()
}

#[cfg(test)]
#[path = "palette_chat_search_tests.rs"]
mod tests;
