//! `lpm skills changes NAME` — what a skill's newer version would change, read from
//! its source by the app without updating anything.

use crate::config::Ctx;
use crate::error::RunError;
use crate::lpm_commands::bare;
use crate::lpm_commands_lists::request_within;
use crate::lpm_skill_updates::{read, CHECK_REPLY};
use crate::util::print_json;
use clap::Args;
use serde::Deserialize;
use serde_json::json;

#[derive(Args)]
pub struct ChangesArgs {
    #[arg(help = "Skill name, with or without the leading /")]
    name: String,
    #[arg(long, help = "Emit machine-readable JSON")]
    json: bool,
}

#[derive(Deserialize, Debug)]
struct Changes {
    /// None when the source couldn't be read.
    diff: Option<String>,
    #[serde(default)]
    others: Vec<String>,
    #[serde(default)]
    url: Option<String>,
    #[serde(default)]
    problem: Option<String>,
}

/// The text comes from someone else's repository, so nothing in it may steer the terminal.
fn plain(text: &str) -> String {
    text.chars().filter(|c| *c == '\t' || !c.is_control()).collect()
}

/// The changed lines with the few around them that git gives.
fn lines_of(diff: &str) -> String {
    let hunks = diff.lines().skip_while(|l| !l.starts_with("@@"));
    let shown = hunks.filter(|l| !l.starts_with('\\')).map(plain);
    shown.collect::<Vec<_>>().join("\n")
}

fn describe(changes: &Changes) -> String {
    let mut parts = Vec::new();
    if let Some(diff) = &changes.diff {
        let lines = lines_of(diff);
        parts.push(match (lines.is_empty(), changes.others.is_empty()) {
            (false, _) => lines,
            (true, false) => "SKILL.md stays the same".into(),
            (true, true) => "nothing changes".into(),
        });
    }
    if !changes.others.is_empty() {
        let names: Vec<String> = changes.others.iter().map(|f| plain(f)).collect();
        let noun = if names.len() == 1 { "file" } else { "files" };
        parts.push(format!("{} more {noun}: {}", names.len(), names.join(", ")));
    }
    if let Some(url) = &changes.url {
        parts.push(plain(url));
    }
    parts.join("\n\n")
}

pub fn changes(ctx: &Ctx, args: ChangesArgs) -> Result<(), RunError> {
    let fields = json!({ "name": bare(&args.name) });
    let reply = request_within(ctx, "changes", "", fields, CHECK_REPLY)?;
    let changes: Changes = read(&reply)?;
    if args.json {
        print_json(&reply);
    } else {
        println!("{}", describe(&changes));
    }
    match (&changes.diff, &changes.problem) {
        (None, problem) => Err(RunError::Internal(
            problem.clone().unwrap_or_else(|| "its source couldn't be read".into()),
        )),
        (Some(_), Some(problem)) => {
            eprintln!("lpm: {problem}");
            Ok(())
        }
        (Some(_), None) => Ok(()),
    }
}

#[cfg(test)]
#[path = "lpm_skill_changes_tests.rs"]
mod tests;
