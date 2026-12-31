//! `lpm start [project] [--profile <name>]` — ask the running app to start a
//! project's services (optionally a named profile's subset). What already runs is
//! left alone.

use crate::config::{self, Ctx, ResolvedProject};
use crate::config_problem;
use crate::control;
use crate::error::{resolve_run_target, RunError};
use crate::near::quoted;
use crate::sessions::{self, Pane};
use crate::start_ports;
use crate::start_set::{Pick, Up};
use crate::statussock::quote_arg;
use crate::style::Style;
use crate::term;
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::time::Duration;

const CHECK_WITHIN: Duration = Duration::from_secs(1);

pub fn run(
    ctx: &Ctx,
    project: Option<&str>,
    profile: Option<&str>,
    as_json: bool,
) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let (project, pick) = asked_for(ctx, project, profile)?;
    let up = Up::of(&sessions::list_panes_brief(&project.session));
    let another = pick.profile().is_some() && pick.services(&project) != up.all();
    if !up.running.is_empty() && !another {
        return already(ctx, &project, &pick, &up, as_json);
    }
    let begun = begin(ctx, &project, &pick, "start", as_json)?;
    if as_json {
        crate::util::print_json(&begun.json(&project, &pick));
    } else {
        println!("started {}{}", project.file_name, in_profile(&pick));
        begun.print(&project);
    }
    Ok(())
}

/// The project and what of it to start, once both are known to exist.
pub fn asked_for(
    ctx: &Ctx,
    project: Option<&str>,
    profile: Option<&str>,
) -> Result<(ResolvedProject, Pick), RunError> {
    let file_name = resolve_run_target(ctx, project)?;
    let project = config::resolve_project(ctx, &file_name)
        .map_err(|e| RunError::Internal(config_problem::behind(ctx, &file_name, &e).message()))?;
    let pick = Pick::of(profile.filter(|p| !p.is_empty()));
    let unknown = pick
        .profile()
        .and_then(|p| unknown_profile(&file_name, p, &project.profiles));
    unknown.map_or(Ok((project, pick)), |m| Err(RunError::NotFound(m)))
}

pub fn in_profile(pick: &Pick) -> String {
    pick.profile().map(|p| format!(" (profile {p})")).unwrap_or_default()
}

/// A start that went through.
pub struct Begun {
    missing: Vec<Value>,
    services: Vec<(String, i64)>,
    left_out: Vec<String>,
}

/// Starts `pick`, in place of whatever of the project runs. Someone at a terminal
/// is asked first when another project is on one of its ports.
pub fn begin(
    ctx: &Ctx,
    project: &ResolvedProject,
    pick: &Pick,
    verb: &str,
    as_json: bool,
) -> Result<Begun, RunError> {
    let mut args = quote_arg(&project.file_name);
    let mut start = "start_project";
    match pick {
        Pick::Default => {}
        Pick::Profile(name) => args.push_str(&format!(" --profile={}", quote_arg(name))),
        Pick::Services(names) => {
            start = "start_services";
            args.push_str(&format!(" --services={}", quote_arg(&names.join(","))));
        }
    }
    if term::can_ask(as_json) && !start_ports::cleared(ctx, &project.file_name, &args, verb)? {
        return Err(RunError::Internal(format!("nothing was {verb}ed")));
    }
    let missing = missing(ctx, &args);
    control::send_command(ctx, &format!("{start} {args}"))?;
    let (services, left_out) = started(project, &sessions::list_panes_brief(&project.session));
    Ok(Begun {
        missing,
        services,
        left_out,
    })
}

/// The project's services with a pane, and those without. Both are empty when the
/// session doesn't say.
fn started(project: &ResolvedProject, panes: &[Pane]) -> (Vec<(String, i64)>, Vec<String>) {
    let Some(names) = sessions::started_services(panes) else {
        return Default::default();
    };
    let (on, off): (Vec<_>, Vec<_>) = project.services.iter().partition(|s| names.contains(&s.name));
    (
        on.into_iter().map(|s| (s.name.clone(), s.port)).collect(),
        off.into_iter().map(|s| s.name.clone()).collect(),
    )
}

impl Begun {
    pub fn json(&self, project: &ResolvedProject, pick: &Pick) -> Value {
        started_json(
            project,
            pick,
            &self.missing,
            &self.services,
            &BTreeSet::new(),
        )
    }

    /// What was started, and on stderr what it may miss.
    pub fn print(&self, project: &ResolvedProject) {
        let style = term::stdout_style();
        print!("{}", lines(&style, project.is_remote, &self.services, &self.left_out));
        if let Some(warning) = warning(&project.file_name, &self.missing) {
            eprintln!("{warning}");
        }
    }
}

fn started_json(
    project: &ResolvedProject,
    pick: &Pick,
    missing: &[Value],
    services: &[(String, i64)],
    already_running: &BTreeSet<String>,
) -> Value {
    let services: Value = services
        .iter()
        .map(|(name, port)| json!({ "name": name, "port": port }))
        .collect();
    json!({
        "ok": true,
        "project": project.file_name,
        "profile": pick.profile(),
        "missing": missing,
        "services": services,
        "alreadyRunning": already_running,
    })
}

/// Each service with the address to open it at.
fn lines(s: &Style, remote: bool, services: &[(String, i64)], left_out: &[String]) -> String {
    let widest = services.iter().map(|(name, _)| name.chars().count()).max();
    let widest = widest.unwrap_or(0).max(6);
    let mut o = String::new();
    for (name, port) in services {
        let at = match (*port > 0, remote) {
            (false, _) => {
                o.push_str(&format!("  {name}\n"));
                continue;
            }
            // On the host, which this computer reaches through a forward.
            (true, true) => format!("port {port}"),
            (true, false) => s.cyan(&format!("http://localhost:{port}")),
        };
        o.push_str(&format!("  {name:<widest$}  {at}\n"));
    }
    if !left_out.is_empty() {
        o.push_str(&format!("  {}\n", s.dim(&format!("not started: {}", left_out.join(", ")))));
    }
    o
}

/// Leaves what runs alone, and starts again only what ended.
fn already(
    ctx: &Ctx,
    project: &ResolvedProject,
    pick: &Pick,
    up: &Up,
    as_json: bool,
) -> Result<(), RunError> {
    let name = quote_arg(&project.file_name);
    for service in &up.ended {
        control::send_command(ctx, &format!("start_service {name} {}", quote_arg(service)))?;
    }
    if as_json {
        let again: Vec<(String, i64)> = project
            .services
            .iter()
            .filter(|s| up.ended.contains(&s.name))
            .map(|s| (s.name.clone(), s.port))
            .collect();
        crate::util::print_json(&started_json(project, pick, &[], &again, &up.running));
        return Ok(());
    }
    let style = term::stdout_style();
    print!("{}", already_text(&style, project, pick, up));
    Ok(())
}

fn already_text(s: &Style, project: &ResolvedProject, pick: &Pick, up: &Up) -> String {
    let joined = |names: Vec<&String>| {
        names.into_iter().map(String::as_str).collect::<Vec<_>>().join(", ")
    };
    let name = &project.file_name;
    if !up.ended.is_empty() {
        let ended = joined(up.ended.iter().collect());
        return format!("started {ended} again in {name}. Nothing else was restarted.\n");
    }
    let running = joined(up.running.iter().collect());
    let mut o = format!("{name} is already running: {running}. Nothing was restarted.\n");
    let left_out = pick.services(project);
    let left_out: Vec<&String> = left_out.difference(&up.running).collect();
    if let Some(first) = left_out.first().map(|first| quoted(first)) {
        let start = format!(
            "Not running: {}. To start one: lpm service {first} start -p {}",
            joined(left_out),
            quoted(name)
        );
        o.push_str(&format!("{}\n", s.dim(&start)));
    }
    // The one a person opens is the likeliest to need it.
    let one = ["web", "app", "frontend"]
        .into_iter()
        .find(|one| up.running.contains(*one))
        .or(up.running.first().map(String::as_str))
        .unwrap_or_default();
    o.push_str(&format!(
        "{}\n",
        s.dim(&format!("To restart one: lpm service {} restart -p {}", quoted(one), quoted(name)))
    ));
    o
}

/// The app starts every service for a profile it doesn't know, as it does
/// for an undeclared `default`: a mistyped name would start them all.
fn unknown_profile(
    project: &str,
    profile: &str,
    declared: &std::collections::BTreeMap<String, Vec<String>>,
) -> Option<String> {
    if profile == "default" || declared.contains_key(profile) {
        return None;
    }
    let names: Vec<&str> = declared.keys().map(String::as_str).collect();
    Some(format!(
        "no profile {profile:?} in {project}\nprofiles: {}",
        if names.is_empty() { "(none)".to_string() } else { names.join(", ") }
    ))
}

/// What the services need and isn't there, as the app found it. Never in the
/// way of the start: an app too old to say, or too slow, finds nothing.
fn missing(ctx: &Ctx, args: &str) -> Vec<Value> {
    control::send_within(ctx, &format!("check_start {args}"), CHECK_WITHIN)
        .and_then(|reply| control::parse_json(&reply))
        .ok()
        .and_then(|found| match found {
            Value::Array(items) => Some(items.iter().map(shown).collect()),
            _ => None,
        })
        .unwrap_or_default()
}

fn shown(item: &Value) -> Value {
    json!({
        "title": item["title"],
        "detail": item["detail"],
        "command": item["command"],
    })
}

fn warning(project: &str, missing: &[Value]) -> Option<String> {
    if missing.is_empty() {
        return None;
    }
    let mut out = format!("warning: {project} may not run as it is:");
    for item in missing {
        out.push_str(&format!("\n  - {}", item["title"].as_str().unwrap_or("")));
        if let Some(detail) = item["detail"].as_str().filter(|d| !d.is_empty()) {
            out.push_str(&format!("\n    {detail}"));
        }
        if let Some(command) = item["command"].as_str() {
            out.push_str(&format!("\n    {command}"));
        }
    }
    Some(out)
}

#[cfg(test)]
#[path = "start_tests.rs"]
mod tests;
