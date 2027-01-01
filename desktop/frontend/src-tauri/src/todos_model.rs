//! A to-do's data and the rules for changing it, kept apart from the store so
//! they can be tested on their own.

use crate::todos_day::{clean_day, held};
use serde::{Deserialize, Serialize};

/// Longest to-do kept: a prompt, not a document.
pub const TEXT_MAX: usize = 20_000;

/// How long a done to-do stays listed under Done.
pub const DONE_KEEP_MS: i64 = 30 * 24 * 60 * 60 * 1000;

/// How many to-dos at the top of To do are up next.
pub const UP_NEXT: usize = 3;

pub const GONE: &str = "That to-do is gone.";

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

/// How a run ended.
#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum TodoEnd {
    #[default]
    Finished,
    /// Its tab was closed before the agent was done.
    Stopped,
    /// The agent hit a problem it couldn't get past.
    Error,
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
    /// The tab its agent ran in, from the run on; or the one whose prompt box a
    /// waiting to-do sits in.
    #[serde(default)]
    pub tab: String,
    /// The chat its agent ran in, "claude/<session id>", to read its answer and
    /// pick it up again once the tab is closed.
    #[serde(default)]
    pub session: String,
    #[serde(default)]
    pub ended: TodoEnd,
    pub created_at: i64,
    #[serde(default)]
    pub updated_at: i64,
    /// When its agent's last turn on it began.
    #[serde(default)]
    pub run_at: i64,
    /// When its run began, with every turn since that asked for changes; 0 for
    /// one that hasn't run.
    #[serde(default)]
    pub began_at: i64,
    #[serde(default)]
    pub ended_at: i64,
    /// How long its agent worked on it, over every turn of the run.
    #[serde(default)]
    pub worked_ms: i64,
    #[serde(default)]
    pub done_at: i64,
    /// Its place in To do, lowest first. A list saved before to-dos had places
    /// has every rank 0, which keeps it newest first.
    #[serde(default)]
    pub rank: i64,
    /// The day it waits for, "YYYY-MM-DD" (todos_day.rs); "" for any day.
    #[serde(default)]
    pub next_on: String,
    /// The day it moved to the top of To do, its own having come.
    #[serde(default)]
    pub came_up: String,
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
    pub next_on: Option<String>,
    pub session: Option<String>,
    pub ended: Option<TodoEnd>,
    /// With `status` running: the same run goes on, asked to change something.
    #[serde(default)]
    pub goes_on: bool,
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
        session: String::new(),
        ended: TodoEnd::Finished,
        created_at: now,
        updated_at: now,
        run_at: 0,
        began_at: 0,
        ended_at: 0,
        worked_ms: 0,
        done_at: 0,
        rank: 0,
        next_on: String::new(),
        came_up: String::new(),
    })
}

/// Applies an edit. Starting a run stamps when it began; finishing stamps when
/// it was done. The run, with its tab and chat, stays on the to-do until it goes
/// back to do or runs anew.
pub fn apply(todo: &mut Todo, change: TodoChange, now: i64) -> Result<(), String> {
    let mut next = todo.clone();
    if let Some(text) = change.text {
        next.text = clean_text(&text)?;
    }
    if let Some(project) = change.project {
        next.project = project.trim().to_string();
    }
    if let Some(agent) = change.agent {
        next.agent = agent;
    }
    if let Some(tab) = change.tab {
        // An empty tab alone lets a waiting to-do go from the prompt box it sat
        // in. One that was sent from there meanwhile keeps the tab it runs in.
        let lets_go = tab.is_empty() && change.status.is_none();
        if !lets_go || next.status == TodoStatus::Todo {
            next.tab = tab;
        }
    }
    if let Some(day) = change.next_on {
        next.next_on = clean_day(&day)?;
        next.came_up.clear();
    }
    if let Some(status) = change.status {
        if status == TodoStatus::Running && next.project.is_empty() {
            return Err("Pick a project for this to-do before running it.".into());
        }
        let was = next.status;
        match status {
            TodoStatus::Running if was != TodoStatus::Running => {
                if !change.goes_on || next.began_at == 0 {
                    next.began_at = now;
                    next.session.clear();
                    next.worked_ms = 0;
                }
                next.run_at = now;
                next.next_on.clear();
                next.ended = TodoEnd::Finished;
                next.ended_at = 0;
            }
            TodoStatus::Todo => {
                next.tab.clear();
                next.session.clear();
                next.ended = TodoEnd::Finished;
                next.began_at = 0;
                next.ended_at = 0;
                next.worked_ms = 0;
            }
            TodoStatus::Review | TodoStatus::Done if was == TodoStatus::Running => {
                next.ended = change.ended.unwrap_or_default();
                next.ended_at = now;
                next.worked_ms += now - next.run_at;
            }
            // Ticked in a tab's prompt box, unsent.
            TodoStatus::Done if was == TodoStatus::Todo => next.tab.clear(),
            _ => {}
        }
        next.done_at = if status == TodoStatus::Done { now } else { 0 };
        next.status = status;
    }
    if let Some(session) = change.session {
        next.session = session;
    }
    next.updated_at = now;
    *todo = next;
    Ok(())
}

/// Every to-do's id in the order To do lists them.
pub(crate) fn ordered_ids(items: &[Todo]) -> Vec<String> {
    let mut sorted: Vec<&Todo> = items.iter().collect();
    sorted.sort_by(|a, b| a.rank.cmp(&b.rank).then(b.created_at.cmp(&a.created_at)));
    sorted.into_iter().map(|t| t.id.clone()).collect()
}

pub(crate) fn set_order(items: &mut [Todo], ids: &[String]) {
    for (rank, id) in ids.iter().enumerate() {
        if let Some(t) = items.iter_mut().find(|t| &t.id == id) {
            t.rank = rank as i64;
        }
    }
}

/// Adds a to-do just below Up next, so writing one down never pushes out what
/// was planned: after the first `UP_NEXT` waiting overall and after its own
/// project's first `UP_NEXT`. Lists shorter than that gain it at the end.
pub fn place_new(items: &mut Vec<Todo>, todo: Todo) -> Todo {
    let mut ids = ordered_ids(items);
    let waiting: Vec<(usize, &Todo)> = ids
        .iter()
        .enumerate()
        .filter_map(|(i, id)| items.iter().find(|t| &t.id == id).map(|t| (i, t)))
        .filter(|(_, t)| t.status == TodoStatus::Todo && !held(t))
        .collect();
    let below_all = waiting.get(UP_NEXT - 1).map_or(ids.len(), |(i, _)| i + 1);
    let own: Vec<usize> = waiting
        .iter()
        .filter(|(_, t)| t.project == todo.project)
        .map(|(i, _)| *i)
        .collect();
    let below_own = own.get(UP_NEXT - 1).map_or(0, |i| i + 1);
    let id = todo.id.clone();
    ids.insert(below_all.max(below_own), id.clone());
    items.push(todo);
    set_order(items, &ids);
    items
        .iter()
        .find(|t| t.id == id)
        .cloned()
        .expect("just added")
}

/// Adds an imported list below the to-dos there are, in its own order. One that is
/// there already stays as it is.
pub fn add_missing(items: &mut Vec<Todo>, incoming: Vec<Todo>) {
    let mut ids = ordered_ids(items);
    for id in ordered_ids(&incoming) {
        if !ids.contains(&id) {
            ids.push(id);
        }
    }
    for todo in incoming {
        if !items.iter().any(|t| t.id == todo.id) {
            items.push(todo);
        }
    }
    set_order(items, &ids);
}

/// Puts deleted to-dos back as they were, each where `order`, the ids before they
/// were deleted, has it.
pub fn put_back(items: &mut Vec<Todo>, deleted: Vec<Todo>, order: &[String]) {
    let mut ids = ordered_ids(items);
    let was = |id: &String| order.iter().position(|x| x == id);
    let mut deleted: Vec<Todo> = deleted
        .into_iter()
        .filter(|t| !ids.contains(&t.id))
        .collect();
    // The last one first, so every other finds the one it stood before.
    deleted.sort_by_key(|t| std::cmp::Reverse(was(&t.id)));
    for todo in deleted {
        let now = |id: &String| ids.iter().position(|x| x == id);
        let place = was(&todo.id).and_then(|at| {
            let next = order[at + 1..].iter().find_map(now);
            next.or_else(|| order[..at].iter().rev().find_map(now).map(|i| i + 1))
        });
        ids.insert(place.unwrap_or(0), todo.id.clone());
        items.push(todo);
    }
    set_order(items, &ids);
}

/// Moves a to-do to just before `before`, else just after `after`, else to
/// the end.
pub fn move_todo(
    items: &mut [Todo],
    id: &str,
    before: Option<&str>,
    after: Option<&str>,
) -> Result<(), String> {
    if !items.iter().any(|t| t.id == id) {
        return Err(GONE.into());
    }
    let mut ids = ordered_ids(items);
    ids.retain(|x| x != id);
    let find = |anchor: &str| {
        ids.iter()
            .position(|x| x == anchor)
            .ok_or_else(|| GONE.to_string())
    };
    let at = match (before, after) {
        (Some(b), _) => find(b)?,
        (None, Some(a)) => find(a)? + 1,
        (None, None) => ids.len(),
    };
    ids.insert(at, id.to_string());
    set_order(items, &ids);
    Ok(())
}

/// The to-dos waiting to be done, in To do's order.
pub fn waiting_in_order(items: &[Todo]) -> Vec<Todo> {
    ordered_ids(items)
        .iter()
        .filter_map(|id| items.iter().find(|t| &t.id == id))
        .filter(|t| t.status == TodoStatus::Todo)
        .cloned()
        .collect()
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
