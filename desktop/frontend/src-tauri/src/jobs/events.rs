// What starts an automation instead of the clock, as its config says it:
// `schedule: { on: …, branches/services/from/search/account/labels/tracker/team,
// atMost }`. What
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
    IssueLabeled,
    IssueAssigned,
}

const KINDS: [(EventKind, &str); 8] = [
    (EventKind::CiFailed, "ciFailed"),
    (EventKind::ServiceCrashed, "serviceCrashed"),
    (EventKind::AgentFinished, "agentFinished"),
    (EventKind::PrReviewed, "prReviewed"),
    (EventKind::PrOpened, "prOpened"),
    (EventKind::MailReceived, "mailReceived"),
    (EventKind::IssueLabeled, "issueLabeled"),
    (EventKind::IssueAssigned, "issueAssigned"),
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
        self.is_pull_request() || self.is_issue() || self == Self::MailReceived
    }

    pub(super) fn is_issue(self) -> bool {
        matches!(self, Self::IssueLabeled | Self::IssueAssigned)
    }

    fn parse(name: &str) -> Option<Self> {
        KINDS.iter().find(|(_, n)| *n == name).map(|(k, _)| *k)
    }
}

/// How often one job reacts: once for each commit the events are about (each
/// review, pull request, email or issue, for those), or once a day whatever
/// they are about.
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
    /// The labels an issue gets; any one of them starts the job.
    pub(super) labels: Vec<String>,
    /// Where the issues are: `github`, `gitlab` or `linear`; empty is the
    /// repository's own, on GitHub or GitLab.
    pub(super) tracker: String,
    /// A Linear team's key, like ENG; empty is any team.
    pub(super) team: String,
    pub(super) at_most: AtMost,
}

pub(super) const LINEAR: &str = "linear";
const TRACKERS: [&str; 3] = ["github", "gitlab", LINEAR];

impl EventSpec {
    pub(super) fn on_linear(&self) -> bool {
        self.tracker == LINEAR
    }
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
        let names = KINDS.map(|(_, name)| name).join(", ");
        format!("{on:?} isn't an event lpm knows: use one of {names}.")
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
        search: sched
            .search
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" "),
        account: sched.account.trim().to_string(),
        labels: names(sched.labels.as_ref()),
        tracker: sched.tracker.trim().to_lowercase(),
        team: sched.team.trim().to_uppercase(),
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
    if !spec.labels.is_empty() && kind != EventKind::IssueLabeled {
        return Err("labels go with issueLabeled.".into());
    }
    if kind == EventKind::IssueLabeled && spec.labels.is_empty() {
        return Err("Name the label an issue gets (labels: agent).".into());
    }
    if (!spec.tracker.is_empty() || !spec.team.is_empty()) && !kind.is_issue() {
        return Err("tracker and team go with issueLabeled and issueAssigned.".into());
    }
    if !spec.tracker.is_empty() && !TRACKERS.contains(&spec.tracker.as_str()) {
        return Err(format!(
            "tracker is github, gitlab or linear, not {:?}.",
            spec.tracker
        ));
    }
    if !spec.team.is_empty() && !spec.on_linear() {
        return Err("team goes with tracker: linear.".into());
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

/// An email or a Linear issue isn't any project's, so a global automation it
/// starts would run once in every project for each one.
pub(super) fn once_everywhere(schedule: &Schedule, everywhere: bool) -> Result<(), String> {
    match schedule {
        Schedule::Event(spec) if everywhere && spec.kind == EventKind::MailReceived => Err(
            "An email starts one run, so a global automation it starts names its projects or runs on its own (projects: []).".into(),
        ),
        Schedule::Event(spec) if everywhere && spec.on_linear() => Err(
            "A Linear issue starts one run, so a global automation it starts names its projects or runs on its own (projects: []).".into(),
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
        ("labels", &spec.labels),
    ] {
        if !list.is_empty() {
            v[key] = json!(list);
        }
    }
    for (key, text) in [
        ("search", &spec.search),
        ("account", &spec.account),
        ("tracker", &spec.tracker),
        ("team", &spec.team),
    ] {
        if !text.is_empty() {
            v[key] = json!(text);
        }
    }
    v
}

#[cfg(test)]
#[path = "events_tests.rs"]
mod tests;
