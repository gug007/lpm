//! `lpm automations skip` and `unskip`: one run left out while the automation
//! stays on.

use crate::config::Ctx;
use crate::error::RunError;
use crate::job::{ensure_ok, humanize_until, request_value};
use crate::job_runtime::{mutate, place, projects, scope, verb_line, Target};
use crate::util::{now_millis, print_json};
use serde_json::{json, Value};

pub fn skip(ctx: &Ctx, target: &Target, as_json: bool) -> Result<(), RunError> {
    let projects = projects(ctx, target)?;
    let mut due: Option<i64> = None;
    for project in &projects {
        let reply = request_value(ctx, &verb_line("skip_job_run", project, &target.job_id, ""))?;
        let at = reply.get("at").and_then(Value::as_i64);
        ensure_ok(reply)?;
        due = due.into_iter().chain(at).min();
    }
    if as_json {
        let mut out = scope(target, &projects);
        out["ok"] = json!(true);
        out["skips"] = json!(due);
        print_json(&out);
    } else {
        println!(
            "{}",
            note(&target.job_id, &place(&projects), due, now_millis() / 1000)
        );
    }
    Ok(())
}

pub fn unskip(ctx: &Ctx, target: &Target, as_json: bool) -> Result<(), RunError> {
    mutate(
        ctx,
        "unskip_job_run",
        "no longer skipping a run of",
        target,
        "",
        as_json,
    )
}

fn note(id: &str, place: &str, due: Option<i64>, now_secs: i64) -> String {
    let when = due.map_or(String::new(), |at| match humanize_until(at - now_secs) {
        soon if soon == "due" => ", due now".to_string(),
        soon => format!(", due {soon}"),
    });
    format!("automation {id} {place} skips its next run{when}; `lpm automations unskip {id}` puts it back")
}

/// The NEXT column, with the run left out before it while that's still ahead.
pub(crate) fn next_cell(job: &Value, next: String, now_secs: i64) -> String {
    match job
        .get("skips")
        .and_then(Value::as_i64)
        .filter(|at| *at > now_secs)
    {
        Some(at) => format!("{next}, skips {}", humanize_until(at - now_secs)),
        None => next,
    }
}

#[cfg(test)]
#[path = "job_skip_tests.rs"]
mod tests;
