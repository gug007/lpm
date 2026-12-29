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
        let streak = failed_streak(job);
        // Every run a job holds is for the desktop's week board; no phone has one.
        if let Some(row) = job.as_object_mut() {
            if let Some(streak) = streak {
                row.insert("failedStreak".into(), streak);
            }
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

/// The agents a prompt could name that aren't installed here.
pub(super) fn missing_agents() -> Vec<&'static str> {
    crate::jobs::KNOWN_AGENTS
        .into_iter()
        .filter(|cli| !crate::sys::which(cli))
        .collect()
}

/// How many of the last runs failed one after another, once there are several,
/// and when it last worked: null when it never has, absent when the runs kept
/// don't go back that far. The rules are the desktop's (jobStanding.ts): one
/// stopped by hand, or out of room, neither counts nor breaks the count.
fn failed_streak(job: &Value) -> Option<Value> {
    let at = |run: &Value| run["at"].as_u64().unwrap_or_default();
    let mut runs: Vec<&Value> = job["recentRuns"].as_array()?.iter().collect();
    runs.sort_by_key(|run| std::cmp::Reverse(at(run)));
    let quiet = job["quietAt"].as_u64();
    let mut count = 0;
    let mut worked = None;
    for run in &runs {
        if let Some(quiet) = quiet.filter(|quiet| *quiet > at(run)) {
            worked = Some(quiet);
            break;
        }
        match run["result"].as_str().unwrap_or_default() {
            "completed" if run["verified"] == json!(false) => count += 1,
            "error" | "timed-out" => count += 1,
            "completed" | "found-work" | "nothing-to-do" => {
                worked = Some(at(run));
                break;
            }
            _ => {}
        }
    }
    if count < 2 {
        return None;
    }
    let mut streak = json!({ "count": count });
    let known_from = job["runsSince"].as_u64();
    if let Some(worked) = worked.or(quiet) {
        streak["workedAt"] = json!(worked);
    } else if known_from.is_some_and(|from| runs.last().is_some_and(|oldest| at(oldest) > from)) {
        streak["workedAt"] = Value::Null;
    }
    Some(streak)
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

    fn streak(runs: Value, more: Value) -> Option<Value> {
        let mut job = json!({ "recentRuns": runs });
        for (key, value) in more.as_object().unwrap() {
            job[key] = value.clone();
        }
        failed_streak(&job)
    }

    #[test]
    fn a_phone_hears_how_many_runs_failed_in_a_row_and_when_it_last_worked() {
        let run = |at: u64, result: &str| json!({ "at": at, "result": result });
        let unchecked = json!({ "at": 40, "result": "completed", "verified": false });
        let runs = json!([
            run(10, "completed"),
            run(20, "error"),
            run(30, "canceled"),
            unchecked
        ]);
        assert_eq!(
            streak(runs.clone(), json!({})),
            Some(json!({ "count": 2, "workedAt": 10 }))
        );
        assert_eq!(streak(runs, json!({ "quietAt": 35 })), None);
        assert_eq!(streak(json!([run(10, "error")]), json!({})), None);

        let failing = json!([run(20, "error"), run(30, "timed-out")]);
        assert_eq!(
            streak(failing.clone(), json!({ "runsSince": 5 })),
            Some(json!({ "count": 2, "workedAt": null }))
        );
        assert_eq!(
            streak(failing.clone(), json!({ "runsSince": 20 })),
            Some(json!({ "count": 2 }))
        );
        assert_eq!(
            streak(failing, json!({ "quietAt": 8 })),
            Some(json!({ "count": 2, "workedAt": 8 }))
        );
    }
}
