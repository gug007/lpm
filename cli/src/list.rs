//! `lpm list [--json]` — every project with its running state, service counts,
//! and live agent-status summary. One broken project yml degrades to an error
//! row rather than failing the whole listing.

use crate::config::{self, Ctx};
use crate::config_problem::{self, Problem};
use crate::control;
use crate::error::RunError;
use crate::service::service_status;
use crate::statussock::{self, StatusEntry};
use crate::style::Style;
use crate::sessions;
use crate::util::{print_json, shorten_home};
use crate::work_status::WorkStatus;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashSet};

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
    work_status: Option<WorkStatus>,
    services_running: usize,
    services_total: usize,
    /// The services whose command ended by itself, with its exit code.
    exited: Vec<(String, i32)>,
    /// value -> count, or None when the status socket is unreachable.
    agents: Option<BTreeMap<String, usize>>,
    /// How many of its Running agents sit paused.
    paused: usize,
    /// Why its config can't be read, in the parser's words.
    error: Option<String>,
    /// The file that is wrong. A repo's or a template's leaves the project
    /// readable, without what that file has.
    problem: Option<Problem>,
}

/// Tally agent-status entries by their value (e.g. {"Running":2,"Waiting":1}).
fn count_by_value(entries: &[StatusEntry]) -> BTreeMap<String, usize> {
    let mut counts = BTreeMap::new();
    for e in entries {
        *counts.entry(e.value.clone()).or_insert(0) += 1;
    }
    counts
}

pub fn run(ctx: &Ctx, archived: bool, as_json: bool) -> Result<(), RunError> {
    let running = sessions::running_sessions();
    let blocked = running.is_empty() && sessions::blocked();
    let mut rows = collect_rows(ctx, &running);
    if archived {
        rows.retain(|row| row.archived);
    }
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
        let style = crate::term::stdout_style();
        if archived {
            print!("{}", render_archived(&style, &rows));
        } else {
            print!("{}", render_human(&style, &rows));
        }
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
                let codes = sessions::exit_codes(&panes);
                let exited = p
                    .services
                    .iter()
                    .filter_map(|s| Some((s.name.clone(), *codes.get(&s.name)?)))
                    .collect();
                let problem = config_problem::find(ctx, name, crate::project::local_root(&p));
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
                    work_status: p.work_status,
                    services_running,
                    services_total,
                    exited,
                    agents,
                    paused,
                    error: None,
                    problem,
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
                work_status: None,
                services_running: 0,
                services_total: 0,
                exited: Vec::new(),
                agents: None,
                paused: 0,
                problem: Some(config_problem::behind(ctx, name, &e)),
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
                "workStatus": r.work_status.as_ref().map(WorkStatus::json),
                "servicesRunning": r.services_running,
                "servicesTotal": r.services_total,
                "exited": r
                    .exited
                    .iter()
                    .map(|(service, code)| json!({ "service": service, "exitCode": code }))
                    .collect::<Vec<_>>(),
                "agents": agents,
                "agentsPaused": r.agents.as_ref().map(|_| r.paused),
                "error": r.error,
                "configError": r.problem.as_ref().map(Problem::json),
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

/// How many crashed services a row names before it counts the rest.
const NAMED: usize = 2;

/// "worker exited (1)", as `lpm project` puts it.
fn exited_summary(exited: &[(String, i32)]) -> String {
    let mut parts: Vec<String> = exited
        .iter()
        .take(NAMED)
        .map(|(service, code)| format!("{service} {}", sessions::exit_text(Some(*code))))
        .collect();
    if exited.len() > NAMED {
        parts.push(format!("{} more exited", exited.len() - NAMED));
    }
    parts.join(", ")
}

/// Every project but the archived ones, which the app's lists leave out too.
fn render_human(s: &Style, rows: &[Row]) -> String {
    if rows.is_empty() {
        return format!("{}\n", s.dim("no projects found in ~/.lpm/projects"));
    }
    let (archived, active): (Vec<&Row>, Vec<&Row>) = rows.iter().partition(|row| row.archived);
    let mut o: String = active.iter().map(|row| render_row(s, row)).collect();
    let left_out = match archived.len() {
        0 => return o,
        1 => "1 archived project not shown. lpm list --archived shows it.".to_string(),
        n => format!("{n} archived projects not shown. lpm list --archived shows them."),
    };
    if !active.is_empty() {
        o.push('\n');
    }
    o.push_str(&format!("{}\n", s.dim(&left_out)));
    o
}

fn render_archived(s: &Style, rows: &[Row]) -> String {
    if rows.is_empty() {
        return format!("{}\n", s.dim("no archived projects"));
    }
    rows.iter().map(|row| render_row(s, row)).collect()
}

fn render_row(s: &Style, r: &Row) -> String {
    let under = |text: String| format!("     {text}\n");
    let mut parts = vec![
        if r.running {
            s.green("●")
        } else {
            s.dim("○")
        },
        s.bold(&r.name),
    ];
    if let Some(problem) = r.problem.as_ref().filter(|_| r.error.is_some()) {
        parts.push(problem.shown(s));
        return format!("{}\n{}", parts.join("  "), under(s.dim(&problem.file())));
    }
    if !r.label.is_empty() && r.label != r.name {
        parts.push(s.dim(&r.label));
    }
    parts.extend(r.work_status.as_ref().map(|status| status.shown(s)));
    if r.services_total > 0 {
        parts.push(format!(
            "{}/{} services",
            r.services_running, r.services_total
        ));
    }
    if !r.exited.is_empty() {
        parts.push(s.red(&exited_summary(&r.exited)));
    }
    if let Some(agents) = r.agents.as_ref().filter(|agents| !agents.is_empty()) {
        parts.push(format!("agents: {}", agent_summary(agents, r.paused)));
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
    let mut o = format!("{}\n", parts.join("  "));
    if let Some(note) = r.work_status.as_ref().and_then(WorkStatus::note) {
        o.push_str(&under(note));
    }
    if let Some(problem) = &r.problem {
        o.push_str(&under(problem.shown(s)));
        o.push_str(&under(s.dim(&problem.file())));
    }
    o
}

#[cfg(test)]
#[path = "list_tests.rs"]
mod tests;
