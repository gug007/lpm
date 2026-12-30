//! A question asked instead of a task ("what's running?", "is the checkout
//! agent done?"): the AI CLI only says what it is about, and the answer is put
//! together here from what this machine knows right now. Nothing runs, so
//! there is nothing to approve.
use super::reply::{match_project, match_tab, text_of};
use super::{TalkContext, TalkTab, TalkTodo};
use crate::gitbringrun::string_of;
use crate::rt::AppHandle;
use crate::todos_model::TodoStatus;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::Arc;
use tauri::Manager;

const UP_NEXT: usize = 3;
const LINES_MAX: usize = 8;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(super) enum About {
    Services,
    Agents,
    Todos,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub(super) struct Question {
    pub about: About,
    pub project: String,
    pub tab: String,
}

const NOT_CAUGHT: &str = "I didn't catch what you asked about.";

/// The question as the reply carries it to `answer`.
pub(super) fn question(v: &Value, ctx: &TalkContext) -> Value {
    let Ok(about) = About::deserialize(&v["about"]) else {
        return super::failed(NOT_CAUGHT, false);
    };
    let question = Question {
        about,
        project: match_project(&text_of(v, "project"), &ctx.projects).unwrap_or_default(),
        tab: match_tab(&text_of(v, "tab"), &ctx.tabs)
            .map(|t| t.key.clone())
            .unwrap_or_default(),
    };
    json!({ "ok": true, "question": question })
}

#[derive(Debug, Clone, Default)]
pub(super) struct ProjectNow {
    pub name: String,
    pub label: String,
    pub services: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) enum AgentNow {
    Working,
    Waiting,
    Done,
    Stopped,
    Idle,
}

#[derive(Debug, Clone)]
pub(super) struct TodoNow {
    pub project: String,
    pub title: String,
    pub status: TodoStatus,
    /// Running, and its agent stopped to ask something.
    pub asks: bool,
}

/// What this machine knows right now, in the words an answer uses.
#[derive(Debug, Clone, Default)]
pub(super) struct Now {
    pub projects: Vec<ProjectNow>,
    pub agents: Vec<(TalkTab, AgentNow)>,
    pub todos: Vec<TodoNow>,
}

impl Now {
    fn label(&self, project: &str) -> String {
        self.projects
            .iter()
            .find(|p| p.name == project)
            .map(|p| p.label.clone())
            .unwrap_or_else(|| crate::config::project_display_name(project))
    }

    /// " in <project>" when the question names one.
    fn place(&self, project: &str) -> String {
        match project.is_empty() {
            true => String::new(),
            false => format!(" in {}", self.label(project)),
        }
    }
}

fn agent_word(state: AgentNow) -> &'static str {
    match state {
        AgentNow::Working => "is working",
        AgentNow::Waiting => "is waiting for you",
        AgentNow::Done => "is done",
        AgentNow::Stopped => "stopped with an error",
        AgentNow::Idle => "isn't working on anything",
    }
}

fn reply(title: String, mut lines: Vec<String>) -> Value {
    lines.truncate(LINES_MAX);
    let say = std::iter::once(&title)
        .chain(&lines)
        .cloned()
        .collect::<Vec<_>>()
        .join(" ");
    json!({ "ok": true, "answer": { "title": title, "lines": lines, "say": say } })
}

fn services_answer(q: &Question, now: &Now) -> Value {
    if !q.project.is_empty() {
        let label = now.label(&q.project);
        let running = now
            .projects
            .iter()
            .find(|p| p.name == q.project)
            .map(|p| p.services.clone())
            .unwrap_or_default();
        return match running.is_empty() {
            true => reply(format!("{label} isn't running."), Vec::new()),
            false => reply(
                format!("{label} is running {}.", running.join(", ")),
                Vec::new(),
            ),
        };
    }
    let running: Vec<&ProjectNow> = now
        .projects
        .iter()
        .filter(|p| !p.services.is_empty())
        .collect();
    if running.is_empty() {
        return reply("Nothing is running.".into(), Vec::new());
    }
    let title = match running.len() {
        1 => "One project is running.".to_string(),
        n => format!("{n} projects are running."),
    };
    let lines = running
        .iter()
        .map(|p| format!("{}: {}.", p.label, p.services.join(", ")))
        .collect();
    reply(title, lines)
}

fn agent_line(tab: &TalkTab, state: AgentNow, now: &Now) -> String {
    format!(
        "{} in {} {}.",
        tab.label,
        now.label(&tab.project),
        agent_word(state)
    )
}

fn agents_answer(q: &Question, now: &Now) -> Value {
    if let Some((tab, state)) = now
        .agents
        .iter()
        .find(|(t, _)| !q.tab.is_empty() && t.key == q.tab)
    {
        return reply(agent_line(tab, *state, now), Vec::new());
    }
    let listed: Vec<&(TalkTab, AgentNow)> = now
        .agents
        .iter()
        .filter(|(t, _)| q.project.is_empty() || t.project == q.project)
        .collect();
    let place = now.place(&q.project);
    if listed.is_empty() {
        return reply(format!("No agent is open{place}."), Vec::new());
    }
    let count = |s: AgentNow| listed.iter().filter(|(_, x)| *x == s).count();
    let (working, waiting) = (count(AgentNow::Working), count(AgentNow::Waiting));
    let title = match (working, waiting) {
        (0, 0) => format!("No agent is working{place}."),
        (w, 0) => format!("{w} working{place}."),
        (0, n) => format!("{n} waiting for you{place}."),
        (w, n) => format!("{w} working and {n} waiting for you{place}."),
    };
    let lines = listed
        .iter()
        .map(|(tab, state)| agent_line(tab, *state, now))
        .collect();
    reply(title, lines)
}

fn todos_answer(q: &Question, now: &Now) -> Value {
    let mine: Vec<&TodoNow> = now
        .todos
        .iter()
        .filter(|t| q.project.is_empty() || t.project == q.project)
        .collect();
    let of = |s: TodoStatus| -> Vec<&TodoNow> {
        mine.iter().copied().filter(|t| t.status == s).collect()
    };
    let (review, waiting) = (of(TodoStatus::Review), of(TodoStatus::Todo));
    let (asking, running): (Vec<_>, Vec<_>) =
        of(TodoStatus::Running).into_iter().partition(|t| t.asks);
    let place = now.place(&q.project);
    if asking.is_empty() && review.is_empty() && running.is_empty() && waiting.is_empty() {
        return reply(format!("No to-dos{place}."), Vec::new());
    }
    let title = match waiting.len() {
        0 => format!("Nothing waiting{place}."),
        1 => format!("One to-do waiting{place}."),
        n => format!("{n} to-dos waiting{place}."),
    };
    let mut lines: Vec<String> = Vec::new();
    let names = |list: &[&TodoNow]| {
        list.iter()
            .map(|t| t.title.clone())
            .collect::<Vec<_>>()
            .join("; ")
    };
    if !asking.is_empty() {
        lines.push(format!("Needs your answer: {}.", names(&asking)));
    }
    if !review.is_empty() {
        lines.push(format!("Needs your review: {}.", names(&review)));
    }
    if !running.is_empty() {
        lines.push(format!("Running: {}.", names(&running)));
    }
    if !waiting.is_empty() {
        let next: Vec<&TodoNow> = waiting.iter().take(UP_NEXT).copied().collect();
        lines.push(format!("Up next: {}.", names(&next)));
    }
    reply(title, lines)
}

/// The answer to `q` from `now`.
pub(super) fn compose(q: &Question, now: &Now) -> Value {
    match q.about {
        About::Services => services_answer(q, now),
        About::Agents => agents_answer(q, now),
        About::Todos => todos_answer(q, now),
    }
}

fn agent_now(entries: &[crate::status::StatusEntry], terminal: &str) -> AgentNow {
    let Some(entry) = entries
        .iter()
        .find(|e| e.pane_id == terminal && crate::status::is_agent_key(&e.key))
    else {
        return AgentNow::Idle;
    };
    match entry.value.as_str() {
        crate::status::STATUS_RUNNING => AgentNow::Working,
        crate::status::STATUS_WAITING => AgentNow::Waiting,
        crate::status::STATUS_DONE => AgentNow::Done,
        crate::status::STATUS_ERROR => AgentNow::Stopped,
        _ => AgentNow::Idle,
    }
}

// What this machine has right now: its projects (named as the sidebar names
// them) with the services running, what each open agent is doing, and the to-dos.
fn gather(app: &AppHandle, ctx: &TalkContext) -> Now {
    let svc = app.state::<crate::services::ServiceState>();
    let listed = crate::config::list_projects(&svc.snapshot()).unwrap_or_default();
    let labels: HashMap<String, String> = listed
        .iter()
        .map(|p| (string_of(p, "name"), string_of(p, "label")))
        .collect();
    let projects = listed
        .iter()
        .map(|p| {
            let name = string_of(p, "name");
            let parent = string_of(p, "parentName");
            let parent_label = labels
                .get(&parent)
                .map(|l| crate::config::display_name_of(&parent, l, None));
            let label = crate::config::display_name_of(
                &name,
                &string_of(p, "label"),
                parent_label.as_deref().map(|l| (parent.as_str(), l)),
            );
            let running = p["running"].as_bool().unwrap_or(false);
            let services = p["services"]
                .as_array()
                .into_iter()
                .flatten()
                .filter(|s| running && !s["exited"].as_bool().unwrap_or(false))
                .map(|s| string_of(s, "name"))
                .filter(|n| !n.is_empty())
                .collect();
            ProjectNow {
                name,
                label,
                services,
            }
        })
        .collect();
    let store = app.state::<Arc<crate::status::StatusStore>>();
    let mut statuses: HashMap<&str, Vec<crate::status::StatusEntry>> = HashMap::new();
    let agents = ctx
        .tabs
        .iter()
        .map(|tab| {
            let entries = statuses
                .entry(tab.project.as_str())
                .or_insert_with(|| store.list(&tab.project));
            (tab.clone(), agent_now(entries, &tab.terminal))
        })
        .collect();
    let items = app.state::<crate::todos::TodoStore>().snapshot().items;
    let asking = crate::todos_asking::asking(&store, &items);
    let todos = items
        .into_iter()
        .map(|t| TodoNow {
            asks: asking.contains(&t.id),
            title: TalkTodo::title_of(&t.text).to_string(),
            project: t.project,
            status: t.status,
        })
        .collect();
    Now {
        projects,
        agents,
        todos,
    }
}

/// The answer to the question `read_reply` read, from what's going on now.
pub(super) fn answer(app: &AppHandle, ctx: &TalkContext, question: &Value) -> Value {
    match Question::deserialize(question) {
        Ok(q) => compose(&q, &gather(app, ctx)),
        Err(_) => super::failed(NOT_CAUGHT, false),
    }
}

#[cfg(test)]
#[path = "answer_tests.rs"]
mod tests;
