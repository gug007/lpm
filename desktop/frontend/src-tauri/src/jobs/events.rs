// What starts an automation instead of the clock, as its config says it:
// `schedule: { on: …, branches/services/from/search/account, atMost }`. What
// lpm does when one happens is in event_runs.rs.
use super::{RunTarget, Schedule, ScheduleDef};
use crate::jobcal::DaysValue;
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub(crate) enum EventKind {
    CiFailed,
    ServiceCrashed,
    AgentFinished,
    PrReviewed,
    PrOpened,
    MailReceived,
}

const KINDS: [(EventKind, &str); 6] = [
    (EventKind::CiFailed, "ciFailed"),
    (EventKind::ServiceCrashed, "serviceCrashed"),
    (EventKind::AgentFinished, "agentFinished"),
    (EventKind::PrReviewed, "prReviewed"),
    (EventKind::PrOpened, "prOpened"),
    (EventKind::MailReceived, "mailReceived"),
];

impl EventKind {
    pub(super) fn name(self) -> &'static str {
        KINDS
            .iter()
            .find(|(k, _)| *k == self)
            .map(|(_, n)| *n)
            .unwrap_or("")
    }

    pub(super) fn is_pull_request(self) -> bool {
        matches!(self, Self::PrReviewed | Self::PrOpened)
    }

    /// Something every computer hears of, so one of them reacts, and that
    /// comes once, so it waits for a run under way instead of being dropped.
    pub(super) fn is_external(self) -> bool {
        self.is_pull_request() || self == Self::MailReceived
    }

    fn parse(name: &str) -> Option<Self> {
        KINDS.iter().find(|(_, n)| *n == name).map(|(k, _)| *k)
    }
}

/// How often one job reacts: once for each commit the events are about (each
/// review, pull request or email, for those), or once a day whatever they are
/// about.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) enum AtMost {
    Commit,
    Day,
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct EventSpec {
    pub(super) kind: EventKind,
    /// The branches CI fails on, or the ones a pull request goes into.
    pub(super) branches: Vec<String>,
    pub(super) services: Vec<String>,
    /// The projects whose agents count; empty is the job's own project.
    pub(super) from: Vec<String>,
    /// The Gmail search an email has to match; empty is any email.
    pub(super) search: String,
    /// The mail account, by its name or address; empty is any of them.
    pub(super) account: String,
    pub(super) at_most: AtMost,
}

/// `branches: main` or `branches: [main, release]`.
#[derive(Deserialize, Clone)]
#[serde(untagged)]
pub(super) enum NameList {
    One(String),
    Many(Vec<String>),
}

fn names(value: Option<&NameList>) -> Vec<String> {
    let raw: Vec<&str> = match value {
        None => Vec::new(),
        Some(NameList::One(name)) => vec![name.as_str()],
        Some(NameList::Many(list)) => list.iter().map(String::as_str).collect(),
    };
    let mut out: Vec<String> = Vec::new();
    for name in raw.into_iter().map(str::trim).filter(|n| !n.is_empty()) {
        if !out.iter().any(|n| n == name) {
            out.push(name.to_string());
        }
    }
    out
}

pub(super) fn resolve(sched: &ScheduleDef) -> Result<EventSpec, String> {
    let on = sched.on.trim();
    let kind = EventKind::parse(on).ok_or_else(|| {
        format!("{on:?} isn't an event lpm knows: use ciFailed, serviceCrashed, agentFinished, prReviewed, prOpened or mailReceived.")
    })?;
    let no_days = matches!(&sched.days, DaysValue::List(v) if v.is_empty());
    let timed = sched.manual
        || sched.every.is_some()
        || !sched.at.is_empty()
        || !no_days
        || !sched.until.trim().is_empty()
        || sched.times.is_some()
        || sched.pick_days.is_some()
        || !sched.cron.trim().is_empty();
    if timed {
        return Err(
            "An event says when the job runs on its own — drop at, every, days, cron and manual."
                .into(),
        );
    }
    let spec = EventSpec {
        kind,
        branches: names(sched.branches.as_ref()),
        services: names(sched.services.as_ref()),
        from: names(sched.from.as_ref()),
        search: sched.search.split_whitespace().collect::<Vec<_>>().join(" "),
        account: sched.account.trim().to_string(),
        at_most: match sched.at_most.trim() {
            "" | "commit" => AtMost::Commit,
            "day" => AtMost::Day,
            other => return Err(format!("atMost is commit or day, not {other:?}.")),
        },
    };
    if !spec.branches.is_empty() && kind != EventKind::CiFailed && !kind.is_pull_request() {
        return Err("Branches go with ciFailed, prReviewed and prOpened.".into());
    }
    if !spec.services.is_empty() && kind != EventKind::ServiceCrashed {
        return Err("Services go with serviceCrashed.".into());
    }
    if !spec.from.is_empty() && kind != EventKind::AgentFinished {
        return Err("from goes with agentFinished.".into());
    }
    if (!spec.search.is_empty() || !spec.account.is_empty()) && kind != EventKind::MailReceived {
        return Err("search and account go with mailReceived.".into());
    }
    Ok(spec)
}

/// An action's agent reports its own finish, which would start the job again.
/// A prompt runs headless and a command has no agent, so neither can.
pub(super) fn check_run(schedule: &Schedule, run: &RunTarget) -> Result<(), String> {
    match (schedule, run) {
        (Schedule::Event(spec), RunTarget::Action { .. }) if spec.kind == EventKind::AgentFinished => {
            Err("An automation an agent's finish starts runs a prompt or a command, not an action: the action's own agent would start it again.".into())
        }
        _ => Ok(()),
    }
}

/// An email isn't any project's, so a global automation it starts would run
/// once in every project for each one.
pub(super) fn once_everywhere(schedule: &Schedule, everywhere: bool) -> Result<(), String> {
    match schedule {
        Schedule::Event(spec) if everywhere && spec.kind == EventKind::MailReceived => Err(
            "An email starts one run, so a global automation it starts names its projects or runs on its own (projects: []).".into(),
        ),
        _ => Ok(()),
    }
}

pub(super) fn schedule_json(spec: &EventSpec) -> Value {
    let mut v = json!({
        "mode": "event",
        "on": spec.kind.name(),
        "atMost": match spec.at_most {
            AtMost::Commit => "commit",
            AtMost::Day => "day",
        },
    });
    for (key, list) in [
        ("branches", &spec.branches),
        ("services", &spec.services),
        ("from", &spec.from),
    ] {
        if !list.is_empty() {
            v[key] = json!(list);
        }
    }
    for (key, text) in [("search", &spec.search), ("account", &spec.account)] {
        if !text.is_empty() {
            v[key] = json!(text);
        }
    }
    v
}

#[cfg(test)]
#[path = "events_tests.rs"]
mod tests;
