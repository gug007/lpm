//! `lpm list [--json]` — every project with its running state, service counts,
//! and live agent-status summary. One broken project yml degrades to an error
//! row rather than failing the whole listing.

use crate::config::{self, Ctx};
use crate::control;
use crate::error::RunError;
use crate::service::service_status;
use crate::statussock::{self, StatusEntry};
use crate::style::Style;
use crate::sessions;
use crate::util::{print_json, shorten_home};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet};
use std::io::IsTerminal;

struct Row {
    name: String,
    label: String,
    root: String,
    is_remote: bool,
    parent_name: String,
    worktree: bool,
    // Out of the app's lists (or a copy of a project that is).
    archived: bool,
    running: bool,
    services_running: usize,
    services_total: usize,
    /// value -> count, or None when the status socket is unreachable.
    agents: Option<BTreeMap<String, usize>>,
    /// How many of its Running agents sit paused.
    paused: usize,
    error: Option<String>,
}

/// Tally agent-status entries by their value (e.g. {"Running":2,"Waiting":1}).
fn count_by_value(entries: &[StatusEntry]) -> BTreeMap<String, usize> {
    let mut counts = BTreeMap::new();
    for e in entries {
        *counts.entry(e.value.clone()).or_insert(0) += 1;
    }
    counts
}

pub fn run(ctx: &Ctx, as_json: bool) -> Result<(), RunError> {
    let running = sessions::running_sessions();
    let blocked = running.is_empty() && sessions::blocked();
    let rows = collect_rows(ctx, &running);
    if blocked {
        eprintln!("lpm: {}", control::BLOCKED);
    }
    if as_json {
        let mut list = render_json(&rows);
        if blocked {
            list["blocked"] = json!(true);
        }
        print_json(&list);
    } else {
        let style = Style {
            on: std::io::stdout().is_terminal(),
        };
        print!("{}", render_human(&style, &rows));
    }
    Ok(())
}

fn collect_rows(ctx: &Ctx, sessions: &HashSet<String>) -> Vec<Row> {
    let names = config::project_names(ctx);
    let archived = crate::archive::archived(ctx);
    let mut rows = Vec::with_capacity(names.len());
    for name in &names {
        match config::resolve_project(ctx, name) {
            Ok(p) => {
                let running = sessions.contains(&p.session);
                let services_total = p.services.len();
                let panes = if running {
                    sessions::list_panes_brief(&p.session)
                } else {
                    Vec::new()
                };
                let ended = sessions::ended_services(&panes);
                let started = sessions::started_services(&panes);
                let services_running = p
                    .services
                    .iter()
                    .filter(|s| {
                        let started = sessions::started(started.as_ref(), &s.name);
                        !ended.contains(&s.name) && service_status(s.port, running, started).running
                    })
                    .count();
                let entries = statussock::list_status(&ctx.socket_path(), name);
                let paused = entries.iter().flatten().filter(|e| e.paused()).count();
                let agents = entries.map(|entries| count_by_value(&entries));
                rows.push(Row {
                    name: name.clone(),
                    label: p.label,
                    root: p.display_root,
                    is_remote: p.is_remote,
                    archived: archived.contains(name) || archived.contains(&p.parent_name),
                    parent_name: p.parent_name,
                    worktree: p.worktree,
                    running,
                    services_running,
                    services_total,
                    agents,
                    paused,
                    error: None,
                });
            }
            Err(e) => rows.push(Row {
                name: name.clone(),
                label: String::new(),
                root: String::new(),
                is_remote: false,
                parent_name: String::new(),
                worktree: false,
                archived: archived.contains(name),
                running: false,
                services_running: 0,
                services_total: 0,
                agents: None,
                paused: 0,
                error: Some(e),
            }),
        }
    }
    rows
}

fn render_json(rows: &[Row]) -> Value {
    let projects: Vec<Value> = rows
        .iter()
        .map(|r| {
            let agents = match &r.agents {
                Some(m) => json!(m),
                None => Value::Null,
            };
            json!({
                "name": r.name,
                "label": r.label,
                "root": r.root,
                "isRemote": r.is_remote,
                "parentName": r.parent_name,
                "worktree": r.worktree,
                "archived": r.archived,
                "running": r.running,
                "servicesRunning": r.services_running,
                "servicesTotal": r.services_total,
                "agents": agents,
                "agentsPaused": r.agents.as_ref().map(|_| r.paused),
                "error": r.error,
            })
        })
        .collect();
    json!({ "projects": projects })
}

/// Paused agents are counted apart from the ones at work, as `status` shows them.
fn agent_summary(agents: &BTreeMap<String, usize>, paused: usize) -> String {
    let mut shown = agents.clone();
    if let Some(running) = shown.get_mut("Running").filter(|_| paused > 0) {
        *running -= paused;
        shown.insert("Paused".into(), paused);
    }
    shown
        .iter()
        .filter(|(_, n)| **n > 0)
        .map(|(value, n)| format!("{n} {}", value.to_lowercase()))
        .collect::<Vec<_>>()
        .join(", ")
}

fn render_human(s: &Style, rows: &[Row]) -> String {
    if rows.is_empty() {
        return format!("{}\n", s.dim("no projects found in ~/.lpm/projects"));
    }
    let mut o = String::new();
    for r in rows {
        if r.error.is_some() {
            o.push_str(&format!(
                "{} {}  {}\n",
                s.dim("○"),
                s.bold(&r.name),
                s.dim("(config error)")
            ));
            continue;
        }
        let mut parts = vec![
            if r.running {
                s.green("●")
            } else {
                s.dim("○")
            },
            s.bold(&r.name),
        ];
        if !r.label.is_empty() && r.label != r.name {
            parts.push(s.dim(&r.label));
        }
        if r.services_total > 0 {
            parts.push(format!(
                "{}/{} services",
                r.services_running, r.services_total
            ));
        }
        if let Some(agents) = &r.agents {
            if !agents.is_empty() {
                parts.push(format!("agents: {}", agent_summary(agents, r.paused)));
            }
        }
        if r.is_remote {
            parts.push(s.dim("remote"));
        }
        if r.worktree {
            parts.push(s.dim("worktree"));
        }
        if r.archived {
            parts.push(s.dim("archived"));
        }
        if !r.root.is_empty() {
            parts.push(s.dim(&shorten_home(&r.root)));
        }
        o.push_str(&format!("{}\n", parts.join("  ")));
    }
    o
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(value: &str) -> StatusEntry {
        StatusEntry {
            key: "pane".into(),
            value: value.into(),
            icon: String::new(),
            color: String::new(),
            priority: 0,
            timestamp: 0,
            agent_pid: 0,
            pane_id: String::new(),
            paused_at: 0,
            shells: Vec::new(),
        }
    }

    #[test]
    fn counts_statuses_by_value() {
        let entries = [entry("Running"), entry("Waiting"), entry("Running")];
        let counts = count_by_value(&entries);
        assert_eq!(counts.get("Running"), Some(&2));
        assert_eq!(counts.get("Waiting"), Some(&1));
        assert_eq!(counts.get("Done"), None);
    }

    #[test]
    fn agent_summary_is_compact_and_sorted() {
        let counts = count_by_value(&[entry("Waiting"), entry("Running"), entry("Running")]);
        assert_eq!(agent_summary(&counts, 0), "2 running, 1 waiting");
        assert_eq!(agent_summary(&counts, 1), "1 paused, 1 running, 1 waiting");
        assert_eq!(agent_summary(&counts, 2), "2 paused, 1 waiting");
    }

    #[test]
    fn remote_project_row_shows_its_ssh_dir_like_the_app() {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: Some(dir.path().join("none.sock")),
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        std::fs::write(
            ctx.project_path("api"),
            "root: /local/stray\nssh:\n  host: h\n  user: u\n  dir: ~/code/api\nservices:\n  api: run-api\n",
        )
        .unwrap();
        std::fs::write(
            ctx.project_path("web"),
            "root: /srv/web\nservices:\n  web: run-web\n",
        )
        .unwrap();

        std::fs::write(ctx.settings_path(), r#"{"archivedProjects":{"web":1}}"#).unwrap();

        let rows = collect_rows(&ctx, &HashSet::new());
        let json = render_json(&rows);

        assert_eq!(json["projects"][0]["archived"], false);
        assert_eq!(json["projects"][1]["archived"], true);
        assert_eq!(json["projects"][0]["name"], "api");
        assert_eq!(json["projects"][0]["root"], "~/code/api");
        assert_eq!(json["projects"][1]["root"], "/srv/web");
        assert!(render_human(&Style { on: false }, &rows).contains("~/code/api"));
    }
}
