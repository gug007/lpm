//! What a finished to-do's run left, for the to-do's sheet on the phone: where it ran,
//! its agent's last answer and how much it changed, told the way the desktop's card
//! tells it (useTodoResult.ts, todoResult.ts).
use super::RemoteHub;
use crate::agent_last_answer::agent_recent_answers;
use crate::gitlines::FileLines;
use crate::message_history_machines::split_peer_name;
use crate::peerclient::PeerClientHub;
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use crate::todo_run_files::{todo_run_files, RunFiles};
use crate::todos::TodoStore;
use crate::todos_model::{Todo, GONE};
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::time::Duration;
use tauri::Manager;

/// The phone may send `todoResult`.
pub(super) const FEATURE: &str = "todoResult";

/// Its chat can have gone on to other things since.
const LOOK_BACK: usize = 50;
/// The transcript's clock may run a little ahead of lpm's.
const AHEAD_MS: i64 = 5000;
const PEER_WAIT: Duration = Duration::from_secs(8);

pub(super) fn handle(hub: &RemoteHub, app: &AppHandle, out: &SyncSender<String>, v: &Value) {
    let (hub, app, out) = (hub.clone(), app.clone(), out.clone());
    let id = v["id"].as_str().unwrap_or_default().to_string();
    std::thread::spawn(move || {
        let mut reply = match app.state::<TodoStore>().find(&id) {
            Some(todo) => result(&hub, &app, &todo),
            None => json!({ "ok": false, "error": GONE }),
        };
        reply["t"] = json!("todoResult");
        reply["id"] = json!(id);
        let _ = out.try_send(reply.to_string());
    });
}

fn result(hub: &RemoteHub, app: &AppHandle, todo: &Todo) -> Value {
    let (project, terminal) = ran_in(todo);
    let afar = split_peer_name(project);
    if afar.is_none() && crate::config::project_root(project).is_err() {
        return json!({ "ok": true, "project": "", "tab": "" });
    }
    let session = AgentSession::of_key(&todo.session).or_else(|| hub.agent_session(terminal));
    let given = session.map(|s| match afar {
        Some((slug, raw)) => answers_afar(app, slug, raw, &s),
        None => answers(project, &s),
    });
    let mut reply = json!({
        "ok": true,
        "project": project,
        "tab": tab_now(hub, project, terminal, &todo.session),
    });
    if let Some(answer) = answer_of_run(given.unwrap_or_default(), todo.ended_at) {
        reply["answer"] = json!(answer);
    }
    if let Some(root) = crate::config::local_root(project).filter(|_| afar.is_none()) {
        reply["changes"] = changes(app, root, terminal, todo);
    }
    reply
}

/// The project its tab opened in, a copy's for a run in one, and the tab.
fn ran_in(todo: &Todo) -> (&str, &str) {
    todo.tab
        .rsplit_once('|')
        .filter(|(project, _)| !project.is_empty())
        .unwrap_or((&todo.project, ""))
}

/// The open tab its agent is in: the one it ran in, or the one its chat was brought
/// back in. A project whose tabs aren't open here yet opens them when it's asked to.
fn tab_now(hub: &RemoteHub, project: &str, terminal: &str, session: &str) -> String {
    let tree = hub.inner.tree_ids.lock().unwrap().get(project).cloned();
    let Some(open) = tree else {
        return terminal.to_string();
    };
    if open.iter().any(|id| id == terminal) {
        return terminal.to_string();
    }
    let chat = session.split_once('/').map_or("", |(_, id)| id);
    super::open_agent_sessions(hub, project)
        .remove(chat)
        .unwrap_or_default()
}

type Given = Vec<(String, Option<i64>)>;

fn answers(project: &str, session: &AgentSession) -> Given {
    agent_recent_answers(
        project.to_string(),
        session.provider.clone(),
        session.session_id.clone(),
        LOOK_BACK,
    )
    .unwrap_or_default()
    .into_iter()
    .map(|answer| (answer.text, answer.at))
    .collect()
}

fn answers_afar(app: &AppHandle, slug: &str, project: &str, session: &AgentSession) -> Given {
    let args = json!({
        "projectName": project, "provider": session.provider,
        "sessionId": session.session_id, "limit": LOOK_BACK,
    });
    let given = app
        .try_state::<PeerClientHub>()
        .and_then(|hub| {
            hub.invoke_within(slug, "agent_recent_answers", args, PEER_WAIT)
                .ok()
        })
        .unwrap_or_default();
    given
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|a| Some((a["text"].as_str()?.to_string(), a["at"].as_i64())))
        .collect()
}

/// The last of a chat's answers, newest first, that a run ending at `ended_at` gave.
fn answer_of_run(given: Given, ended_at: i64) -> Option<String> {
    given
        .into_iter()
        .find(|(_, at)| ended_at == 0 || at.is_none_or(|at| at <= ended_at + AHEAD_MS))
        .map(|(text, _)| text)
        .filter(|text| !text.trim().is_empty())
}

fn changes(app: &AppHandle, root: String, terminal: &str, todo: &Todo) -> Value {
    if crate::agent_checkpoint::repo_of(&root).is_none() {
        return Value::Null;
    }
    let since = match todo.began_at {
        0 => todo.run_at,
        began => began,
    };
    let until = match todo.ended_at {
        0 => chrono::Utc::now().timestamp_millis(),
        ended => ended,
    };
    let run = todo_run_files(
        app.clone(),
        root.clone(),
        todo.session.clone(),
        terminal.to_string(),
        since,
        until,
    );
    counted(
        crate::gitlines::git_file_line_counts(root),
        run.ok().flatten(),
    )
}

/// The run's own files, or every uncommitted one when lpm can't tell the two.
fn counted(uncommitted: Vec<FileLines>, run: Option<RunFiles>) -> Value {
    let open = !uncommitted.is_empty();
    let told = run.is_some();
    let own = run.map_or(uncommitted, |run| run.files);
    json!({
        "files": own.len(),
        "added": own.iter().map(|f| f.added).sum::<u64>(),
        "removed": own.iter().map(|f| f.removed).sum::<u64>(),
        "run": told,
        "uncommitted": open,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn todo(tab: &str) -> Todo {
        let mut todo = crate::todos_model::new_todo("a".into(), "shop", "Fix it", 1).unwrap();
        todo.tab = tab.into();
        todo
    }

    #[test]
    fn a_run_in_a_copy_is_told_from_the_copy() {
        assert_eq!(ran_in(&todo("shop-copy|shop-copy-2")), ("shop-copy", "shop-copy-2"));
        assert_eq!(ran_in(&todo("")), ("shop", ""));
    }

    #[test]
    fn the_answer_is_the_runs_last_not_a_later_ones() {
        let given = || {
            vec![
                ("Later".to_string(), Some(90_000)),
                ("Its own".to_string(), Some(12_000)),
                ("Earlier".to_string(), Some(5_000)),
            ]
        };
        assert_eq!(answer_of_run(given(), 10_000).as_deref(), Some("Its own"));
        assert_eq!(answer_of_run(given(), 0).as_deref(), Some("Later"));
        assert_eq!(answer_of_run(vec![(" ".into(), None)], 10_000), None);
    }

    #[test]
    fn only_the_runs_files_count_once_lpm_can_tell() {
        let file = |path: &str, added, removed| FileLines {
            path: path.into(),
            added,
            removed,
        };
        let uncommitted = || vec![file("a.ts", 30, 4), file("b.ts", 8, 0), file("old.ts", 5, 5)];
        let run = RunFiles {
            files: vec![file("a.ts", 30, 4), file("b.ts", 8, 0)],
            before: vec!["old.ts".into()],
        };
        assert_eq!(
            counted(uncommitted(), Some(run)),
            json!({ "files": 2, "added": 38, "removed": 4, "run": true, "uncommitted": true })
        );
        assert_eq!(
            counted(uncommitted(), None),
            json!({ "files": 3, "added": 43, "removed": 9, "run": false, "uncommitted": true })
        );
        assert_eq!(counted(Vec::new(), None)["uncommitted"], false);
    }
}
