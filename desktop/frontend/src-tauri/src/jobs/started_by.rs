// What started a run, in the few words its row says beside how it went. A run
// on its schedule has none.
use super::event_happening::Happening;
use super::events::EventKind;
use super::*;

const BY_HAND: &str = "Run by hand";
/// A mail's subject can be any length.
const MOST: usize = 120;

/// Read before the run takes its event.
pub(super) fn of(trigger: Trigger, key: &str) -> Option<String> {
    match trigger {
        Trigger::Manual => Some(BY_HAND.to_string()),
        Trigger::Event => event_runs::pending_words(key),
        Trigger::Schedule | Trigger::Reply | Trigger::Answer => None,
    }
}

pub(super) fn words(h: &Happening) -> String {
    let said = match h.kind {
        EventKind::CiFailed if h.branch.is_empty() => "CI failed".to_string(),
        EventKind::CiFailed => format!("CI failed on {}", h.branch),
        EventKind::ServiceCrashed => format!("{} crashed", h.service),
        EventKind::AgentFinished => format!(
            "{} finished in {}",
            h.agent,
            config::project_display_name(&h.project)
        ),
        EventKind::PrOpened => format!("{} opened", pull(h)),
        EventKind::PrReviewed => format!("{} reviewed", pull(h)),
        EventKind::MailReceived => mail(h),
        EventKind::IssueLabeled => match labels(h).as_slice() {
            [] => format!("Issue {} labeled", issue(h)),
            labels => format!("Issue {} labeled {}", issue(h), labels.join(", ")),
        },
        EventKind::IssueAssigned => format!("Issue {} assigned to you", issue(h)),
    };
    let line = said.split_whitespace().collect::<Vec<_>>().join(" ");
    first_line(&line, MOST).unwrap_or_default()
}

/// "PR #212", or "MR !14" on GitLab.
fn pull(h: &Happening) -> String {
    let number = h.pull.unwrap_or_default();
    if h.url.contains("/merge_requests/") {
        format!("MR !{number}")
    } else {
        format!("PR #{number}")
    }
}

fn issue(h: &Happening) -> String {
    h.issue.as_ref().map(|i| i.name()).unwrap_or_default()
}

fn labels(h: &Happening) -> Vec<String> {
    h.issue
        .as_ref()
        .map(|i| i.labels.clone())
        .unwrap_or_default()
}

/// "Email from Ana Ruiz: Invoice 1042", by the sender's name when it has one.
fn mail(h: &Happening) -> String {
    let Some(mail) = h.mail.as_deref() else {
        return "An email arrived".to_string();
    };
    let name = mail.from.split('<').next().unwrap_or("").trim();
    let name = name.trim_matches('"').trim();
    let from = if name.is_empty() {
        mail.from.trim_matches(|c| c == '<' || c == '>')
    } else {
        name
    };
    match (from, mail.subject.trim()) {
        ("", "") => "An email arrived".to_string(),
        ("", subject) => format!("Email: {subject}"),
        (from, "") => format!("Email from {from}"),
        (from, subject) => format!("Email from {from}: {subject}"),
    }
}

#[cfg(test)]
#[path = "started_by_tests.rs"]
mod tests;
