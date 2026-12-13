//! `lpm focus [tab] [-p project] [--no-raise] [--json]` — put a terminal tab on
//! screen through the running app, as the phone's Show on <computer> does.
//! `tab` is its id, as `lpm run` and `lpm status` print it, or its name in the
//! tab strip, as for `lpm close`. With no tab it picks the one that most needs
//! you: the longest-Waiting agent, else one in Error, else the most recent
//! status, in the project given or across every project.
//! `--no-raise` switches the tab without showing or focusing the window.

use crate::config::{self, Ctx};
use crate::control;
use crate::error::{resolve_status_target, RunError};
use crate::statussock::{self, hex_encode, StatusEntry};
use crate::util::print_json;
use serde::Deserialize;
use serde_json::{json, Value};

pub struct Args<'a> {
    pub tab: Option<&'a str>,
    pub project: Option<&'a str>,
    pub no_raise: bool,
    pub json: bool,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Reply {
    ok: bool,
    result: String,
    name: String,
    project: String,
    tabs: Vec<Tab>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Tab {
    tab: String,
    name: String,
}

pub fn run(ctx: &Ctx, args: &Args) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let wanted = args.tab.map(str::trim).filter(|t| !t.is_empty());
    let (tab, project, named) = match wanted {
        Some(tab) => {
            // A tab's id says which project it is in, so it is found from anywhere.
            let project = match resolve_status_target(ctx, args.project) {
                Err(e) if args.project.is_some() => return Err(e),
                found => found.unwrap_or_default(),
            };
            (tab.to_string(), project, args.project.is_some())
        }
        None => {
            let (project, pane) = neediest(ctx, args.project)?;
            (pane, project, true)
        }
    };
    let request =
        json!({ "tab": tab, "project": project, "named": named, "noRaise": args.no_raise });
    let line = format!(
        "reveal_terminal --request-hex={}",
        hex_encode(&request.to_string())
    );
    let reply = control::parse_json(&control::send_within(ctx, &line, control::SSH_REPLY)?)?;
    let said: Reply = serde_json::from_value(reply.clone()).unwrap_or_default();
    if said.ok {
        if args.json {
            print_json(&reply);
        } else {
            let verb = if args.no_raise {
                "switched to"
            } else {
                "showed"
            };
            println!(
                "{verb} {:?} in {}",
                said.name,
                config::status_group_label(&said.project)
            );
        }
        return Ok(());
    }
    let error = refusal(&said, &tab);
    if args.json {
        print_json(&with_error(reply, error.message()));
    }
    Err(error)
}

/// The tab that needs you most: in `project`, or across every project.
fn neediest(ctx: &Ctx, project: Option<&str>) -> Result<(String, String), RunError> {
    let names = match project {
        Some(_) => vec![resolve_status_target(ctx, project)?],
        None => {
            let mut names = config::project_names(ctx);
            names.push(config::GLOBAL_TERMINALS.to_string());
            names
        }
    };
    let all: Vec<(String, Vec<StatusEntry>)> = names
        .into_iter()
        .map(|n| {
            let e = statussock::list_status(&ctx.socket_path(), &n).unwrap_or_default();
            (n, e)
        })
        .collect();
    let flat = all
        .iter()
        .flat_map(|(n, es)| es.iter().map(move |e| (n.as_str(), e)));
    let (name, entry) = pick(flat).ok_or_else(|| {
        RunError::NotFound(match project {
            Some(_) => format!(
                "no agent with live status in {} — name the tab to show",
                config::status_group_label(&all[0].0)
            ),
            None => "no agent with live status in any project — name the tab to show".into(),
        })
    })?;
    Ok((name.to_string(), entry.pane_id.clone()))
}

fn with_error(mut reply: Value, error: &str) -> Value {
    if reply.is_object() {
        reply["error"] = json!(error);
    }
    reply
}

/// Why no tab was shown: always a tab that can't be told (exit 2).
fn refusal(said: &Reply, wanted: &str) -> RunError {
    let place = config::status_group_label(&said.project);
    RunError::NotFound(match said.result.as_str() {
        "noProject" => {
            format!("no open tab has the id {wanted:?}; to find one by name, pass -p <project>")
        }
        "notOpen" => {
            format!("no tab matches {wanted:?}: {place} hasn't been opened since lpm started")
        }
        "ownWindow" => format!(
            "{place} is open in its own window; name the tab by its id, as `lpm status` prints it"
        ),
        "ambiguous" => format!(
            "{wanted:?} is ambiguous — show one by its id:\n{}",
            listed(&said.tabs)
        ),
        _ if said.tabs.is_empty() => {
            format!("no tab matches {wanted:?}: {place} has no open terminal tabs")
        }
        _ => format!(
            "no tab matches {wanted:?}\nopen in {place}:\n{}",
            listed(&said.tabs)
        ),
    })
}

fn listed(tabs: &[Tab]) -> String {
    tabs.iter()
        .map(|t| format!("  {}  {}", t.tab, t.name))
        .collect::<Vec<_>>()
        .join("\n")
}

fn rank(e: &StatusEntry) -> u8 {
    match e.value.as_str() {
        "Waiting" => 0,
        "Error" => 1,
        _ => 2,
    }
}

/// The tab that most needs you: Waiting first (the one waiting longest), then
/// Error, then the most recent status. Entries without a tab are skipped.
fn pick<'a, I>(entries: I) -> Option<(&'a str, &'a StatusEntry)>
where
    I: Iterator<Item = (&'a str, &'a StatusEntry)>,
{
    entries
        .filter(|(_, e)| !e.pane_id.is_empty())
        .min_by(|(_, a), (_, b)| {
            rank(a).cmp(&rank(b)).then_with(|| {
                if rank(a) == 2 {
                    b.timestamp.cmp(&a.timestamp)
                } else {
                    a.timestamp.cmp(&b.timestamp)
                }
            })
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(value: &str, pane: &str, ts: i64) -> StatusEntry {
        StatusEntry {
            key: format!("claude_code_{pane}"),
            value: value.into(),
            icon: String::new(),
            color: String::new(),
            priority: 0,
            timestamp: ts,
            agent_pid: 0,
            pane_id: pane.into(),
            paused_at: 0,
            shells: vec![],
        }
    }

    #[test]
    fn longest_waiting_wins() {
        let es = [
            entry("Running", "a", 50),
            entry("Waiting", "b", 30),
            entry("Waiting", "c", 10),
            entry("Error", "d", 1),
        ];
        let got = pick(es.iter().map(|e| ("p", e))).unwrap();
        assert_eq!(got.1.pane_id, "c");
    }

    #[test]
    fn error_before_running_then_newest() {
        let es = [entry("Running", "a", 50), entry("Error", "d", 1)];
        assert_eq!(pick(es.iter().map(|e| ("p", e))).unwrap().1.pane_id, "d");
        let es = [entry("Running", "a", 50), entry("Done", "b", 70)];
        assert_eq!(pick(es.iter().map(|e| ("p", e))).unwrap().1.pane_id, "b");
    }

    #[test]
    fn entries_without_a_tab_are_skipped() {
        let es = [entry("Waiting", "", 1)];
        assert!(pick(es.iter().map(|e| ("p", e))).is_none());
    }

    fn said(reply: Value) -> Reply {
        serde_json::from_value(reply).unwrap()
    }

    #[test]
    fn says_why_no_tab_was_shown() {
        let none = refusal(
            &said(json!({ "ok": false, "result": "noProject" })),
            "lpm-9",
        );
        assert!(none.message().contains("no open tab has the id \"lpm-9\""));
        let two = said(
            json!({ "ok": false, "result": "ambiguous", "project": "api",
            "tabs": [{ "tab": "api-1", "name": "Docs" }, { "tab": "api-2", "name": "Docs" }] }),
        );
        let msg = refusal(&two, "Docs").message().to_string();
        assert!(
            msg.contains("ambiguous") && msg.contains("api-1  Docs") && msg.contains("api-2  Docs")
        );
        let gone = said(json!({ "ok": false, "result": "notFound", "project": "api",
            "tabs": [{ "tab": "api-1", "name": "Shell" }] }));
        assert!(refusal(&gone, "Docs").message().contains("open in"));
        let own = said(json!({ "ok": false, "result": "ownWindow", "project": "api" }));
        assert!(refusal(&own, "Docs").message().contains("its own window"));
        for result in ["noProject", "notOpen", "ownWindow", "ambiguous", "notFound"] {
            let err = refusal(&said(json!({ "ok": false, "result": result })), "x");
            assert!(matches!(err, RunError::NotFound(_)));
        }
    }

    #[test]
    fn keeps_the_project_of_the_pick() {
        let a = [entry("Running", "x", 5)];
        let b = [entry("Waiting", "y", 9)];
        let flat = a
            .iter()
            .map(|e| ("one", e))
            .chain(b.iter().map(|e| ("two", e)));
        assert_eq!(pick(flat).unwrap().0, "two");
    }
}
