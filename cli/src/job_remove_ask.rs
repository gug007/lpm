//! What `lpm automations remove` says before it removes one, in a terminal.

use crate::config::Ctx;
use crate::job::{humanize_schedule, request_value, value_text};
use crate::job_edit::Definition;
use crate::job_runtime::verb_line;
use crate::term;
use serde_json::Value;

/// Whether the person wants it gone, knowing what goes with it. `row` is how the
/// app lists it, or null when it doesn't.
pub(crate) fn agreed(ctx: &Ctx, def: &Definition, row: &Value, delete_copies: bool) -> bool {
    let targets = targets(def, row);
    let runs = targets
        .iter()
        .filter_map(|project| {
            request_value(ctx, &verb_line("job_history", project, &def.id, "")).ok()
        })
        .map(|history| history.as_array().map_or(0, Vec::len))
        .sum();
    eprintln!("{}", goes(&def.id, row, &targets, runs, delete_copies));
    term::confirmed("Remove it?", term::Default::No)
}

/// The projects it runs in; one empty name for an automation with no project.
fn targets(def: &Definition, row: &Value) -> Vec<String> {
    let listed: Vec<String> = row["targets"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|name| name.as_str().map(String::from))
        .collect();
    if listed.is_empty() {
        vec![def.project.clone()]
    } else {
        listed
    }
}

fn goes(id: &str, row: &Value, targets: &[String], runs: usize, delete_copies: bool) -> String {
    let name = match value_text(row, "label") {
        "" => id,
        label => label,
    };
    let place = match targets {
        [only] if only.is_empty() => "with no project".into(),
        [only] => format!("in {only}"),
        [first, second] => format!("in {first} and {second}"),
        many => format!("in {} projects", many.len()),
    };
    let when = match row.get("schedule") {
        Some(schedule) if schedule.is_object() => match humanize_schedule(schedule).as_str() {
            "manual" => ", when you start it".into(),
            when => format!(", {when}"),
        },
        _ => String::new(),
    };
    let copies = if delete_copies {
        ", and so do the copies its runs left"
    } else {
        ""
    };
    let history = match (runs, delete_copies) {
        (0, false) => "It hasn't run yet.".into(),
        (0, true) => "It hasn't run yet. Any copies its runs left go with it.".into(),
        (1, _) => format!("Its 1 run and what it said go with it{copies}."),
        (runs, _) => format!("Its {runs} runs and what they said go with it{copies}."),
    };
    format!("{name} runs {place}{when}.\n{history} This can't be undone.")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn shown(row: Value, targets: &[&str], runs: usize) -> String {
        let targets: Vec<String> = targets.iter().map(|t| t.to_string()).collect();
        goes("nightly-deps", &row, &targets, runs, false)
    }

    #[test]
    fn it_names_the_automation_its_schedule_and_the_runs_that_go() {
        let row = json!({ "label": "Update dependencies",
            "schedule": { "mode": "calendar", "atMinutes": 180 } });
        assert_eq!(
            shown(row.clone(), &["saas-app"], 42),
            "Update dependencies runs in saas-app, daily at 03:00.\n\
             Its 42 runs and what they said go with it. This can't be undone."
        );
        assert!(shown(row.clone(), &["a", "b", "c"], 1).starts_with(
            "Update dependencies runs in 3 projects, daily at 03:00.\nIts 1 run and what it said go"
        ));
        assert!(goes("x", &row, &["a".into()], 2, true)
            .contains(", and so do the copies its runs left."));
    }

    #[test]
    fn one_the_app_does_not_list_is_named_by_its_id() {
        assert_eq!(
            shown(Value::Null, &[""], 0),
            "nightly-deps runs with no project.\nIt hasn't run yet. This can't be undone."
        );
    }
}
