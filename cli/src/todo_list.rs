//! The to-dos as `lpm todo` lists them: the To-dos page's sections, in its order.

use crate::error::RunError;
use crate::style::Style;
use crate::util::{now_millis, relative};
use serde_json::{json, Value};
use std::io::IsTerminal;

/// How many waiting to-dos are up next, as on the To-dos page.
const UP_NEXT: usize = 3;

const MONTHS: [&str; 12] = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

pub enum Scope {
    All,
    /// "" is the Inbox.
    Project(String),
}

#[derive(Debug)]
pub struct Todo {
    pub id: String,
    pub project: String,
    pub text: String,
    status: String,
    agent: String,
    /// The tab it runs in, or waits in to be sent; "" for none.
    pub tab: String,
    /// The day it waits for, "YYYY-MM-DD", or "" for any day.
    next_on: String,
    /// The day it moved to the top, its own having come.
    came_up: String,
    created_at: i64,
    pub updated_at: i64,
    pub run_at: i64,
    done_at: i64,
    rank: i64,
    /// Running, and its agent stopped to ask something.
    asks: bool,
    pub raw: Value,
}

pub struct Section<'a> {
    key: &'static str,
    label: &'static str,
    todos: Vec<&'a Todo>,
}

/// The app's list. `asking` is the ids of the ones whose agent stopped to ask
/// something, which an older app doesn't send.
pub fn read(items: &Value, asking: &Value) -> Vec<Todo> {
    let asking: Vec<&str> = asking
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .collect();
    items
        .as_array()
        .into_iter()
        .flatten()
        .map(|raw| {
            let text = |k: &str| raw[k].as_str().unwrap_or_default().to_string();
            let num = |k: &str| raw[k].as_i64().unwrap_or_default();
            Todo {
                id: text("id"),
                project: text("project"),
                text: text("text"),
                status: text("status"),
                agent: text("agent"),
                tab: text("tab"),
                next_on: text("nextOn"),
                came_up: text("cameUp"),
                created_at: num("createdAt"),
                updated_at: num("updatedAt"),
                run_at: num("runAt"),
                done_at: num("doneAt"),
                rank: num("rank"),
                asks: asking.contains(&text("id").as_str()),
                raw: raw.clone(),
            }
        })
        .collect()
}

impl Todo {
    pub fn title(&self) -> &str {
        self.text.lines().next().unwrap_or_default().trim()
    }

    pub fn short_id(&self) -> &str {
        self.id.get(..8).unwrap_or(&self.id)
    }

    pub fn place(&self) -> &str {
        if self.project.is_empty() {
            "the Inbox"
        } else {
            &self.project
        }
    }

    /// Unsent in an open tab's prompt box (`lpm todo run --tab`).
    fn waits_in_tab(&self) -> bool {
        self.status == "todo" && !self.tab.is_empty()
    }

    fn held(&self) -> bool {
        self.status == "todo" && !self.next_on.is_empty()
    }

    pub fn day_note(&self, today: &str) -> String {
        if self.held() {
            format!(", next on {}", day_label(&self.next_on, today))
        } else if self.status == "todo" && self.came_up == today {
            ", first in Up next today".into()
        } else {
            String::new()
        }
    }

    fn ended(&self) -> &'static str {
        match self.raw["ended"].as_str() {
            Some("stopped") => "stopped",
            Some("error") => "hit a problem",
            _ => "finished",
        }
    }

    fn state(&self, today: &str, now: i64) -> String {
        match self.status.as_str() {
            "review" => format!("{} {}", self.agent, self.ended()),
            "running" if self.asks => format!("{} needs you", self.agent),
            "running" => format!("{} started {}", self.agent, relative(self.run_at, now)),
            "done" => format!("done {}", relative(self.done_at, now)),
            _ if self.waits_in_tab() => "waiting in a tab".into(),
            _ if self.held() => format!("next on {}", day_label(&self.next_on, today)),
            _ if self.came_up == today => "for today".into(),
            _ => format!("added {}", relative(self.created_at, now)),
        }
    }
}

/// "Dec 29", with its year once it's a year or more away.
fn day_label(day: &str, today: &str) -> String {
    let parts: Vec<&str> = day.split('-').collect();
    let [year, month, date] = parts.as_slice() else {
        return day.to_string();
    };
    let name = month
        .parse::<usize>()
        .ok()
        .and_then(|m| MONTHS.get(m.wrapping_sub(1)));
    let Some(name) = name else {
        return day.to_string();
    };
    let date = date.trim_start_matches('0');
    let in_a_year = today
        .split_once('-')
        .and_then(|(y, rest)| Some(format!("{:04}-{rest}", y.parse::<u32>().ok()? + 1)));
    match in_a_year {
        Some(far) if day >= far.as_str() => format!("{name} {date}, {year}"),
        _ => format!("{name} {date}"),
    }
}

/// The to-do an id names, whole or by the start only it has.
pub fn find<'a>(todos: &'a [Todo], id: &str) -> Result<&'a Todo, RunError> {
    let id = id.trim().to_ascii_lowercase();
    let matches: Vec<&Todo> = todos
        .iter()
        .filter(|t| !id.is_empty() && t.id.starts_with(&id))
        .collect();
    match matches.as_slice() {
        [one] => Ok(one),
        [] => Err(RunError::NotFound(format!(
            "no to-do has the id \"{id}\" — `lpm todo list --all --done` shows them"
        ))),
        many => Err(RunError::NotFound(format!(
            "\"{id}\" starts more than one to-do's id: {}",
            many.iter()
                .map(|t| t.id.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        ))),
    }
}

pub fn sections<'a>(todos: &'a [Todo], scope: &Scope, done: bool) -> Vec<Section<'a>> {
    let shown: Vec<&Todo> = todos
        .iter()
        .filter(|t| match scope {
            Scope::All => true,
            Scope::Project(name) => t.project == *name,
        })
        .collect();
    let of = |status: &str, newest: fn(&Todo) -> i64| {
        let mut some: Vec<&Todo> = shown
            .iter()
            .copied()
            .filter(|t| t.status == status)
            .collect();
        some.sort_by_key(|t| std::cmp::Reverse(newest(t)));
        some
    };
    let mut waiting = of("todo", |t| t.created_at);
    waiting.sort_by_key(|t| t.rank);
    let mut next = Vec::new();
    let mut later = Vec::new();
    for todo in waiting {
        if next.len() < UP_NEXT && !todo.held() {
            next.push(todo);
        } else {
            later.push(todo);
        }
    }
    let (asking, running) = of("running", |t| t.updated_at)
        .into_iter()
        .partition(|t| t.asks);
    let section = |key, label, todos| Section { key, label, todos };
    let mut all = vec![
        section("answer", "Needs your answer", asking),
        section(
            "review",
            "Needs your review",
            of("review", |t| t.updated_at),
        ),
        section("running", "Running", running),
        section("upNext", "Up next", next),
        section("later", "Later", later),
    ];
    if done {
        all.push(section("done", "Done", of("done", |t| t.done_at)));
    }
    all.retain(|s| !s.todos.is_empty());
    all
}

pub fn render_json(sections: &[Section], today: &str) -> Value {
    let todos: Vec<Value> = sections
        .iter()
        .flat_map(|s| {
            s.todos.iter().map(|t| {
                let mut row = t.raw.clone();
                row["title"] = json!(t.title());
                row["section"] = json!(s.key);
                row
            })
        })
        .collect();
    json!({ "today": today, "todos": todos })
}

pub fn render_human(sections: &[Section], scope: &Scope, today: &str) -> String {
    let style = Style {
        on: std::io::stdout().is_terminal(),
    };
    if sections.is_empty() {
        return match scope {
            Scope::All => "no to-dos\n".into(),
            Scope::Project(name) if name.is_empty() => "no to-dos in the Inbox\n".into(),
            Scope::Project(name) => {
                format!("no to-dos in {name} — `lpm todo list --all` lists every project's\n")
            }
        };
    }
    let now = now_millis();
    let mut out = String::new();
    for section in sections {
        out.push_str(&style.bold(section.label));
        out.push('\n');
        for todo in &section.todos {
            let project = match scope {
                Scope::All if todo.project.is_empty() => "  [Inbox]".to_string(),
                Scope::All => format!("  [{}]", todo.project),
                Scope::Project(_) => String::new(),
            };
            out.push_str(&format!(
                "  {}  {}{}  {}\n",
                style.cyan(todo.short_id()),
                todo.title(),
                project,
                style.dim(&todo.state(today, now)),
            ));
        }
    }
    out
}

#[cfg(test)]
#[path = "todo_list_tests.rs"]
mod tests;
