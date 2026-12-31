//! Shared core behind `lpm duplicate [project] ...` and `lpm worktree
//! [project] ...` — clone N throwaway copies (standalone or linked Git
//! worktrees) via the running app, optionally grouping them and queueing an
//! action/command on each. Streams a `created <name> (i/N)` line per copy as
//! the app reports progress, under which a terminal shows the one being made
//! (`copy_making`).

use crate::config::{self, Ctx};
use crate::control;
use crate::copy_making::Making;
use crate::error::{resolve_or_infer, RunError};
use crate::launch_pick::LaunchPick;
use crate::statussock::{self, checked_arg, quote_arg, text_opt};
use serde_json::{json, Value};
use std::io::IsTerminal;

fn duplicate_command(worktree: bool) -> &'static str {
    if worktree {
        "duplicate_worktree"
    } else {
        "duplicate_project"
    }
}

#[allow(clippy::too_many_arguments)]
pub fn run(
    ctx: &Ctx,
    project: Option<&str>,
    count: u32,
    labels: &[String],
    abouts: &[String],
    group: Option<&str>,
    worktree: bool,
    run_action: Option<&str>,
    run_command: Option<&str>,
    prompt: Option<&str>,
    pick: &LaunchPick,
    issue: Option<u64>,
    from: Option<&str>,
    exclude_uncommitted: Option<bool>,
    reinstall_deps: bool,
    no_pull: bool,
    as_json: bool,
) -> Result<(), RunError> {
    let runs_nothing = run_action.is_none() && run_command.is_none();
    if prompt.is_some() && runs_nothing {
        return Err(RunError::NotFound(
            "--prompt needs --run <action> or --command <cmd>".into(),
        ));
    }
    if !pick.is_empty() && runs_nothing {
        return Err(RunError::NotFound(
            "--model and --effort need --run <action> or --command <cmd>".into(),
        ));
    }
    if run_command.is_some_and(|c| c.trim().is_empty()) {
        return Err(RunError::NotFound("--command needs a command to run".into()));
    }
    if labels.len() > count as usize {
        return Err(RunError::NotFound(format!(
            "received {} --label values, but --count is {count}",
            labels.len()
        )));
    }
    if abouts.len() > count as usize {
        return Err(RunError::NotFound(format!(
            "received {} --about values, but --count is {count}",
            abouts.len()
        )));
    }
    control::require_app(ctx)?;
    let file_name = resolve_or_infer(ctx, project)?;

    // Resolve the action name against the project's runnable set BEFORE creating
    // any copies, so a bad name fails fast (exit≠0, with the id list) instead of
    // surfacing only as a per-copy desktop toast after the copies already exist.
    let resolved_action = match run_action {
        Some(a) => {
            let p = config::resolve_project(ctx, &file_name).map_err(RunError::Internal)?;
            let targets = crate::run::collect_run_targets(&p);
            Some(crate::run::resolve_run_target(&targets, a).map_err(RunError::NotFound)?)
        }
        None => None,
    };

    let command = duplicate_command(worktree);
    let mut line = format!(
        "{command} {} --count={count}",
        checked_arg("project name", &file_name).map_err(RunError::NotFound)?
    );
    if let Some(flag) = list_flag("labels", labels)
        .map_err(|e| RunError::Internal(format!("could not encode labels: {e}")))?
    {
        line.push_str(&flag);
    }
    if let Some(flag) = list_flag("abouts", abouts)
        .map_err(|e| RunError::Internal(format!("could not encode abouts: {e}")))?
    {
        line.push_str(&flag);
    }
    if let Some(g) = group.filter(|g| !g.is_empty()) {
        line.push_str(&text_opt("group", g));
    }
    if let Some(flag) = exclude_uncommitted_flag(exclude_uncommitted) {
        line.push_str(flag);
    }
    if reinstall_deps {
        line.push_str(" --reinstall-deps=true");
    }
    if no_pull {
        line.push_str(" --pull-latest=false");
    }
    if let Some(a) = &resolved_action {
        line.push_str(&format!(
            " --run-action={}",
            checked_arg("action name", a).map_err(RunError::NotFound)?
        ));
    }
    if let Some(c) = run_command {
        line.push_str(&text_opt("run-command", c));
    }
    if let Some(p) = prompt {
        line.push_str(&text_opt("prompt", p));
    }
    line.push_str(&pick.options());
    if let Some(number) = issue {
        line.push_str(&format!(" --issue={number}"));
    }
    if let Some(branch) = from {
        line.push_str(&text_opt("from", branch));
    }

    let shows_steps = !as_json && std::io::stdout().is_terminal() && std::io::stderr().is_terminal();
    let mut making = shows_steps.then(|| Making::new(count));
    if making.is_some() {
        line.push_str(" --steps=true");
    }

    let final_line = statussock::request_lines(&ctx.socket_path(), &line, |payload| {
        if as_json {
            return;
        }
        if let Some(making) = &mut making {
            if payload.starts_with('{') {
                return making.step(payload);
            }
            making.made();
        }
        // payload == "<done> <total> <name>"
        let mut it = payload.splitn(3, ' ');
        let done = it.next().unwrap_or("?");
        let _total = it.next();
        let name = it.next().unwrap_or("");
        println!("created {name} ({done}/{count})");
    });
    drop(making);
    let final_line = final_line.map_err(RunError::Internal)?;

    if let Some(message) = final_line.strip_prefix("ERROR:") {
        let message = message.trim();
        return Err(RunError::Internal(if message == "unknown command" {
            "the running lpm app doesn't support this command — restart the app with a newer build"
                .into()
        } else {
            message.to_string()
        }));
    }
    let parsed: Value = serde_json::from_str(&final_line)
        .map_err(|e| RunError::Internal(format!("unexpected reply from app: {e}: {final_line}")))?;
    let ok = parsed.get("ok").and_then(Value::as_bool).unwrap_or(false);
    if !ok {
        let msg = parsed
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("duplicate failed");
        return Err(RunError::Internal(msg.to_string()));
    }
    let names: Vec<String> = parsed
        .get("names")
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    let warning = parsed.get("warning").and_then(Value::as_str);
    let missed = from.filter(|_| parsed.get("from").is_none()).map(missed_from);
    let warning =
        crate::util::joined_warnings(&[warning, missed.as_deref(), pick.missed(&parsed)]);

    let copies = build_copies(&names, |name| {
        config::resolve_project(ctx, name)
            .ok()
            .map(|p| p.root)
            .filter(|root| !root.is_empty())
    });

    if as_json {
        crate::util::print_json(&json!({
            "ok": true,
            "project": file_name,
            "names": names,
            "labels": labels,
            "abouts": abouts,
            "copies": copies
                .iter()
                .map(|(name, path)| json!({ "name": name, "path": path }))
                .collect::<Vec<_>>(),
            "group": group,
            "mode": if worktree { "worktree" } else { "copy" },
            "issue": issue,
            "from": from,
            "task": task_echo(resolved_action.as_deref(), run_command, prompt, pick),
            "warning": warning,
        }));
    } else {
        let verb = if worktree {
            "created worktrees of"
        } else {
            "duplicated"
        };
        println!(
            "{verb} {file_name} -> {}",
            if names.is_empty() {
                "(none)".to_string()
            } else {
                names.join(", ")
            }
        );
        for (name, path) in &copies {
            match path {
                Some(p) => println!("  {name}  {p}"),
                None => println!("  {name}"),
            }
        }
        if let Some(g) = group.filter(|g| !g.is_empty()) {
            println!("grouped under {g}");
        }
        if let Some(a) = &resolved_action {
            println!("queued action {a} on each copy");
        } else if let Some(c) = run_command {
            println!("queued command {c:?} on each copy");
        }
    }

    // A warning means partial success (or copies made but no window to run on):
    // still exit 0, but surface it on stderr.
    if let Some(w) = warning {
        eprintln!("lpm: {w}");
    }
    Ok(())
}

/// An app too old for `--from` makes the worktrees all the same.
fn missed_from(branch: &str) -> String {
    format!("the running lpm app is too old for --from, so these started at the project's own commit, not {branch}. Update the app, then remove them and try again.")
}

fn exclude_uncommitted_flag(exclude_uncommitted: Option<bool>) -> Option<&'static str> {
    match exclude_uncommitted {
        Some(true) => Some(" --exclude-uncommitted=true"),
        Some(false) => Some(" --exclude-uncommitted=false"),
        None => None,
    }
}

fn list_flag(name: &str, values: &[String]) -> Result<Option<String>, serde_json::Error> {
    if values.is_empty() {
        return Ok(None);
    }
    let encoded = serde_json::to_string(values)?.replace('\'', "\\u0027");
    Ok(Some(format!(" --{name}={}", quote_arg(&encoded))))
}

fn task_echo(
    action: Option<&str>,
    command: Option<&str>,
    prompt: Option<&str>,
    pick: &LaunchPick,
) -> Value {
    let mut task = if let Some(a) = action {
        json!({ "kind": "action", "action": a })
    } else if let Some(c) = command {
        json!({ "kind": "command", "command": c })
    } else {
        return Value::Null;
    };
    task["prompt"] = json!(prompt);
    task["model"] = json!(pick.model);
    task["effort"] = json!(pick.effort);
    task
}

/// Pair each copy name with its resolved root directory (or `None` when the copy
/// can't be resolved). Pure: `resolve` isolates the config lookup for testing.
fn build_copies(
    names: &[String],
    resolve: impl Fn(&str) -> Option<String>,
) -> Vec<(String, Option<String>)> {
    names.iter().map(|n| (n.clone(), resolve(n))).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn worktree_mode_uses_the_worktree_socket_verb() {
        assert_eq!(duplicate_command(false), "duplicate_project");
        assert_eq!(duplicate_command(true), "duplicate_worktree");
    }

    #[test]
    fn an_app_too_old_for_from_is_named_with_the_branch_it_missed() {
        assert!(missed_from("origin/main").contains("not origin/main"));
    }

    #[test]
    fn the_task_is_echoed_with_what_its_agent_starts_on() {
        let pick = LaunchPick {
            model: Some("opus".into()),
            effort: None,
        };
        assert_eq!(
            task_echo(Some("claude"), None, Some("Go"), &pick),
            json!({ "kind": "action", "action": "claude", "prompt": "Go", "model": "opus", "effort": null })
        );
        assert!(task_echo(None, None, None, &pick).is_null());
    }

    #[test]
    fn exclude_uncommitted_flag_is_tri_state() {
        assert_eq!(
            exclude_uncommitted_flag(Some(true)),
            Some(" --exclude-uncommitted=true")
        );
        assert_eq!(
            exclude_uncommitted_flag(Some(false)),
            Some(" --exclude-uncommitted=false")
        );
        assert_eq!(exclude_uncommitted_flag(None), None);
    }

    #[test]
    fn labels_flag_encodes_order_spaces_and_apostrophes() {
        let labels = vec!["First copy".to_string(), "O'Brien".to_string()];
        assert_eq!(
            list_flag("labels", &labels).unwrap(),
            Some(r#" --labels='["First copy","O\u0027Brien"]'"#.to_string())
        );
        assert_eq!(list_flag("labels", &[]).unwrap(), None);
        let abouts = vec!["Fix it\nhttps://x.io/a".to_string()];
        assert_eq!(
            list_flag("abouts", &abouts).unwrap(),
            Some(r#" --abouts='["Fix it\nhttps://x.io/a"]'"#.to_string())
        );
    }

    #[test]
    fn build_copies_pairs_names_with_resolved_paths() {
        let names = vec!["copyA".to_string(), "copyB".to_string()];
        let copies = build_copies(&names, |n| match n {
            "copyA" => Some("/root/a".to_string()),
            _ => None,
        });
        assert_eq!(
            copies,
            vec![
                ("copyA".to_string(), Some("/root/a".to_string())),
                ("copyB".to_string(), None),
            ]
        );
    }
}
