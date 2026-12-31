//! `lpm run [action] [--command CMD] [--prompt TEXT] [--model X] [--effort X]
//! [-p project]` — queue an action or command in a new terminal in the running app
//! and print the tab it opens, for `lpm close`. Fire-and-forget: the CLI can't
//! await terminal output; observe it with `lpm logs` / `lpm status`.

use crate::config::{self, Ctx, ResolvedAction, ResolvedProject};
use crate::control;
use crate::error::{resolve_or_infer, RunError};
use crate::launch_pick::LaunchPick;
use crate::run_asks::Asks;
use crate::run_list;
use crate::statussock::{checked_arg, text_opt};
use crate::term;
use serde_json::json;

/// A runnable target: composite id (`parent:child`, colon-joined path) plus its
/// display label. Mirrors the desktop's runnable set — every entry from both the
/// `terminals:` and `actions:` blocks, including nested children.
pub struct RunTarget {
    pub id: String,
    pub label: String,
    /// Asks before it runs.
    pub confirm: bool,
}

/// Collect every runnable target from a resolved project, recursing into
/// children with colon-joined composite ids.
pub fn collect_run_targets(p: &ResolvedProject) -> Vec<RunTarget> {
    let mut out = Vec::new();
    for a in p.terminals.iter().chain(p.actions.iter()) {
        walk_run_targets(a, "", &mut out);
    }
    out
}

fn walk_run_targets(a: &ResolvedAction, prefix: &str, out: &mut Vec<RunTarget>) {
    let id = compose_id(prefix, &a.name);
    out.push(RunTarget {
        id: id.clone(),
        label: a.label.clone(),
        confirm: a.confirm,
    });
    for c in &a.children {
        walk_run_targets(c, &id, out);
    }
}

fn compose_id(prefix: &str, name: &str) -> String {
    if prefix.is_empty() {
        name.to_string()
    } else {
        format!("{prefix}:{name}")
    }
}

fn leaf_key(id: &str) -> &str {
    id.rsplit_once(':').map(|(_, k)| k).unwrap_or(id)
}

/// Resolve a `--run` / action query against the project's runnable targets, in
/// priority order: (1) exact id (case-sensitive), (2) unique exact leaf-key
/// match, (3) unambiguous id prefix, (4) unique case-insensitive id or leaf-key
/// match, (5) unique case-insensitive label match. The leaf-key tier sits before
/// the prefix tier to mirror the desktop's `resolveRunnableAction`, so a bare
/// nested name (`claude` for `claude-max:claude`) resolves instead of tripping
/// the prefix tier's ambiguity. Ambiguity at any tier errors with the
/// candidates; no match errors with every runnable id and its label so an agent
/// can self-correct. Returns the resolved exact id.
pub fn resolve_run_target(targets: &[RunTarget], query: &str) -> Result<String, String> {
    if let Some(t) = targets.iter().find(|t| t.id == query) {
        return Ok(t.id.clone());
    }
    let leaf: Vec<&RunTarget> = targets
        .iter()
        .filter(|t| leaf_key(&t.id) == query)
        .collect();
    match leaf.len() {
        1 => return Ok(leaf[0].id.clone()),
        0 => {}
        _ => return Err(ambiguous(query, &leaf)),
    }
    let prefix: Vec<&RunTarget> = targets.iter().filter(|t| t.id.starts_with(query)).collect();
    match prefix.len() {
        1 => return Ok(prefix[0].id.clone()),
        0 => {}
        _ => return Err(ambiguous(query, &prefix)),
    }
    let ql = query.to_lowercase();
    let ci: Vec<&RunTarget> = targets
        .iter()
        .filter(|t| t.id.to_lowercase() == ql || leaf_key(&t.id).to_lowercase() == ql)
        .collect();
    match ci.len() {
        1 => return Ok(ci[0].id.clone()),
        0 => {}
        _ => return Err(ambiguous(query, &ci)),
    }
    let by_label: Vec<&RunTarget> = targets
        .iter()
        .filter(|t| t.label.to_lowercase() == ql)
        .collect();
    match by_label.len() {
        1 => return Ok(by_label[0].id.clone()),
        0 => {}
        _ => return Err(ambiguous(query, &by_label)),
    }
    Err(no_match(query, targets))
}

fn ambiguous(query: &str, cands: &[&RunTarget]) -> String {
    format!(
        "{query:?} is ambiguous — matches: {}",
        cands
            .iter()
            .map(|t| t.id.as_str())
            .collect::<Vec<_>>()
            .join(", ")
    )
}

fn no_match(query: &str, targets: &[RunTarget]) -> String {
    let list = run_list::lines(&term::stderr_style(), targets);
    let list = if list.is_empty() { "  (none)\n".into() } else { list };
    format!("no runnable matches {query:?}\nthese can run:\n{}", list.trim_end())
}

/// Refuses a run that names nothing, or something there isn't, with everything
/// that can run.
fn not_named(message: String, targets: &[RunTarget], as_json: bool) -> RunError {
    if as_json {
        crate::util::print_json(&json!({
            "ok": false,
            "error": message.lines().next(),
            "actions": run_list::to_json(targets),
        }));
        return RunError::NotFound(message.lines().next().unwrap_or_default().to_string());
    }
    RunError::NotFound(format!("{message}\n{}", run_list::ANY_COMMAND))
}

fn nothing_named(project: &str, targets: &[RunTarget]) -> String {
    let list = run_list::lines(&term::stderr_style(), targets);
    if list.is_empty() {
        return format!("{project} has no actions to run");
    }
    format!("say what to run in {project}\n{}", list.trim_end())
}

pub fn run(
    ctx: &Ctx,
    action: Option<&str>,
    command: Option<&str>,
    prompt: Option<&str>,
    pick: &LaunchPick,
    project: Option<&str>,
    as_json: bool,
) -> Result<(), RunError> {
    let file_name = resolve_or_infer(ctx, project)?;
    let p = config::resolve_project(ctx, &file_name).map_err(RunError::Internal)?;
    let targets = collect_run_targets(&p);

    let mut line = format!(
        "run_task {}",
        checked_arg("project name", &file_name).map_err(RunError::NotFound)?
    );
    let mut action_name: Option<String> = None;
    let mut command_str: Option<String> = None;
    match (action, command) {
        (Some(_), Some(_)) => {
            return Err(RunError::NotFound(
                "run takes exactly one of <action> / --command".into(),
            ))
        }
        (None, None) => {
            return Err(not_named(nothing_named(&file_name, &targets), &targets, as_json))
        }
        (Some(a), None) => {
            let resolved = resolve_run_target(&targets, a)
                .map_err(|message| not_named(message, &targets, as_json))?;
            line.push_str(&format!(
                " --action={}",
                checked_arg("action name", &resolved).map_err(RunError::NotFound)?
            ));
            action_name = Some(resolved);
        }
        (None, Some(c)) if c.trim().is_empty() => {
            return Err(RunError::NotFound("--command needs a command to run".into()))
        }
        (None, Some(c)) => {
            line.push_str(&text_opt("command", c));
            command_str = Some(c.to_string());
        }
    }
    if let Some(pr) = prompt.filter(|p| !p.trim().is_empty()) {
        line.push_str(&text_opt("prompt", pr));
    }
    line.push_str(&pick.options());

    line.push_str(" --report-tab=1");
    control::require_app(ctx)?;
    let reply = control::send_within(ctx, &line, control::SSH_REPLY)?;
    let (tab, warning) = (tab_of(&reply), warning_of(&reply, pick));
    let asks = Asks::of(&reply);

    if as_json {
        crate::util::print_json(&json!({
            "ok": true,
            "project": file_name,
            "action": action_name,
            "command": command_str,
            "prompt": prompt,
            "model": pick.model,
            "effort": pick.effort,
            "tab": tab.as_ref().map(|t| &t.id),
            "reused": tab.as_ref().is_some_and(|t| t.reused),
            "asks": asks.as_ref().map(Asks::kind),
            "asksFor": asks.as_ref().and_then(Asks::first_input),
            "warning": warning,
        }));
    } else if let Some(asks) = asks {
        let style = term::stdout_style();
        print!("{}", asks.text(&style));
    } else if let Some(Tab { id, reused }) = tab {
        println!("{} {id} in {file_name}", if reused { "reused" } else { "opened" });
        eprintln!(
            "note: fire-and-forget — the task runs in that tab; watch it with `lpm status`, \
close it with `lpm close {id}`"
        );
    } else {
        let what = action_name
            .as_deref()
            .map(|a| format!("action {a}"))
            .or_else(|| command_str.as_deref().map(|c| format!("command {c:?}")))
            .unwrap_or_default();
        println!("queued {what} in {file_name}");
        eprintln!(
            "note: fire-and-forget — the task runs in a new terminal in the app; \
watch it with `lpm logs` / `lpm status`"
        );
    }
    if let Some(warning) = warning {
        eprintln!("lpm: {warning}");
    }
    Ok(())
}

struct Tab {
    id: String,
    /// Already open: the action runs in the same tab every time.
    reused: bool,
}

/// The tab the app says the task runs in. None from a task with no tab of its
/// own, and from an app that only says `OK`.
fn tab_of(reply: &str) -> Option<Tab> {
    let reply: serde_json::Value = serde_json::from_str(reply).ok()?;
    Some(Tab {
        id: reply.get("tab")?.as_str()?.to_string(),
        reused: reply.get("reused").and_then(|r| r.as_bool()) == Some(true),
    })
}

/// What the app says went otherwise than asked, though the task started.
fn warning_of(reply: &str, pick: &LaunchPick) -> Option<String> {
    let reply: serde_json::Value = serde_json::from_str(reply).unwrap_or_default();
    crate::util::joined_warnings(&[reply["warning"].as_str(), pick.missed(&reply)])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_tab_a_task_runs_in() {
        let told = |reply| tab_of(reply).map(|t| (t.id, t.reused));
        assert_eq!(
            told(r#"{"ok":true,"tab":"api-1","reused":false}"#),
            Some(("api-1".into(), false))
        );
        assert_eq!(
            told(r#"{"ok":true,"tab":"api-1","reused":true}"#),
            Some(("api-1".into(), true))
        );
        assert_eq!(told(r#"{"ok":true,"tab":null,"reused":false}"#), None);
        assert_eq!(told("OK"), None);
    }

    #[test]
    fn reads_what_went_otherwise_than_asked() {
        let said = "The prompt wasn't used: \"Sum up\" can't take one.";
        let reply = json!({ "ok": true, "tab": null, "reused": false, "warning": said });
        let none = LaunchPick::default();
        assert_eq!(warning_of(&reply.to_string(), &none).as_deref(), Some(said));
        assert_eq!(warning_of(r#"{"ok":true,"tab":"api-1"}"#, &none), None);
        assert_eq!(warning_of("OK", &none), None);
        let opus = LaunchPick {
            model: Some("opus".into()),
            effort: None,
        };
        assert!(warning_of("OK", &opus).unwrap().contains("too old"));
        let missed = warning_of(&reply.to_string(), &opus).unwrap();
        assert!(missed.starts_with(said) && missed.contains("too old"));
    }

    fn target(id: &str, label: &str) -> RunTarget {
        RunTarget {
            id: id.to_string(),
            label: label.to_string(),
            confirm: false,
        }
    }

    /// Mirrors the real `ai-benchmarking` shape: terminal-origin entries with
    /// nested children whose ids are composite and whose labels differ from ids.
    fn sample_targets() -> Vec<RunTarget> {
        vec![
            target("claude-max", "Claude Max"),
            target("claude-max:claude", "Claude"),
            target("claude-max:codex", "Codex"),
            target("claude-ultracode", "Claude Ultracode"),
            target("release", "Release"),
        ]
    }

    #[test]
    fn resolves_exact_id_then_prefix() {
        let t = sample_targets();
        assert_eq!(resolve_run_target(&t, "claude-max").unwrap(), "claude-max");
        assert_eq!(
            resolve_run_target(&t, "claude-max:cl").unwrap(),
            "claude-max:claude"
        );
        assert_eq!(resolve_run_target(&t, "rel").unwrap(), "release");
    }

    #[test]
    fn resolves_composite_child_id_exactly() {
        let t = sample_targets();
        assert_eq!(
            resolve_run_target(&t, "claude-max:codex").unwrap(),
            "claude-max:codex"
        );
    }

    #[test]
    fn resolves_case_insensitive_full_id_and_leaf_key() {
        let t = sample_targets();
        // full id, different case.
        assert_eq!(
            resolve_run_target(&t, "CLAUDE-MAX:CODEX").unwrap(),
            "claude-max:codex"
        );
        // leaf-key match, case-insensitive: `codex` is the leaf of
        // `claude-max:codex` and doesn't collide with the prefix tier.
        assert_eq!(resolve_run_target(&t, "CODEX").unwrap(), "claude-max:codex");
    }

    #[test]
    fn resolves_via_label_when_no_id_or_leaf_matches() {
        let t = sample_targets();
        // The reported bug: `--run "Claude Max"` is a display label; it matches no
        // id or leaf key, so only the label tier resolves it.
        assert_eq!(resolve_run_target(&t, "Claude Max").unwrap(), "claude-max");
    }

    #[test]
    fn resolves_bare_nested_name_via_leaf_before_prefix() {
        let t = sample_targets();
        // Desktop parity: `claude` is a prefix of four ids, but a unique exact
        // leaf-key of `claude-max:claude` — the leaf tier runs first, so it
        // resolves instead of tripping prefix ambiguity.
        assert_eq!(
            resolve_run_target(&t, "claude").unwrap(),
            "claude-max:claude"
        );
    }

    #[test]
    fn ambiguous_prefix_is_error() {
        let t = sample_targets();
        // `claude-max:c` is no exact leaf but prefixes two ids — ambiguous at the
        // prefix tier.
        let err = resolve_run_target(&t, "claude-max:c").unwrap_err();
        assert!(err.contains("ambiguous"));
        assert!(err.contains("claude-max:claude"));
        assert!(err.contains("claude-max:codex"));
    }

    #[test]
    fn label_only_query_resolves_when_no_id_matches() {
        let t = vec![target("claude-max:claude", "Sonnet Agent")];
        assert_eq!(
            resolve_run_target(&t, "sonnet agent").unwrap(),
            "claude-max:claude"
        );
    }

    #[test]
    fn ambiguous_prefix_and_leaf_are_errors() {
        let t = vec![target("a:claude", "Claude"), target("b:claude", "Claude")];
        let err = resolve_run_target(&t, "claude").unwrap_err();
        assert!(err.contains("ambiguous"));
        assert!(err.contains("a:claude"));
        assert!(err.contains("b:claude"));
    }

    #[test]
    fn no_match_lists_ids_with_labels() {
        let t = sample_targets();
        let err = resolve_run_target(&t, "zzz").unwrap_err();
        assert!(err.contains("no runnable matches"));
        assert!(err.contains("\n    claude-max:claude  "), "{err}");
        assert!(err.contains("\n  release "), "{err}");
    }

    #[test]
    fn collect_walks_terminals_and_actions_with_composite_ids() {
        let child = ResolvedAction {
            name: "claude".into(),
            label: "Claude".into(),
            emoji: String::new(),
            shortcut: String::new(),
            cmd: "claude".into(),
            cwd: String::new(),
            ports: Vec::new(),
            kind: "terminal".into(),
            display: "header".into(),
            confirm: false,
            reuse: false,
            position: None,
            env: Default::default(),
            children: Vec::new(),
        };
        let parent = ResolvedAction {
            name: "claude-max".into(),
            label: "Claude Max".into(),
            emoji: String::new(),
            shortcut: String::new(),
            cmd: String::new(),
            cwd: String::new(),
            ports: Vec::new(),
            kind: "terminal".into(),
            display: "header".into(),
            confirm: false,
            reuse: false,
            position: None,
            env: Default::default(),
            children: vec![child],
        };
        let p = ResolvedProject {
            file_name: "x".into(),
            session: "x".into(),
            root: String::new(),
            display_root: String::new(),
            label: String::new(),
            is_remote: false,
            parent_name: String::new(),
            worktree: false,
            work_status: None,
            services: Vec::new(),
            profiles: Default::default(),
            terminals: vec![parent],
            actions: Vec::new(),
        };
        let ids: Vec<String> = collect_run_targets(&p).into_iter().map(|t| t.id).collect();
        assert_eq!(ids, vec!["claude-max", "claude-max:claude"]);
    }
}
