//! `lpm skills share|updates|update` — the global skills lpm didn't make: sharing one
//! with your other computers, where each came from and whether its source has a
//! newer version, and getting that version with the source's own tool. The app does
//! the work, so the same rules hold as in the Skills tab and on the phone.

use crate::config::Ctx;
use crate::error::RunError;
use crate::lpm_commands::bare;
use crate::lpm_commands_lists::{render_columns, request, request_within};
use crate::util::print_json;
use clap::Args;
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Duration;

/// Each tool may run for five minutes in the app, and a clone's pull comes after.
const UPDATE_REPLY: Duration = Duration::from_secs(12 * 60);
pub(crate) const CHECK_REPLY: Duration = Duration::from_secs(3 * 60);

#[derive(Args)]
pub struct ShareArgs {
    #[arg(help = "Skill name, with or without the leading /")]
    name: String,
    #[arg(long, help = "Stop sharing it; every computer keeps the copy it has")]
    off: bool,
    #[arg(long, help = "Emit machine-readable JSON")]
    json: bool,
}

#[derive(Args)]
pub struct UpdatesArgs {
    #[arg(
        long,
        help = "Ask every source now, even if lpm asked within the hour"
    )]
    check: bool,
    #[arg(long, help = "Emit machine-readable JSON")]
    json: bool,
}

#[derive(Args)]
pub struct UpdateArgs {
    #[arg(help = "Skill names, with or without the leading /", required_unless_present = "all")]
    names: Vec<String>,
    #[arg(long, conflicts_with = "names", help = "Update every skill that has a newer version")]
    all: bool,
    #[arg(long, help = "Emit machine-readable JSON")]
    json: bool,
}

#[derive(Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Source {
    name: String,
    kind: String,
    label: String,
    update_available: bool,
    #[serde(default)]
    problem: Option<String>,
}

#[derive(Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
struct Updates {
    #[serde(default)]
    sources: Vec<Source>,
    #[serde(default)]
    checked_at: Option<u64>,
}

#[derive(Deserialize, Debug)]
struct Failure {
    name: String,
    error: String,
}

#[derive(Deserialize, Debug)]
struct Outcome {
    #[serde(default)]
    updated: Vec<String>,
    #[serde(default)]
    failed: Vec<Failure>,
}

pub(crate) fn read<T: serde::de::DeserializeOwned>(reply: &Value) -> Result<T, RunError> {
    serde_json::from_value(reply.clone())
        .map_err(|e| RunError::Internal(format!("could not read the app's reply: {e}\nupdate the lpm app")))
}

fn status(s: &Source) -> String {
    match (&s.problem, s.update_available) {
        (_, true) => "update available".into(),
        (Some(problem), false) => problem.clone(),
        (None, false) => "up to date".into(),
    }
}

fn origin(s: &Source) -> &str {
    match s.kind.as_str() {
        "skills" => "skills.sh",
        "git" => "git clone",
        other => other,
    }
}

fn render(sources: &[Source]) -> String {
    let rows: Vec<[String; 4]> = sources
        .iter()
        .map(|s| [format!("/{}", s.name), origin(s).to_string(), s.label.clone(), status(s)])
        .collect();
    render_columns(["SKILL", "FROM", "SOURCE", "STATUS"], &rows)
}

fn ask(ctx: &Ctx, force: bool) -> Result<(Value, Updates), RunError> {
    let reply = request_within(ctx, "updates", "", json!({ "force": force }), CHECK_REPLY)?;
    let updates = read(&reply)?;
    Ok((reply, updates))
}

pub fn share(ctx: &Ctx, args: ShareArgs) -> Result<(), RunError> {
    let name = bare(&args.name).to_string();
    let lists = request(ctx, "list", "", Value::Null)?;
    let others = lists["global"]["others"].as_array();
    if !others.is_some_and(|o| o.iter().any(|o| o["name"] == name.as_str())) {
        return Err(RunError::NotFound(format!(
            "no global skill made outside lpm is called /{name}; `lpm skills list --global --json` has them under \"others\""
        )));
    }
    let reply = request_within(ctx, "share", "", json!({ "name": name, "shared": !args.off }), CHECK_REPLY)?;
    let others = reply["global"]["others"].as_array().cloned().unwrap_or_default();
    let now = others.iter().find(|o| o["name"] == name.as_str()).and_then(|o| o["shared"].as_bool());
    if now != Some(!args.off) {
        return Err(RunError::Internal(format!(
            "the app didn't change whether /{name} is shared; update the lpm app"
        )));
    }
    if args.json {
        print_json(&json!({ "ok": true, "name": name, "shared": !args.off }));
    } else if args.off {
        println!("stopped sharing /{name}; each computer keeps the copy it has");
    } else {
        println!("sharing /{name} with your other computers");
    }
    Ok(())
}

pub fn updates(ctx: &Ctx, args: UpdatesArgs) -> Result<(), RunError> {
    let (reply, updates) = ask(ctx, args.check)?;
    if args.json {
        print_json(&reply);
    } else if updates.sources.is_empty() {
        println!("no global skills from skills.sh or a git clone");
    } else {
        println!("{}", render(&updates.sources));
        if updates.checked_at.is_none() {
            println!("\nnot checked yet: run `lpm skills updates --check`");
        }
    }
    Ok(())
}

pub fn update(ctx: &Ctx, args: UpdateArgs) -> Result<(), RunError> {
    let names: Vec<String> = if args.all {
        let (_, updates) = ask(ctx, false)?;
        updates.sources.into_iter().filter(|s| s.update_available).map(|s| s.name).collect()
    } else {
        args.names.iter().map(|n| bare(n).to_string()).collect()
    };
    if names.is_empty() {
        if args.json {
            print_json(&json!({ "updated": [], "failed": [] }));
        } else {
            println!("every skill is up to date");
        }
        return Ok(());
    }
    let reply = request_within(ctx, "update", "", json!({ "names": names }), UPDATE_REPLY)?;
    let outcome: Outcome = read(&reply)?;
    if args.json {
        print_json(&reply);
    } else {
        for name in &outcome.updated {
            println!("updated /{name}");
        }
        for f in &outcome.failed {
            eprintln!("/{}: {}", f.name, f.error);
        }
    }
    match outcome.failed.len() {
        0 => Ok(()),
        1 => Err(RunError::Internal("1 skill wasn't updated".into())),
        n => Err(RunError::Internal(format!("{n} skills weren't updated"))),
    }
}

#[cfg(test)]
#[path = "lpm_skill_updates_tests.rs"]
mod tests;
