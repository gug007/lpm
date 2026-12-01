//! A to-do's data and the rules for changing it, kept apart from the store so
//! they can be tested on their own.

use serde::{Deserialize, Serialize};

/// Longest to-do kept: a prompt, not a document.
pub const TEXT_MAX: usize = 20_000;

/// How long a done to-do stays listed under Done.
pub const DONE_KEEP_MS: i64 = 30 * 24 * 60 * 60 * 1000;

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TodoStatus {
    #[default]
    Todo,
    /// An agent was started with it and hasn't finished its turn.
    Running,
    /// The agent finished; the owner hasn't looked yet.
    Review,
    Done,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Todo {
    pub id: String,
    /// The project it's for; "" while it waits in the Inbox.
    #[serde(default)]
    pub project: String,
    /// The whole prompt; its first line is the title.
    pub text: String,
    #[serde(default)]
    pub status: TodoStatus,
    /// The agent it last ran with ("claude", "codex"…).
    #[serde(default)]
    pub agent: String,
    /// The tab its agent ran in, while it runs and waits for review.
    #[serde(default)]
    pub tab: String,
    pub created_at: i64,
    #[serde(default)]
    pub updated_at: i64,
    #[serde(default)]
    pub run_at: i64,
    #[serde(default)]
    pub done_at: i64,
}

/// What an edit changes; anything left out stays as it was.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TodoChange {
    pub project: Option<String>,
    pub text: Option<String>,
    pub status: Option<TodoStatus>,
    pub agent: Option<String>,
    pub tab: Option<String>,
}

/// The list as windows see it. `rev` orders snapshots, so one that arrives
/// late is told apart from the newer list already shown.
#[derive(Clone, Debug, Serialize)]
pub struct Snapshot {
    pub rev: u64,
    pub items: Vec<Todo>,
}

pub fn clean_text(text: &str) -> Result<String, String> {
    let text = text.trim();
    if text.is_empty() {
        return Err("Write what you want done first.".into());
    }
    if text.chars().count() > TEXT_MAX {
        return Err("That's too long for a to-do. Keep it to a prompt.".into());
    }
    Ok(text.to_string())
}

pub fn new_todo(id: String, project: &str, text: &str, now: i64) -> Result<Todo, String> {
    Ok(Todo {
        id,
        project: project.trim().to_string(),
        text: clean_text(text)?,
        status: TodoStatus::Todo,
        agent: String::new(),
        tab: String::new(),
        created_at: now,
        updated_at: now,
        run_at: 0,
        done_at: 0,
    })
}

/// Applies an edit. Starting a run stamps when it began; finishing stamps when
/// it was done. The run's tab is kept while its work waits for review, and
/// forgotten once the to-do is done or back to do.
pub fn apply(todo: &mut Todo, change: TodoChange, now: i64) -> Result<(), String> {
    if let Some(text) = change.text {
        todo.text = clean_text(&text)?;
    }
    if let Some(project) = change.project {
        todo.project = project.trim().to_string();
    }
    if let Some(agent) = change.agent {
        todo.agent = agent;
    }
    if let Some(tab) = change.tab {
        todo.tab = tab;
    }
    if let Some(status) = change.status {
        if status == TodoStatus::Running && todo.project.is_empty() {
            return Err("Pick a project for this to-do before running it.".into());
        }
        if status == TodoStatus::Running && todo.status != TodoStatus::Running {
            todo.run_at = now;
        }
        if status == TodoStatus::Todo || status == TodoStatus::Done {
            todo.tab.clear();
        }
        todo.done_at = if status == TodoStatus::Done { now } else { 0 };
        todo.status = status;
    }
    todo.updated_at = now;
    Ok(())
}

/// Drops to-dos done longer ago than `DONE_KEEP_MS`. True when any went.
pub fn prune(items: &mut Vec<Todo>, now: i64) -> bool {
    let before = items.len();
    items.retain(|t| t.status != TodoStatus::Done || now - t.done_at < DONE_KEEP_MS);
    items.len() != before
}

#[cfg(test)]
#[path = "todos_tests.rs"]
mod tests;
