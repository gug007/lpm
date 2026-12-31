//! The Talk button's planner: one spoken or typed sentence becomes a plan the
//! owner approves before anything runs. The AI CLI only sorts the sentence
//! into answers; every answer is checked here against what this machine has.
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

mod answer;
mod check;
mod current;
mod gather;
mod instruction;
#[cfg(test)]
mod kinds_tests;
mod reply;
mod steps;
#[cfg(test)]
mod tests;
#[cfg(target_os = "macos")]
mod vocabulary;

pub(crate) use check::checked;
pub(crate) use gather::{local_projects, offered_agents, open_tabs, saved_todos};
use instruction::instruction;
pub(crate) use reply::place_of;
#[cfg(test)]
pub(crate) use reply::read_reply;
#[cfg(target_os = "macos")]
pub(crate) use vocabulary::vocabulary_for;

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
    /// The command it runs, as the config has it: shown on the plan, never told
    /// to the AI CLI.
    #[serde(default)]
    pub cmd: String,
    /// It opens a page in place of running a command.
    #[serde(default)]
    pub page: bool,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct TalkAgent {
    pub id: String,
    #[serde(default)]
    pub label: String,
    /// The models the agent's CLI offers, as a New Tab sheet lists them.
    #[serde(default)]
    pub models: Vec<TalkModel>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct TalkModel {
    pub value: String,
    #[serde(default)]
    pub label: String,
    /// The effort levels this model takes; "" is the CLI's default.
    #[serde(default)]
    pub efforts: Vec<TalkOption>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct TalkOption {
    pub value: String,
    #[serde(default)]
    pub label: String,
}

/// What the asker has on screen: "here" and "this agent" mean these.
#[derive(Debug, Clone, Default, Deserialize, PartialEq)]
pub struct TalkFocus {
    #[serde(default)]
    pub project: String,
    /// The focused agent tab's key.
    #[serde(default)]
    pub tab: String,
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
    /// The terminal it runs in on this machine, for what its agent is doing.
    #[serde(skip)]
    pub terminal: String,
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
        Self::title_of(&self.text)
    }

    /// A to-do's title: the first line of its text.
    pub fn title_of(text: &str) -> &str {
        text.lines().next().unwrap_or_default().trim()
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
    /// Several plans from one sentence, run in order.
    pub parts: bool,
    /// Answers a question about what's going on, with nothing to approve.
    pub answer: bool,
    /// Shows and runs a new agent's model and effort level.
    pub model: bool,
    /// Shows and saves the day a to-do comes up.
    pub day: bool,
}

impl TalkCan {
    /// Whether the open agent tabs are listed: to send to one or say what it's doing.
    pub fn wants_tabs(self) -> bool {
        self.send || self.answer
    }

    pub const ALL: TalkCan = TalkCan {
        send: true,
        steps: true,
        when: true,
        todo: true,
        parts: true,
        answer: true,
        model: true,
        day: true,
    };

    pub fn named(names: &[String]) -> Self {
        let has = |n: &str| names.iter().any(|x| x == n);
        TalkCan {
            send: has("send"),
            steps: has("steps"),
            when: has("when"),
            todo: has("todo"),
            parts: has("parts"),
            answer: has("answer"),
            model: has("model"),
            day: has("day"),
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
    pub focus: TalkFocus,
    /// The plan the sentence changes, when it answers one already shown.
    pub current: Option<TalkPlan>,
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
    /// Two or more of the others, in `parts`, run in order.
    Parts,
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
    /// What the action does, as `TalkAction` has it.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub cmd: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub page: bool,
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
    /// A new agent's model and effort level; "" is the CLI's default.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub model: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub effort: String,
    /// The day a to-do comes up (YYYY-MM-DD); "" for any day.
    #[serde(rename = "nextOn", default, skip_serializing_if = "String::is_empty")]
    pub next_on: String,
    /// A "parts" plan's plans, in the order they run.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub parts: Vec<TalkPlan>,
    /// A part's projects to pick from while its `project` is "" (a plan of
    /// one says them in the reply's own `candidates`).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub candidates: Vec<String>,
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
        Ok(raw) => {
            let reply = reply::read_reply(&raw, ctx, now);
            match reply.get("question") {
                Some(question) => answer::answer(app, ctx, question),
                None => reply,
            }
        }
        Err(error) => failed(error, false),
    }
}

#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub fn talk_plan(
    app: AppHandle,
    text: String,
    projects: Vec<TalkProject>,
    agents: Vec<TalkAgent>,
    can: Option<Vec<String>>,
    gen_id: String,
    focus: Option<TalkFocus>,
    current: Option<TalkPlan>,
) -> Value {
    let can = can.map(|names| TalkCan::named(&names)).unwrap_or_default();
    let tabs = if can.wants_tabs() {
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
        focus: focus.unwrap_or_default(),
        current,
    };
    plan(&app, &text, &ctx, &gen_id)
}
