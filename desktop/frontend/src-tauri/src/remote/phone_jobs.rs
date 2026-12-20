//! Automations as the phone that asked can word them. One from before issue
//! events reads any event it doesn't know as "When an agent finishes", which is
//! wrong, so it gets the words themselves in the one schedule it shows as
//! written: a cron line.
use serde_json::{json, Value};

/// `jobs` for the phone whose request is `ask`: a phone that knows issue events
/// says so with `issueEvents`.
pub(super) fn for_phone(mut jobs: Vec<Value>, ask: &Value) -> Vec<Value> {
    let older = ask["issueEvents"] != json!(true);
    for job in &mut jobs {
        // Every run a job holds is for the desktop's week board; no phone has one.
        if let Some(row) = job.as_object_mut() {
            row.remove("recentRuns");
            row.remove("runsSince");
        }
        if older {
            if let Some(words) = issue_words(&job["schedule"]) {
                job["schedule"] = json!({ "mode": "cron", "cron": words });
            }
        }
    }
    jobs
}

/// "when an issue gets the agent label in Linear, once a day", as the desktop
/// words it (jobsEvents.ts); None for any other schedule.
fn issue_words(schedule: &Value) -> Option<String> {
    let text = |k: &str| schedule[k].as_str().unwrap_or_default();
    let mut words = match text("on") {
        "issueAssigned" => "when an issue is assigned to me".to_string(),
        "issueLabeled" => {
            let labels: Vec<&str> = schedule["labels"]
                .as_array()
                .map(|l| l.iter().filter_map(Value::as_str).collect())
                .unwrap_or_default();
            format!("when an issue gets the {} label", labels.join(" or "))
        }
        _ => return None,
    };
    if text("tracker") == "linear" {
        words.push_str(" in Linear");
    }
    if text("atMost") == "day" {
        words.push_str(", once a day");
    }
    Some(words)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn labelled() -> Value {
        json!({ "id": "work", "schedule": { "mode": "event", "on": "issueLabeled", "atMost": "day",
            "labels": ["agent", "bug"], "tracker": "linear" } })
    }

    #[test]
    fn a_phone_that_knows_issue_events_gets_them_as_they_are() {
        let jobs = for_phone(
            vec![labelled()],
            &json!({ "t": "jobs", "issueEvents": true }),
        );
        assert_eq!(jobs, vec![labelled()]);
    }

    #[test]
    fn an_older_phone_gets_an_issue_events_words_and_everything_else_unchanged() {
        let nightly = json!({ "id": "n", "schedule": { "mode": "cron", "cron": "0 3 * * *" } });
        let finished = json!({ "id": "f", "schedule": { "mode": "event", "on": "agentFinished" } });
        let invalid = json!({ "id": "x", "valid": false });
        let given = vec![
            labelled(),
            nightly.clone(),
            finished.clone(),
            invalid.clone(),
        ];
        let jobs = for_phone(given, &json!({ "t": "jobs" }));
        assert_eq!(
            jobs[0]["schedule"],
            json!({ "mode": "cron",
                "cron": "when an issue gets the agent or bug label in Linear, once a day" })
        );
        assert_eq!(jobs[1..], [nightly, finished, invalid]);
        let assigned = json!({ "mode": "event", "on": "issueAssigned", "atMost": "commit" });
        assert_eq!(
            issue_words(&assigned).as_deref(),
            Some("when an issue is assigned to me")
        );
    }

    #[test]
    fn a_phone_gets_no_calendar_of_runs() {
        let row = json!({ "id": "n", "lastRunAt": 5, "recentRuns": [{ "at": 5 }], "runsSince": 1 });
        let jobs = for_phone(vec![row], &json!({ "t": "jobs", "issueEvents": true }));
        assert_eq!(jobs, vec![json!({ "id": "n", "lastRunAt": 5 })]);
    }
}
