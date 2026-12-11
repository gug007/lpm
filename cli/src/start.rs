//! `lpm start [project] [--profile <name>]` — ask the running app to start a
//! project's services (optionally a named profile's subset).

use crate::config::Ctx;
use crate::control;
use crate::error::{resolve_or_infer, RunError};
use crate::statussock::quote_arg;
use serde_json::{json, Value};
use std::time::Duration;

const CHECK_WITHIN: Duration = Duration::from_secs(1);

pub fn run(
    ctx: &Ctx,
    project: Option<&str>,
    profile: Option<&str>,
    as_json: bool,
) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let file_name = resolve_or_infer(ctx, project)?;

    let mut args = quote_arg(&file_name);
    if let Some(p) = profile.filter(|p| !p.is_empty()) {
        args.push_str(&format!(" --profile={}", quote_arg(p)));
    }
    let missing = missing(ctx, &args);
    control::send_command(ctx, &format!("start_project {args}"))?;

    if as_json {
        crate::util::print_json(&json!({
            "ok": true,
            "project": file_name,
            "profile": profile,
            "missing": missing,
        }));
    } else if let Some(p) = profile.filter(|p| !p.is_empty()) {
        println!("started {file_name} (profile {p})");
    } else {
        println!("started {file_name}");
    }
    if let Some(warning) = warning(&file_name, &missing).filter(|_| !as_json) {
        eprintln!("{warning}");
    }
    Ok(())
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
mod tests {
    use super::*;

    #[test]
    fn says_what_is_missing_and_what_sorts_it_out() {
        let items = [
            json!({"title": "Packages aren't installed", "detail": "web needs them to run.", "command": "npm install"}),
            json!({"title": "There's no .env file", "detail": "", "command": null}),
        ];
        assert_eq!(
            warning("portal", &items).unwrap(),
            "warning: portal may not run as it is:\n  - Packages aren't installed\n    web needs them to run.\n    npm install\n  - There's no .env file"
        );
        assert_eq!(warning("portal", &[]), None);
    }

    #[test]
    fn no_app_finds_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        assert!(missing(&ctx, "'portal'").is_empty());
    }
}
