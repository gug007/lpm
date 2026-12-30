//! `todos --request-hex=<JSON>` from `lpm todo`: the to-dos as the To-dos page
//! has them, and the same changes to them. Every answer carries the whole list,
//! so the CLI names what it changed from one reply.

use crate::refusal::Refusal;
use crate::rt::AppHandle;
use crate::todos::TodoStore;
use crate::todos_day::{held, parse_day, text_of, today};
use crate::todos_model::{TodoChange, TodoStatus, GONE};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;
use tauri::Manager;

#[derive(Deserialize, Default)]
#[serde(default)]
struct Ask {
    op: String,
    id: String,
    text: Option<String>,
    project: Option<String>,
    /// A day as typed, such as "dec 29"; "any" for none.
    on: Option<String>,
    done: Option<bool>,
    before: Option<String>,
    after: Option<String>,
    /// Above everything waiting.
    first: bool,
    agent: String,
    #[serde(rename = "where")]
    place: String,
    /// An open agent tab of the to-do's project, by name or id.
    tab: String,
    /// With `tab`: to its agent now, rather than its prompt box.
    send: bool,
}

fn ask_of(args: &[String]) -> Option<Ask> {
    let (_, options) = crate::socketsrv::parse_options(args);
    serde_json::from_str(options.get("request")?).ok()
}

/// Whether a line only lists. An automation run may do no more: a person hands
/// a to-do to an agent later, and would send what the run wrote.
pub fn reads_only(args: &[String]) -> bool {
    ask_of(args).is_some_and(|ask| ask.op == "list")
}

pub fn cmd_todos(args: &[String], app: &AppHandle) -> String {
    let Some(ask) = ask_of(args) else {
        return "ERROR: usage: todos --request-hex=<JSON>".into();
    };
    let store = app.state::<TodoStore>();
    match run(&store, app, ask) {
        Ok(id) => {
            let items = store.snapshot().items;
            let statuses = app.state::<Arc<crate::status::StatusStore>>();
            json!({
                "ok": true,
                "id": id,
                "today": text_of(today()),
                "asking": crate::todos_asking::asking(&statuses, &items),
                "items": items,
            })
        }
        Err(refusal) => refusal.reply(),
    }
    .to_string()
}

/// The id of the to-do it changed, "" for a list.
fn run(store: &TodoStore, app: &AppHandle, ask: Ask) -> Result<String, Refusal> {
    let day = |on: Option<&str>| {
        on.map(|on| parse_day(on, today()).map_err(Refusal::usage))
            .transpose()
    };
    match ask.op.as_str() {
        "list" => Ok(String::new()),
        "add" => {
            let day = day(ask.on.as_deref())?.unwrap_or_default();
            let (project, text) = (
                ask.project.unwrap_or_default(),
                ask.text.unwrap_or_default(),
            );
            Ok(store.add(app, &project, &text, &day)?.id)
        }
        "edit" => {
            let todo = store.find(&ask.id).ok_or(GONE)?;
            let next_on = day(ask.on.as_deref())?;
            if next_on.as_ref().is_some_and(|d| !d.is_empty()) && todo.status != TodoStatus::Todo {
                return Err("Only a to-do still waiting to be done can wait for a day.".into());
            }
            let change = TodoChange {
                project: ask.project,
                text: ask.text,
                status: ask.done.map(|done| match done {
                    true => TodoStatus::Done,
                    false => TodoStatus::Todo,
                }),
                next_on,
                ..TodoChange::default()
            };
            Ok(store.update(app, &ask.id, change)?.id)
        }
        "move" => {
            let todo = store.find(&ask.id).ok_or(GONE)?;
            if todo.status != TodoStatus::Todo {
                return Err(
                    "Only a to-do still waiting to be done has a place in the list.".into(),
                );
            }
            if held(&todo) {
                return Err(format!(
                    "It waits for {}, so it has no place yet. Take its day off first.",
                    todo.next_on
                )
                .into());
            }
            let first = store.waiting().into_iter().find(|t| t.id != todo.id);
            let before = match ask.first {
                true => first.map(|t| t.id),
                false => ask.before,
            };
            store.move_to(app, &ask.id, before.as_deref(), ask.after.as_deref())?;
            Ok(ask.id)
        }
        "remove" => {
            store.remove(app, &ask.id)?;
            Ok(ask.id)
        }
        "run" => {
            let agent = match ask.agent.is_empty() {
                true => crate::talkplan::offered_agents().into_iter().next(),
                false => None,
            };
            let agent = agent.map_or(ask.agent, |a| a.id);
            let v = json!({ "id": ask.id, "agent": agent, "where": ask.place });
            crate::remote::run_todo(app, &v)?;
            Ok(ask.id)
        }
        "runInTab" => {
            let v = json!({ "id": ask.id, "where": "tab", "tab": ask.tab, "send": ask.send });
            crate::remote::run_todo(app, &v)?;
            Ok(ask.id)
        }
        other => Err(format!("\"{other}\" isn't something lpm can do with a to-do.").into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(request: serde_json::Value) -> Vec<String> {
        vec![format!("--request={request}")]
    }

    #[test]
    fn only_a_list_changes_nothing() {
        assert!(reads_only(&line(json!({ "op": "list" }))));
        for op in ["add", "edit", "move", "remove", "run", "runInTab", ""] {
            assert!(!reads_only(&line(json!({ "op": op }))), "{op}");
        }
        assert!(!reads_only(&[]));
    }
}
