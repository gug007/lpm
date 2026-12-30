//! `lpm status [project] [--json]` — live agent status across projects. A `ping`
//! to the app's status socket distinguishes "app not running" from "app running,
//! no active agents", which `list_status` alone cannot.

use crate::config::{self, Ctx};
use crate::control;
use crate::error::{resolve_status_target, RunError};
use crate::statussock::{self, Reach, StatusEntry};
use crate::style::{status_value, Style};
use crate::util::{now_millis, print_json, relative};
use serde_json::{json, Value};
use std::io::IsTerminal;

/// How a Running turn that waits on background shells reads: it is idle until
/// one ends, the user prompts, or the user marks it finished in the app.
const PAUSED: &str = "Paused";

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

    let style = Style {
        on: std::io::stdout().is_terminal(),
    };

    if single && groups[0].1.is_empty() {
        println!("no live status for {}", config::status_group_label(&groups[0].0));
        return Ok(());
    }
    if groups.is_empty() {
        println!("no live status.");
        return Ok(());
    }
    print!("{}", render_human(&style, &groups));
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
                    e.add_pause(&mut status);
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

fn render_human(s: &Style, groups: &[(String, Vec<StatusEntry>)]) -> String {
    let now = now_millis();
    let mut o = String::new();
    for (name, entries) in groups {
        o.push_str(&format!("{}\n", s.bold(config::status_group_label(name))));
        if entries.is_empty() {
            o.push_str(&format!("  {}\n", s.dim("(no active agents)")));
            continue;
        }
        for e in entries {
            let pane = if e.pane_id.is_empty() {
                String::new()
            } else {
                s.dim(&format!("[{}]", e.pane_id))
            };
            let (value, since) = if e.paused() {
                (s.magenta(PAUSED), e.paused_at)
            } else {
                (status_value(s, &e.value), e.timestamp)
            };
            o.push_str(&format!(
                "  {} {}  {}  {}\n",
                value,
                s.bold(&e.key),
                pane,
                s.dim(&relative(since, now)),
            ));
            if e.paused() {
                o.push_str(&format!(
                    "    {}\n",
                    s.dim(&format!("waiting on: {}", e.shells.join(" · ")))
                ));
            }
        }
    }
    o
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(value: &str, paused_at: i64, shells: &[&str]) -> StatusEntry {
        StatusEntry {
            key: "claude_code_s1".into(),
            value: value.into(),
            icon: String::new(),
            color: String::new(),
            priority: 0,
            timestamp: now_millis(),
            agent_pid: 0,
            pane_id: "lpm-1".into(),
            paused_at,
            shells: shells.iter().map(|s| s.to_string()).collect(),
        }
    }

    #[test]
    fn a_turn_waiting_on_shells_reads_as_paused_with_what_it_waits_on() {
        let groups = vec![(
            "web".to_string(),
            vec![entry("Running", now_millis(), &["Run the test suite"])],
        )];
        let out = render_human(&Style { on: false }, &groups);
        assert!(out.contains("  Paused claude_code_s1"), "{out}");
        assert!(out.contains("waiting on: Run the test suite"), "{out}");
        let json = render_json(&groups, &[], None);
        let status = &json["projects"][0]["statuses"][0];
        assert_eq!(status["value"], "Running");
        assert_eq!(status["shells"][0], "Run the test suite");
        assert!(status["pausedAt"].as_i64().unwrap() > 0);
    }

    #[test]
    fn a_working_turn_is_left_as_it_was() {
        let groups = vec![("web".to_string(), vec![entry("Running", 0, &[])])];
        let out = render_human(&Style { on: false }, &groups);
        assert!(out.contains("  Running claude_code_s1"), "{out}");
        assert!(!out.contains("waiting on"));
        let json = render_json(&groups, &[], None);
        assert!(json["projects"][0]["statuses"][0].get("pausedAt").is_none());
    }

    #[test]
    fn says_whether_the_window_is_up_only_when_the_app_does() {
        assert_eq!(render_json(&[], &[], Some(false))["windowReady"], false);
        assert_eq!(render_json(&[], &[], Some(true))["windowReady"], true);
        assert!(render_json(&[], &[], None).get("windowReady").is_none());
    }

    fn names(names: &[&str]) -> Vec<String> {
        names.iter().map(|n| n.to_string()).collect()
    }

    #[test]
    fn a_project_the_app_is_silent_about_hides_no_other() {
        let (groups, unanswered) = gather(names(&["api", "docs", "web"]), |name| {
            (name != "docs").then(|| vec![entry("Running", 0, &[])])
        });
        let shown: Vec<&str> = groups.iter().map(|(name, _)| name.as_str()).collect();
        assert_eq!(shown, ["api", "web"]);
        assert_eq!(unanswered, ["docs"]);
        assert_eq!(
            render_json(&groups, &unanswered, None)["unanswered"],
            json!(["docs"])
        );
        assert!(render_json(&groups, &[], None).get("unanswered").is_none());
    }

    #[test]
    fn an_app_that_answers_nothing_is_soon_left_alone() {
        let mut asked = 0;
        let (groups, unanswered) = gather(names(&["a", "b", "c", "d", "e"]), |_| {
            asked += 1;
            None
        });
        assert_eq!(asked, MAX_UNANSWERED);
        assert!(groups.is_empty());
        assert_eq!(unanswered.len(), 5);
    }
}
