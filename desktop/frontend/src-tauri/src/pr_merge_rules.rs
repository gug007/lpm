// When an armed merge goes ahead, waits or gives up (pr_merge_watch.rs). Pure, so
// it's tested without GitHub.
use crate::ci_fix_loop::Phase;
use crate::pr_merge_watch::MergeWatch;
use crate::pull_request::PullRequestInfo;
use crate::pull_request_merge::held_by_rules;
use std::time::Duration;

/// Checks still running after this long are taken to be stuck.
const GIVE_UP_AFTER: Duration = Duration::from_secs(6 * 60 * 60);
/// GitHub lists a push's checks a moment after it lands. Until a commit has been
/// there this long, more are taken to be on their way: neither an empty list nor
/// a quick check that passed says they all have.
const CHECKS_LISTED_WITHIN: Duration = Duration::from_secs(60);
/// With nothing to run on a commit by now, nothing will.
const NO_CHECKS: Duration = Duration::from_secs(3 * 60);

#[derive(Debug, PartialEq)]
pub(crate) enum Next {
    Wait,
    Merge { head: String, bypass: bool },
    Merged,
    Stop(String),
}

/// What the watch knows beside the pull request itself.
#[derive(Clone, Copy, Default)]
pub(crate) struct Seen {
    /// Since it was armed, or a fix loop last ran.
    pub waited: Duration,
    /// Since the pull request's newest commit was first seen.
    pub head_for: Duration,
    /// A fix loop followed that commit until its checks passed.
    pub settled: bool,
    /// Where the checkout's fix loop is, while one runs.
    pub fixing: Option<Phase>,
}

pub(crate) fn failing(pr: &PullRequestInfo) -> bool {
    pr.checks.iter().any(|c| c.state == "fail")
}

/// What to do about `pr`, armed as `watch`. While a fix loop runs it decides on
/// the checks: a failure goes to its agent, and only once it's over may the
/// commit it ended on merge.
pub(crate) fn decide(pr: &PullRequestInfo, watch: &MergeWatch, seen: Seen) -> Next {
    match pr.state.as_str() {
        "MERGED" => return Next::Merged,
        "CLOSED" => return Next::Stop("The pull request was closed.".into()),
        _ => {}
    }
    if matches!(seen.fixing, Some(Phase::Starting | Phase::Fixing)) {
        return Next::Wait;
    }
    let merge = &pr.merge;
    let base = if merge.base.is_empty() {
        "its base branch"
    } else {
        merge.base.as_str()
    };
    if pr.is_draft || merge.state == "DRAFT" {
        return Next::Stop("It was turned back into a draft.".into());
    }
    let failed: Vec<&str> = pr
        .checks
        .iter()
        .filter(|c| c.state == "fail")
        .map(|c| c.name.as_str())
        .collect();
    match failed.as_slice() {
        [] => {}
        _ if seen.fixing.is_some() => {}
        [one] => return Next::Stop(format!("{one} failed.")),
        many => return Next::Stop(format!("{} checks failed.", many.len())),
    }
    if merge.conflicts() {
        return Next::Stop(format!("It conflicts with {base}."));
    }
    if seen.fixing.is_some() {
        return Next::Wait;
    }
    if watch.needs_checks && pr.checks.iter().all(|c| c.state == "skipped") {
        return if seen.head_for >= NO_CHECKS {
            Next::Stop("No checks ran on it, so lpm left merging it to you.".into())
        } else {
            Next::Wait
        };
    }
    let fresh = !seen.settled && seen.head_for < CHECKS_LISTED_WITHIN;
    let waiting = fresh || pr.checks.iter().any(|c| c.state == "pending");
    let settled =
        matches!(merge.state.as_str(), "CLEAN" | "HAS_HOOKS" | "UNSTABLE") || held_by_rules(merge);
    if waiting || !settled {
        return if seen.waited >= GIVE_UP_AFTER {
            Next::Stop("Its checks were still running after 6 hours.".into())
        } else {
            Next::Wait
        };
    }
    let head = merge.head.clone();
    if !held_by_rules(merge) {
        return Next::Merge {
            head,
            bypass: false,
        };
    }
    match merge.review.as_str() {
        "CHANGES_REQUESTED" => Next::Stop("A reviewer asked for changes.".into()),
        "REVIEW_REQUIRED" => Next::Stop("A review is required before merging.".into()),
        _ if watch.bypass => Next::Merge { head, bypass: true },
        _ if merge.state == "BEHIND" => Next::Stop(format!(
            "The branch is behind {base}. Update it, then merge."
        )),
        _ => Next::Stop(format!("The rules on {base} don't allow merging yet.")),
    }
}

#[cfg(test)]
#[path = "pr_merge_rules_tests.rs"]
mod tests;
