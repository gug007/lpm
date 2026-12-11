//! `lpm todo`: the to-dos on the app's To-dos page — work written down to hand
//! an agent later. The running app keeps the list, so each change shows there,
//! and on every phone, at once.

use crate::config::{self, Ctx};
use crate::control;
use crate::error::{resolve_or_infer, RunError};
use crate::statussock::hex_encode;
use crate::todo_args::{Command, ListArgs, Place};
use crate::todo_list::{self, Scope, Todo};
use crate::util::{print_json, read_stdin};
use serde_json::{json, Value};
use std::time::{Duration, Instant};

const START_WAIT: Duration = Duration::from_secs(90);

struct Reply {
    raw: Value,
    today: String,
    todos: Vec<Todo>,
}

/// One change, or the list: the app answers every request with all of it.
fn ask(ctx: &Ctx, request: Value) -> Result<Reply, RunError> {
    let line = format!("todos --request-hex={}", hex_encode(&request.to_string()));
    let raw = control::parse_json(&control::send_within(ctx, &line, control::SSH_REPLY)?)?;
    control::agent_ok(&raw, "lpm couldn't change the to-do")?;
    Ok(Reply {
        today: raw["today"].as_str().unwrap_or_default().to_string(),
        todos: todo_list::read(&raw["items"]),
        raw,
    })
}

pub fn run(ctx: &Ctx, command: Command) -> Result<(), RunError> {
    control::require_app(ctx)?;
    match command {
        Command::List(args) => list(ctx, args),
        Command::Show { id, json } => show(ctx, &id, json),
        Command::Add {
            text,
            place,
            on,
            json,
        } => {
            let project = match (&place.project, place.inbox) {
                (None, false) => config::infer_project_name(ctx).unwrap_or_default(),
                _ => project_of(ctx, &place)?.unwrap_or_default(),
            };
            let text = text_of(text)?;
            let reply = ask(
                ctx,
                json!({ "op": "add", "text": text, "project": project, "on": on }),
            )?;
            say(&reply, json, |t| {
                format!(
                    "added {} to {}{}",
                    t.short_id(),
                    t.place(),
                    t.day_note(&reply.today)
                )
            })
        }
        Command::Edit {
            id,
            text,
            place,
            on,
            json,
        } => {
            let project = project_of(ctx, &place)?;
            if text.is_none() && project.is_none() && on.is_none() {
                return Err(RunError::NotFound(
                    "nothing to change: pass --text, -p, --inbox or --on".into(),
                ));
            }
            let text = text.map(text_of).transpose()?;
            let id = find(ctx, &id)?;
            let reply = ask(
                ctx,
                json!({ "op": "edit", "id": id, "text": text, "project": project, "on": on }),
            )?;
            say(&reply, json, |t| {
                format!(
                    "changed {} in {}{}",
                    t.short_id(),
                    t.place(),
                    t.day_note(&reply.today)
                )
            })
        }
        Command::Done { ids, json } => each(
            ctx,
            &ids,
            json,
            "marked done",
            |id| json!({ "op": "edit", "id": id, "done": true }),
        ),
        Command::Reopen { ids, json } => each(
            ctx,
            &ids,
            json,
            "put back",
            |id| json!({ "op": "edit", "id": id, "done": false }),
        ),
        Command::Remove { ids, json } => each(
            ctx,
            &ids,
            json,
            "deleted",
            |id| json!({ "op": "remove", "id": id }),
        ),
        Command::Move { id, to, json } => {
            let todos = ask(ctx, json!({ "op": "list" }))?.todos;
            let of = |id: &Option<String>| {
                id.as_deref()
                    .map(|id| todo_list::find(&todos, id).map(|t| t.id.clone()))
                    .transpose()
            };
            let request = json!({
                "op": "move",
                "id": todo_list::find(&todos, &id)?.id,
                "first": to.first,
                "before": of(&to.before)?,
                "after": of(&to.after)?,
            });
            let reply = ask(ctx, request)?;
            say(&reply, json, |t| format!("moved {}", t.short_id()))
        }
        Command::Run {
            id,
            agent,
            duplicate,
            worktree,
            json,
        } => {
            let place = match (duplicate, worktree) {
                (true, _) => "copy",
                (_, true) => "worktree",
                _ => "here",
            };
            let todos = ask(ctx, json!({ "op": "list" }))?.todos;
            let todo = todo_list::find(&todos, &id)?;
            ask(
                ctx,
                json!({ "op": "run", "id": todo.id, "agent": agent.unwrap_or_default(), "where": place }),
            )?;
            let reply = started(ctx, todo)?;
            say(&reply, json, |t| {
                format!("started {} in {}", t.short_id(), t.place())
            })
        }
    }
}

fn list(ctx: &Ctx, args: ListArgs) -> Result<(), RunError> {
    let reply = ask(ctx, json!({ "op": "list" }))?;
    let scope = match &args.project {
        _ if args.all => Scope::All,
        _ if args.inbox => Scope::Project(String::new()),
        // A paired computer's project has no config here, but can have to-dos.
        Some(name) if reply.todos.iter().any(|t| t.project == *name) => {
            Scope::Project(name.clone())
        }
        Some(name) => Scope::Project(resolve_or_infer(ctx, Some(name))?),
        None => config::infer_project_name(ctx).map_or(Scope::All, Scope::Project),
    };
    let sections = todo_list::sections(&reply.todos, &scope, args.done);
    if args.json {
        print_json(&todo_list::render_json(&sections, &reply.today));
    } else {
        print!(
            "{}",
            todo_list::render_human(&sections, &scope, &reply.today)
        );
    }
    Ok(())
}

fn show(ctx: &Ctx, id: &str, as_json: bool) -> Result<(), RunError> {
    let reply = ask(ctx, json!({ "op": "list" }))?;
    let todo = todo_list::find(&reply.todos, id)?;
    if as_json {
        print_json(&todo.raw);
    } else {
        println!("{}", todo.text);
    }
    Ok(())
}

fn find(ctx: &Ctx, id: &str) -> Result<String, RunError> {
    let todos = ask(ctx, json!({ "op": "list" }))?.todos;
    Ok(todo_list::find(&todos, id)?.id.clone())
}

/// The list once `todo` has an agent on it: the app's window opens the tab, and
/// makes the duplicate or worktree first, after it has answered the request.
fn started(ctx: &Ctx, todo: &Todo) -> Result<Reply, RunError> {
    let deadline = Instant::now() + START_WAIT;
    loop {
        let mut reply = ask(ctx, json!({ "op": "list" }))?;
        let now = reply.todos.iter().find(|t| t.id == todo.id);
        if now.is_some_and(|t| t.run_at > todo.run_at) {
            reply.raw["id"] = json!(todo.id);
            return Ok(reply);
        }
        if Instant::now() >= deadline {
            return Err(RunError::Internal(format!(
                "no agent has started on {} yet — the lpm window says why",
                todo.short_id()
            )));
        }
        std::thread::sleep(Duration::from_millis(500));
    }
}

/// The project asked for, "" for the Inbox, or None when neither was.
fn project_of(ctx: &Ctx, place: &Place) -> Result<Option<String>, RunError> {
    if place.inbox {
        return Ok(Some(String::new()));
    }
    place
        .project
        .as_deref()
        .map(|name| resolve_or_infer(ctx, Some(name)))
        .transpose()
}

fn text_of(text: String) -> Result<String, RunError> {
    match text.as_str() {
        "-" => read_stdin(),
        _ => Ok(text),
    }
}

/// Prints the to-do a change was made to.
fn say(reply: &Reply, as_json: bool, line: impl Fn(&Todo) -> String) -> Result<(), RunError> {
    let id = reply.raw["id"].as_str().unwrap_or_default();
    let Some(todo) = reply.todos.iter().find(|t| t.id == id) else {
        return Err(RunError::Internal("that to-do is gone".into()));
    };
    if as_json {
        print_json(&todo.raw);
    } else {
        println!("{}", line(todo));
    }
    Ok(())
}

/// The same change to each of `ids`, all found before the first is changed.
fn each(
    ctx: &Ctx,
    ids: &[String],
    as_json: bool,
    did: &str,
    request: impl Fn(&str) -> Value,
) -> Result<(), RunError> {
    let todos = ask(ctx, json!({ "op": "list" }))?.todos;
    let found = ids
        .iter()
        .map(|id| todo_list::find(&todos, id))
        .collect::<Result<Vec<_>, _>>()?;
    let mut changed: Vec<&str> = Vec::new();
    for todo in found {
        if changed.contains(&todo.id.as_str()) {
            continue;
        }
        ask(ctx, request(&todo.id))?;
        changed.push(&todo.id);
        if !as_json {
            println!("{did}: {} {}", todo.short_id(), todo.title());
        }
    }
    if as_json {
        print_json(&json!({ "ok": true, "ids": changed }));
    }
    Ok(())
}
