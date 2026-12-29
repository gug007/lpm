//! `lpm automations pause-all [--for <time>]` and `resume-all`: every
//! automation paused at once, each keeping its own on/off switch.

use crate::ask::parse_duration;
use crate::config::Ctx;
use crate::control;
use crate::error::RunError;
use crate::job::{ensure_ok, humanize_until, request_value};
use crate::util::{now_millis, print_json};
use clap::Args;
use serde_json::{json, Value};

#[derive(Args)]
pub struct PauseAllArgs {
    #[arg(
        long = "for",
        value_name = "TIME",
        value_parser = parse_duration,
        help = "Resume them by itself after this long, e.g. 90m, 4h, 2d; without it they stay paused until `resume-all`"
    )]
    lasts: Option<u64>,
    #[arg(long)]
    json: bool,
}

pub fn pause_all(ctx: &Ctx, args: PauseAllArgs) -> Result<(), RunError> {
    control::require_app(ctx)?;
    let now = now_millis() / 1000;
    let until = args.lasts.map(|secs| now + secs as i64);
    let line = match until {
        Some(at) => format!("pause_jobs {at}"),
        None => "pause_jobs".to_string(),
    };
    ensure_ok(request_value(ctx, &line)?)?;
    if args.json {
        print_json(&json!({ "ok": true, "paused": true, "until": until }));
    } else {
        println!("{}", note(until, now));
    }
    Ok(())
}

pub fn resume_all(ctx: &Ctx, as_json: bool) -> Result<(), RunError> {
    control::require_app(ctx)?;
    ensure_ok(request_value(ctx, "resume_jobs")?)?;
    if as_json {
        print_json(&json!({ "ok": true, "paused": false }));
    } else {
        println!("resumed automations; the runs skipped meanwhile stay skipped");
    }
    Ok(())
}

/// Whether every automation is paused, as its row says.
pub(crate) fn is_paused(job: &Value) -> bool {
    job.get("paused").is_some_and(Value::is_object)
}

/// What `list` says under the table while everything is paused.
pub(crate) fn list_note(jobs: &[Value], now_secs: i64) -> Option<String> {
    let paused = jobs.iter().find(|job| is_paused(job))?;
    Some(note(paused["paused"]["until"].as_i64(), now_secs))
}

fn note(until: Option<i64>, now_secs: i64) -> String {
    match until {
        Some(at) => format!(
            "all automations are paused and resume {}; `lpm automations resume-all` resumes them now",
            match humanize_until(at - now_secs) {
                due if due == "due" => "in a moment".to_string(),
                when => when,
            }
        ),
        None => "all automations are paused until `lpm automations resume-all`".into(),
    }
}

#[cfg(test)]
#[path = "job_pause_tests.rs"]
mod tests;
