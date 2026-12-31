//! `lpm status [project] [--json]` — live agent status across projects. A `ping`
//! to the app's status socket distinguishes "app not running" from "app running,
//! no active agents", which `list_status` alone cannot.

use crate::agent_rows::{self, by_urgency, urgency, Columns};
use crate::config::{self, Ctx};
use crate::control;
use crate::error::{resolve_status_target, RunError};
use crate::statussock::{self, Reach, StatusEntry};
use crate::style::{status_text, Style};
use crate::util::{now_millis, print_json, relative};
use serde_json::{json, Value};

const MAX_UNANSWERED: usize = 3;

pub fn run(ctx: &Ctx, project: Option<&str>, as_json: bool) -> Result<(), RunError> {
    match statussock::reach(&ctx.socket_path(), statussock::REQUEST_TIMEOUT) {
        Reach::Up => {}
        Reach::Silent => return Err(control::app_silent()),
        Reach::Blocked => return Err(control::app_blocked()),
        Reach::Down => {
            if as_json {
                print_json(&json!({ "appReachable": false, "projects": [] }));
            } else {
                println!("lpm app is not running — no live status.");
            }
            return Ok(());
        }
    }

    let window = statussock::window_ready(&ctx.socket_path());
    let single = project.is_some();
    let requested = match project {
        Some(q) => vec![resolve_status_target(ctx, Some(q))?],
        None => {
            let mut names = config::project_names(ctx);
            names.push(config::GLOBAL_TERMINALS.to_string());
            names
        }
    };

    let socket = ctx.socket_path();
    let (mut groups, unanswered) = gather(requested, |name| statussock::list_status(&socket, name));
    if groups.is_empty() {
        return Err(control::app_silent());
    }
    if !single {
        groups.retain(|(_, entries)| !entries.is_empty());
    }

    if as_json {
        print_json(&render_json(&groups, &unanswered, window));
        return Ok(());
    }
    if !unanswered.is_empty() {
        let names: Vec<_> = unanswered
            .iter()
            .map(|name| config::status_group_label(name))
            .collect();
        eprintln!("note: the lpm app didn't answer about {}", names.join(", "));
    }
    if window == Some(false) {
        eprintln!("note: lpm's window isn't running, so no tab can open until lpm brings it back");
    }

    let style = crate::term::stdout_style();

    if single && groups[0].1.is_empty() {
        println!("no live status for {}", config::status_group_label(&groups[0].0));
        return Ok(());
    }
    if groups.is_empty() {
        println!("no live status.");
        return Ok(());
    }
    print!("{}", render_human(&style, &groups, !single));
    Ok(())
}

/// Each of `names` with what `ask` says of it, and the ones it gives no answer
/// about. An app that keeps leaving them out isn't asked about the rest: each
/// one takes seconds.
fn gather(
    names: Vec<String>,
    mut ask: impl FnMut(&str) -> Option<Vec<StatusEntry>>,
) -> (Vec<(String, Vec<StatusEntry>)>, Vec<String>) {
    let mut groups = Vec::new();
    let mut unanswered = Vec::new();
    for name in names {
        let entries = if unanswered.len() < MAX_UNANSWERED {
            ask(&name)
        } else {
            None
        };
        match entries {
            Some(entries) => groups.push((name, entries)),
            None => unanswered.push(name),
        }
    }
    (groups, unanswered)
}

fn render_json(
    groups: &[(String, Vec<StatusEntry>)],
    unanswered: &[String],
    window: Option<bool>,
) -> Value {
    let now = now_millis();
    let projects: Vec<Value> = groups
        .iter()
        .map(|(name, entries)| {
            json!({
                "name": name,
                "statuses": entries.iter().map(|e| {
                    let mut status = json!({
                        "key": e.key,
                        "value": e.value,
                        "icon": e.icon,
                        "color": e.color,
                        "priority": e.priority,
                        "timestamp": e.timestamp,
                        "timestampRelative": relative(e.timestamp, now),
                        "paneID": e.pane_id,
                    });
                    e.add_details(&mut status);
                    status
                }).collect::<Vec<_>>(),
            })
        })
        .collect();
    let mut status = json!({ "appReachable": true, "projects": projects });
    if !unanswered.is_empty() {
        status["unanswered"] = json!(unanswered);
    }
    if let Some(ready) = window {
        status["windowReady"] = json!(ready);
    }
    status
}

fn render_human(s: &Style, groups: &[(String, Vec<StatusEntry>)], counted: bool) -> String {
    let now = now_millis();
    let all = groups.iter().flat_map(|(_, entries)| entries);
    let mut o = match agent_rows::counts(s, all.clone()).filter(|_| counted) {
        Some(counts) => format!("{counts}\n\n"),
        None => String::new(),
    };
    let columns = Columns::of(all);
    let mut groups: Vec<_> = groups.iter().collect();
    groups.sort_by_key(|(_, entries)| entries.iter().map(urgency).min());
    for (name, entries) in groups {
        o.push_str(&format!("{}\n", s.bold(config::status_group_label(name))));
        for e in by_urgency(entries) {
            o.push_str(&columns.row(s, e, now, |value, text| status_text(s, value, text)));
        }
    }
    o
}

#[cfg(test)]
#[path = "status_tests.rs"]
mod tests;
