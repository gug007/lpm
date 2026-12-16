use super::{text_at, validate_choice, Mapping, Report, Value};

pub(super) const EVENT_FIELDS: [&str; 10] = [
    "on", "branches", "services", "from", "search", "account", "labels", "tracker", "team",
    "atMost",
];
const EVENTS: [&str; 8] = [
    "ciFailed",
    "serviceCrashed",
    "agentFinished",
    "prReviewed",
    "prOpened",
    "mailReceived",
    "issueLabeled",
    "issueAssigned",
];
const ISSUE_EVENTS: [&str; 2] = ["issueLabeled", "issueAssigned"];
const TRACKERS: [&str; 3] = ["github", "gitlab", "linear"];
const MAIL_TEXTS: [&str; 2] = ["search", "account"];
const CLOCK_FIELDS: [&str; 9] = [
    "at",
    "until",
    "times",
    "days",
    "shortMonths",
    "pickDays",
    "every",
    "manual",
    "cron",
];
const FILTERS: [(&str, &[&str]); 4] = [
    ("branches", &["ciFailed", "prReviewed", "prOpened"]),
    ("services", &["serviceCrashed"]),
    ("from", &["agentFinished"]),
    ("labels", &["issueLabeled"]),
];

fn has(map: &Mapping, key: &str) -> bool {
    map.contains_key(Value::String(key.into()))
}

/// Checks an event's keys; false when the schedule isn't an event's, which
/// leaves it to the clock's checks.
pub(super) fn validate_event(map: &Mapping, path: &str, report: &mut Report) -> bool {
    if !has(map, "on") {
        for key in EVENT_FIELDS.iter().skip(1) {
            if has(map, key) {
                report.error(&format!("{path}.{key}"), "goes with on");
            }
        }
        return false;
    }
    let on = text_at(map, "on");
    if !EVENTS.contains(&on) {
        report.error(
            &format!("{path}.on"),
            format!("expected one of: {}", EVENTS.join(", ")),
        );
    }
    if CLOCK_FIELDS.iter().any(|key| has(map, key)) {
        report.error(path, "an event replaces at, every, days, cron and manual; drop them");
    }
    for (key, events) in FILTERS {
        let Some(value) = map.get(Value::String(key.into())) else {
            continue;
        };
        let names = match value {
            Value::Sequence(list) => list.iter().all(|v| v.as_str().is_some()),
            other => other.as_str().is_some(),
        };
        if !events.contains(&on) {
            report.error(
                &format!("{path}.{key}"),
                format!("goes with on: {}", events.join(", ")),
            );
        } else if !names {
            report.error(&format!("{path}.{key}"), "expected a name or a list of names");
        }
    }
    for key in MAIL_TEXTS {
        let Some(value) = map.get(Value::String(key.into())) else {
            continue;
        };
        if on != "mailReceived" {
            report.error(&format!("{path}.{key}"), "goes with on: mailReceived");
        } else if value.as_str().is_none() {
            report.error(&format!("{path}.{key}"), "expected text");
        }
    }
    validate_issue(map, on, path, report);
    validate_choice(map, "atMost", &["commit", "day"], path, report);
    true
}

fn validate_issue(map: &Mapping, on: &str, path: &str, report: &mut Report) {
    if on == "issueLabeled" && !has(map, "labels") {
        report.error(path, "name the label an issue gets (labels: agent)");
    }
    let set = ["tracker", "team"].into_iter().filter(|key| has(map, key));
    if !ISSUE_EVENTS.contains(&on) {
        for key in set {
            report.error(
                &format!("{path}.{key}"),
                format!("goes with on: {}", ISSUE_EVENTS.join(", ")),
            );
        }
        return;
    }
    for key in set {
        if map[key].as_str().is_none() {
            report.error(&format!("{path}.{key}"), "expected text");
        }
    }
    let tracker = text_at(map, "tracker").to_ascii_lowercase();
    if has(map, "tracker") && !TRACKERS.contains(&tracker.as_str()) {
        report.error(
            &format!("{path}.tracker"),
            format!("expected one of: {}", TRACKERS.join(", ")),
        );
    }
    if has(map, "team") && tracker != "linear" {
        report.error(&format!("{path}.team"), "goes with tracker: linear");
    }
}

/// A Linear issue isn't any one repository's, so it starts one run.
pub(super) fn on_linear(schedule: &Mapping) -> bool {
    ISSUE_EVENTS.contains(&text_at(schedule, "on"))
        && text_at(schedule, "tracker").eq_ignore_ascii_case("linear")
}

/// An action's agent reports its own finish, which would start the
/// automation again.
pub(super) fn starts_itself(schedule: &Mapping, run: &Mapping) -> bool {
    text_at(schedule, "on") == "agentFinished" && !text_at(run, "action").is_empty()
}
