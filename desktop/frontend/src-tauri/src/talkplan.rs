//! The Talk button's planner: one spoken or typed sentence becomes a plan the
//! owner approves before anything runs. The AI CLI only sorts the sentence
//! into answers; every answer is checked here against what this machine has.
use crate::gitbringrun::string_of;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

mod instruction;
mod reply;
#[cfg(test)]
mod tests;

use instruction::instruction;
#[cfg(test)]
pub(crate) use reply::read_reply;
pub(crate) use reply::{checked, place_of};

const PROGRESS_EVENT: &str = "talk-plan-progress";

#[derive(Debug, Clone, Default, Deserialize)]
pub struct TalkProject {
    pub name: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub parent: String,
    #[serde(default)]
    pub services: Vec<String>,
    #[serde(default)]
    pub actions: Vec<TalkAction>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct TalkAction {
    pub name: String,
    #[serde(default)]
    pub label: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct TalkAgent {
    pub id: String,
    #[serde(default)]
    pub label: String,
}

/// An agent's tab open on this machine, which a sentence may send to. `key` is
/// the tab's own identity, the same across restarts.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct TalkTab {
    pub key: String,
    pub project: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub agent: String,
}

/// A to-do the owner saved, which a sentence may ask to run.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct TalkTodo {
    pub id: String,
    pub project: String,
    pub text: String,
}

impl TalkTodo {
    pub fn title(&self) -> &str {
        self.text.lines().next().unwrap_or_default().trim()
    }
}

/// What the asker shows and runs besides an agent started now. An lpm Link
/// that predates them names none, and its sentences stay that one kind.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct TalkCan {
    pub send: bool,
    pub steps: bool,
    pub when: bool,
    /// Saves to-dos and runs saved ones.
    pub todo: bool,
}

impl TalkCan {
    pub const ALL: TalkCan = TalkCan {
        send: true,
        steps: true,
        when: true,
        todo: true,
    };

    pub fn named(names: &[String]) -> Self {
        let has = |n: &str| names.iter().any(|x| x == n);
        TalkCan {
            send: has("send"),
            steps: has("steps"),
            when: has("when"),
            todo: has("todo"),
        }
    }
}

/// Everything a sentence is matched against.
#[derive(Debug, Clone, Default)]
pub struct TalkContext {
    pub projects: Vec<TalkProject>,
    pub agents: Vec<TalkAgent>,
    pub tabs: Vec<TalkTab>,
    /// Saved to-dos not yet run, when the asker can run them.
    pub todos: Vec<TalkTodo>,
    pub can: TalkCan,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum TalkKind {
    /// A new agent with a task.
    #[default]
    Agent,
    /// A prompt for an agent already open in a tab.
    Send,
    /// Services started, stopped or restarted, and actions run, in order.
    Steps,
    /// A to-do saved for later: `label` is its title, `prompt` the rest.
    Todo,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum TalkPlace {
    Copy,
    Worktree,
    #[default]
    Here,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum TalkWhen {
    #[default]
    Now,
    /// Once the tab's agent finishes the turn it's on.
    Done,
    At,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq)]
pub enum TalkRepeat {
    #[default]
    #[serde(rename = "")]
    Once,
    #[serde(rename = "daily")]
    Daily,
    #[serde(rename = "weekdays")]
    Weekdays,
    #[serde(rename = "weekly")]
    Weekly,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum TalkVerb {
    Start,
    Stop,
    Restart,
    Action,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TalkStep {
    #[serde(rename = "do")]
    pub verb: TalkVerb,
    pub project: String,
    /// Empty for every service the project has.
    #[serde(default)]
    pub services: Vec<String>,
    #[serde(default)]
    pub action: String,
    /// The action's button label.
    #[serde(default)]
    pub label: String,
}

/// What a sentence became (PROTOCOL.md "Talk"). `project` is "" until the
/// owner says which one was meant. `at` is epoch milliseconds when `when` is
/// `at`.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct TalkPlan {
    #[serde(default)]
    pub kind: TalkKind,
    #[serde(default)]
    pub project: String,
    #[serde(rename = "where", default)]
    pub place: TalkPlace,
    #[serde(default)]
    pub agent: String,
    #[serde(default)]
    pub prompt: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub tab: String,
    #[serde(default)]
    pub when: TalkWhen,
    #[serde(default)]
    pub at: i64,
    #[serde(default)]
    pub repeat: TalkRepeat,
    #[serde(default)]
    pub steps: Vec<TalkStep>,
    /// The saved to-do an "agent" plan runs; "" for any other.
    #[serde(default)]
    pub todo: String,
}

pub(crate) fn failed(error: impl Into<String>, unsupported: bool) -> Value {
    json!({ "ok": false, "error": error.into(), "unsupported": unsupported })
}

fn small_model(cli: &str) -> &'static str {
    if cli == "claude" {
        "haiku"
    } else {
        ""
    }
}

pub(crate) fn plan(app: &AppHandle, text: &str, ctx: &TalkContext, gen_id: &str) -> Value {
    let text = text.trim();
    if text.is_empty() {
        return failed("Say or type what to do first.", false);
    }
    if ctx.projects.is_empty() {
        return failed("Add a project to lpm first.", false);
    }
    let now = chrono::Local::now().naive_local();
    let cli = crate::jobs::default_ai_cli();
    let prompt = format!("{}\n\nRequest: {text}", instruction(ctx, now));
    let cwd = std::env::temp_dir();
    let answer = crate::aigen::run_ai(
        app,
        &cli,
        &cwd.to_string_lossy(),
        &prompt,
        crate::aigen::ropts(None, small_model(&cli).into(), String::new(), false, false),
        PROGRESS_EVENT,
        gen_id,
    );
    match answer {
        Ok(raw) => reply::read_reply(&raw, ctx, now),
        Err(error) => failed(error, false),
    }
}

fn names_of(p: &Value, key: &str) -> Vec<Value> {
    p.get(key)
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
}

/// This machine's own projects, with their services and actions, and the
/// agents its window offers: what a phone's sentence is matched against.
pub(crate) fn local_projects(app: &AppHandle) -> (Vec<TalkProject>, Vec<TalkAgent>) {
    let svc = app.state::<crate::services::ServiceState>();
    let projects = crate::config::list_projects(&svc.snapshot())
        .unwrap_or_default()
        .iter()
        .map(|p| TalkProject {
            name: string_of(p, "name"),
            label: string_of(p, "label"),
            parent: string_of(p, "parentName"),
            services: names_of(p, "allServices")
                .iter()
                .map(|s| string_of(s, "name"))
                .filter(|n| !n.is_empty())
                .collect(),
            actions: names_of(p, "actions")
                .iter()
                .map(|a| TalkAction {
                    name: string_of(a, "name"),
                    label: string_of(a, "label"),
                })
                .filter(|a| !a.name.is_empty())
                .collect(),
        })
        .filter(|p| !p.name.is_empty())
        .collect();
    let agents = crate::remote_agents::agent_labels()
        .into_iter()
        .map(|(id, label)| TalkAgent { id, label })
        .collect();
    (projects, agents)
}

/// The saved to-dos a sentence may ask to run (the ones waiting to be done),
/// when the asker can run them.
pub(crate) fn saved_todos(app: &AppHandle, can: TalkCan) -> Vec<TalkTodo> {
    if !can.todo {
        return Vec::new();
    }
    app.state::<crate::todos::TodoStore>()
        .waiting()
        .into_iter()
        .map(|t| TalkTodo {
            id: t.id,
            project: t.project,
            text: t.text,
        })
        .collect()
}

/// The open agent tabs of `projects`, as this machine's window last reported them.
pub(crate) fn open_tabs(app: &AppHandle, projects: &[TalkProject]) -> Vec<TalkTab> {
    let hub = app.state::<crate::remote::RemoteHub>();
    projects
        .iter()
        .flat_map(|p| {
            crate::remote::project_terminals(app, &hub, &p.name)
                .into_iter()
                .filter_map(|t| {
                    let agent = t["cli"].as_str().filter(|c| !c.is_empty())?.to_string();
                    let key = t["tabKey"].as_str().filter(|k| !k.is_empty())?.to_string();
                    let label = t["label"].as_str().unwrap_or_default().to_string();
                    Some(TalkTab {
                        key,
                        project: p.name.clone(),
                        label,
                        agent,
                    })
                })
                .collect::<Vec<_>>()
        })
        .collect()
}

#[tauri::command(async)]
pub fn talk_plan(
    app: AppHandle,
    text: String,
    projects: Vec<TalkProject>,
    agents: Vec<TalkAgent>,
    can: Option<Vec<String>>,
    gen_id: String,
) -> Value {
    let can = can.map(|names| TalkCan::named(&names)).unwrap_or_default();
    let tabs = if can.send {
        open_tabs(&app, &projects)
    } else {
        Vec::new()
    };
    let todos = saved_todos(&app, can);
    let ctx = TalkContext {
        projects,
        agents,
        tabs,
        todos,
        can,
    };
    plan(&app, &text, &ctx, &gen_id)
}
