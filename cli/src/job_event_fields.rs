use clap::Args;
use serde_norway::{Mapping, Value};

// An automation started by something that happens instead of by the clock.
// Like the other schedule flags, `--on` replaces the whole schedule.

const SCHEDULE: &str = "Schedule (any of these replaces the whole schedule)";

#[derive(Args, Default)]
pub struct JobEventFields {
    #[arg(
        long,
        value_name = "EVENT",
        value_parser = ["ciFailed", "serviceCrashed", "agentFinished", "prReviewed", "prOpened", "mailReceived", "issueLabeled", "issueAssigned"],
        help_heading = SCHEDULE,
        conflicts_with_all = ["manual", "every", "at", "until", "times", "days", "pick_days", "short_months", "cron"],
        help = "Run when this happens instead of on a clock: CI fails on a push from this computer, a service exits with an error, an agent finishes its turn, a pull request you opened gets a review, a pull request is opened, an email arrives in a Gmail account connected in lpm (Settings › Mail accounts), an issue gets a label, or an issue is assigned to you"
    )]
    pub on: Option<String>,
    #[arg(
        long,
        value_name = "BRANCHES",
        value_delimiter = ',',
        requires = "on",
        help_heading = SCHEDULE,
        help = "With --on ciFailed: only failures on these branches; with --on prReviewed or prOpened: only pull requests into them"
    )]
    pub branches: Vec<String>,
    #[arg(
        long,
        value_name = "SERVICES",
        value_delimiter = ',',
        requires = "on",
        help_heading = SCHEDULE,
        help = "With --on serviceCrashed: only these services"
    )]
    pub services: Vec<String>,
    #[arg(
        long,
        value_name = "PROJECTS",
        value_delimiter = ',',
        requires = "on",
        help_heading = SCHEDULE,
        help = "With --on agentFinished: agents in these projects; default: the automation's own"
    )]
    pub from: Vec<String>,
    #[arg(
        long,
        value_name = "WORDS",
        requires = "on",
        help_heading = SCHEDULE,
        help = "With --on mailReceived: only email this Gmail search finds, as typed in Gmail's search box (\"from:billing has:attachment\"); default: any email"
    )]
    pub search: Option<String>,
    #[arg(
        long,
        value_name = "ACCOUNT",
        requires = "on",
        help_heading = SCHEDULE,
        help = "With --on mailReceived: only email to this mail account, by its name or address; default: any connected account"
    )]
    pub account: Option<String>,
    #[arg(
        long,
        value_name = "LABELS",
        value_delimiter = ',',
        requires = "on",
        help_heading = SCHEDULE,
        help = "With --on issueLabeled: the labels that start it, an issue getting any one of them (required)"
    )]
    pub labels: Vec<String>,
    #[arg(
        long,
        value_name = "github|gitlab|linear",
        value_parser = ["github", "gitlab", "linear"],
        requires = "on",
        help_heading = SCHEDULE,
        help = "With --on issueLabeled or issueAssigned: where the issues are; default: the repository's own GitHub or GitLab. linear needs a Linear API key connected in the app's automation editor"
    )]
    pub tracker: Option<String>,
    #[arg(
        long,
        value_name = "KEY",
        requires = "tracker",
        help_heading = SCHEDULE,
        help = "With --tracker linear: only issues of the team with this key (ENG); default: any team"
    )]
    pub team: Option<String>,
    #[arg(
        long,
        value_name = "commit|day",
        value_parser = ["commit", "day"],
        requires = "on",
        help_heading = SCHEDULE,
        help = "With --on: run once for each commit, review, pull request, email or issue the event is about (default) or once a day"
    )]
    pub at_most: Option<String>,
}

impl JobEventFields {
    pub fn given(&self) -> bool {
        self.on.is_some()
    }

    pub fn schedule(&self) -> Option<Mapping> {
        let on = self.on.as_deref()?;
        let mut schedule = Mapping::new();
        schedule.insert("on".into(), Value::String(on.to_string()));
        for (key, list) in [
            ("branches", &self.branches),
            ("services", &self.services),
            ("from", &self.from),
            ("labels", &self.labels),
        ] {
            let names: Vec<Value> = list
                .iter()
                .map(|name| name.trim())
                .filter(|name| !name.is_empty())
                .map(|name| Value::String(name.to_string()))
                .collect();
            if !names.is_empty() {
                schedule.insert(key.into(), Value::Sequence(names));
            }
        }
        for (key, text) in [("search", &self.search), ("account", &self.account)] {
            let text = text.as_deref().map(|t| t.split_whitespace().collect::<Vec<_>>().join(" "));
            if let Some(text) = text.filter(|t| !t.is_empty()) {
                schedule.insert(key.into(), Value::String(text));
            }
        }
        if let Some(tracker) = &self.tracker {
            schedule.insert("tracker".into(), Value::String(tracker.clone()));
        }
        if let Some(team) = self.team.as_deref().map(str::trim).filter(|t| !t.is_empty()) {
            schedule.insert("team".into(), Value::String(team.to_ascii_uppercase()));
        }
        if let Some(at_most) = self.at_most.as_deref().filter(|v| *v != "commit") {
            schedule.insert("atMost".into(), Value::String(at_most.to_string()));
        }
        Some(schedule)
    }
}
