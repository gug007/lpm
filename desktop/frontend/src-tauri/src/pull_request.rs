// The pull request behind a project's current branch, looked up through the
// `gh` CLI so the terminal footer can keep its link on screen, with the state
// of its CI checks.
pub use crate::pull_request_approval::PrReview;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Serialize, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct PullRequestInfo {
    pub number: u64,
    pub url: String,
    pub state: String,
    pub title: String,
    pub is_draft: bool,
    /// A merged pull request holding every commit in this checkout, so nothing
    /// here exists only here. Compares commits, so a squash merge counts.
    pub head_merged: bool,
    pub checks: Vec<PrCheck>,
    /// Only filled by `branch_pull_request_with_merge`, for the phone; `head`
    /// is always filled.
    #[serde(skip)]
    pub merge: MergeReadiness,
    /// What a Fix with … agent is told while an open PR's checks fail.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fix_prompt: Option<String>,
    /// "gitlab" for a GitLab merge request (gitlab_mr.rs); absent on GitHub.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub host: Option<&'static str>,
    /// Where an open one's review stands; absent when nobody was asked.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub review: Option<PrReview>,
}

/// How GitHub stands on merging the pull request, in its own words.
#[derive(Serialize, Debug, PartialEq, Default, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MergeReadiness {
    /// MERGEABLE, CONFLICTING, or UNKNOWN while GitHub works it out.
    pub mergeable: String,
    /// GitHub's mergeStateStatus: CLEAN, UNSTABLE, HAS_HOOKS, BLOCKED, BEHIND,
    /// DIRTY, DRAFT or UNKNOWN.
    pub state: String,
    /// APPROVED, CHANGES_REQUESTED or REVIEW_REQUIRED; empty when no review is asked for.
    pub review: String,
    /// The head commit, so a merge takes exactly what was looked at.
    pub head: String,
    /// The branch it merges into; empty when not asked for.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub base: String,
}

impl MergeReadiness {
    /// GitHub can't merge it because it conflicts with its base.
    pub fn conflicts(&self) -> bool {
        self.mergeable == "CONFLICTING" || self.state == "DIRTY"
    }
}

#[derive(Serialize, Debug, PartialEq, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct PrCheck {
    pub name: String,
    pub workflow: String,
    /// "pass", "fail", "pending" or "skipped" (neutral, skipped or cancelled).
    pub state: &'static str,
    pub url: String,
    /// The older commit this result comes from, when a branch's newest push
    /// didn't run the check (ci_checks.rs). Never set for a pull request.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub commit: Option<String>,
    /// When it started and finished, as the host wrote it (RFC 3339). Neither
    /// while it waits for a runner.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub started_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub completed_at: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GhPullRequest {
    number: u64,
    url: String,
    state: String,
    title: String,
    #[serde(default)]
    is_draft: bool,
    #[serde(default)]
    status_check_rollup: Vec<Value>,
    #[serde(default)]
    mergeable: String,
    #[serde(default)]
    merge_state_status: String,
    review_decision: Option<String>,
    #[serde(default)]
    latest_reviews: Vec<Value>,
    #[serde(default)]
    review_requests: Vec<Value>,
    #[serde(default)]
    head_ref_oid: String,
    #[serde(default)]
    base_ref_name: String,
}

const FIELDS: &str = "number,url,state,title,isDraft,statusCheckRollup,headRefOid,reviewDecision,latestReviews,reviewRequests";
/// Asking for these makes GitHub work out mergeability, so the footer's poll
/// leaves them out.
const MERGE_FIELDS: &str = "mergeable,mergeStateStatus,baseRefName";

/// The pull request for `cwd`'s current branch — `gh` prefers an open one and
/// falls back to the newest merged/closed — or None when there is none, the
/// remote is not GitHub, or `gh` is missing or signed out.
#[tauri::command(async)]
pub fn branch_pull_request(cwd: String) -> Option<PullRequestInfo> {
    let mut pr = view_pull_request(&cwd, None, FIELDS)?;
    pr.head_merged = pr.state == "MERGED" && holds_every_commit(&cwd, &pr.merge.head);
    Some(pr)
}

/// Whether `head` is known here and HEAD has no commit beyond it. A commit git
/// can't find proves nothing, so it answers false.
fn holds_every_commit(cwd: &str, head: &str) -> bool {
    !head.is_empty()
        && crate::git::git_out(cwd, &["rev-list", "--count", &format!("{head}..HEAD")])
            .is_ok_and(|count| count.trim() == "0")
}

/// `branch_pull_request` with `merge` filled in.
pub(crate) fn branch_pull_request_with_merge(cwd: &str) -> Option<PullRequestInfo> {
    view_pull_request(cwd, None, &format!("{FIELDS},{MERGE_FIELDS}"))
}

/// Pull request `number` with `merge` filled in, whatever branch `cwd` is on.
pub(crate) fn pull_request_with_merge(cwd: &str, number: u64) -> Option<PullRequestInfo> {
    view_pull_request(cwd, Some(number), &format!("{FIELDS},{MERGE_FIELDS}"))
}

/// Pull request `number`, or the current branch's without one.
fn view_pull_request(cwd: &str, number: Option<u64>, fields: &str) -> Option<PullRequestInfo> {
    if let Some(repo) = crate::githost::gitlab(cwd) {
        return match number {
            Some(iid) => crate::gitlab_mr::merge_request(cwd, &repo, iid),
            None => crate::gitlab_mr::branch_merge_request(cwd, &repo),
        };
    }
    let number = number.map(|n| n.to_string());
    let mut args = vec!["pr", "view"];
    args.extend(number.as_deref());
    args.extend(["--json", fields]);
    gh_out(cwd, &args)
        .ok()
        .and_then(|json| parse_pull_request(&json))
}

/// Keeps `gh` from prompting or printing update notices.
pub(crate) const GH_QUIET: [(&str, &str); 2] =
    [("GH_PROMPT_DISABLED", "1"), ("GH_NO_UPDATE_NOTIFIER", "1")];

/// `gh` in `cwd` without prompts or update notices. A local checkout without
/// `gh` installed fails before anything is spawned.
pub(crate) fn gh_command(cwd: &str, args: &[&str]) -> Result<std::process::Command, String> {
    let local = crate::sshexec::remote_project_for_path(cwd).is_none();
    if local && !crate::git::check_ghcli() {
        return Err("Install the GitHub CLI (gh) to read pull requests and issues".into());
    }
    Ok(crate::git::tool_command(cwd, "gh", args, &GH_QUIET))
}

/// Run `gh_command`: trimmed stdout on success, trimmed stderr on error.
pub(crate) fn gh_out(cwd: &str, args: &[&str]) -> Result<String, String> {
    crate::git::command_out(gh_command(cwd, args)?, "gh")
}

fn parse_pull_request(json: &str) -> Option<PullRequestInfo> {
    let pr = serde_json::from_str::<GhPullRequest>(json).ok()?;
    if pr.number == 0 || pr.url.is_empty() {
        return None;
    }
    let checks = checks_from_rollup(&pr.status_check_rollup);
    let fix_prompt = (pr.state == "OPEN")
        .then(|| crate::ci_prompt::for_pull_request(pr.number, &pr.url, &checks))
        .flatten();
    let decision = pr.review_decision.unwrap_or_default();
    let review = (pr.state == "OPEN")
        .then(|| {
            crate::pull_request_approval::review(&decision, &pr.latest_reviews, &pr.review_requests)
        })
        .flatten();
    Some(PullRequestInfo {
        number: pr.number,
        url: pr.url,
        state: pr.state,
        title: pr.title,
        is_draft: pr.is_draft,
        head_merged: false,
        checks,
        merge: MergeReadiness {
            mergeable: pr.mergeable,
            state: pr.merge_state_status,
            review: decision,
            head: pr.head_ref_oid,
            base: pr.base_ref_name,
        },
        fix_prompt,
        host: None,
        review,
    })
}

/// One row per check, the newest run of each: a re-run or a second trigger
/// (push and pull_request) lists the same check again.
pub(crate) fn checks_from_rollup(rollup: &[Value]) -> Vec<PrCheck> {
    let mut newest: Vec<(String, PrCheck)> = Vec::new();
    for item in rollup {
        let Some((started, check)) = rollup_check(item) else {
            continue;
        };
        match newest
            .iter_mut()
            .find(|(_, seen)| seen.name == check.name && seen.workflow == check.workflow)
        {
            Some(slot) if slot.0 <= started => *slot = (started, check),
            Some(_) => {}
            None => newest.push((started, check)),
        }
    }
    newest.into_iter().map(|(_, check)| check).collect()
}

fn rollup_check(item: &Value) -> Option<(String, PrCheck)> {
    let text = |k: &str| item.get(k).and_then(Value::as_str).unwrap_or_default();
    let (name, state, url) = if text("__typename") == "StatusContext" {
        (
            text("context"),
            status_context_state(text("state")),
            text("targetUrl"),
        )
    } else {
        (
            text("name"),
            check_run_state(text("status"), text("conclusion")),
            text("detailsUrl"),
        )
    };
    if name.is_empty() {
        return None;
    }
    Some((
        text("startedAt").to_string(),
        PrCheck {
            name: name.to_string(),
            workflow: text("workflowName").to_string(),
            state,
            url: url.to_string(),
            commit: None,
            started_at: when(text("startedAt")).filter(|_| text("status") != "QUEUED"),
            completed_at: when(text("completedAt")),
        },
    ))
}

/// `gh` writes a time that hasn't come as the year 1.
fn when(text: &str) -> Option<String> {
    (!text.is_empty() && !text.starts_with("0001-")).then(|| text.to_string())
}

fn check_run_state(status: &str, conclusion: &str) -> &'static str {
    if status != "COMPLETED" {
        return "pending";
    }
    match conclusion {
        "SUCCESS" => "pass",
        "NEUTRAL" | "SKIPPED" | "CANCELLED" => "skipped",
        "" => "pending",
        _ => "fail",
    }
}

fn status_context_state(state: &str) -> &'static str {
    match state {
        "SUCCESS" => "pass",
        "FAILURE" | "ERROR" => "fail",
        _ => "pending",
    }
}

#[cfg(test)]
mod tests {
    use super::{parse_pull_request, MergeReadiness, PrCheck, PullRequestInfo};

    #[test]
    fn parses_gh_pr_view_json() {
        let json = r#"{"isDraft":false,"number":42,"state":"OPEN","title":"Add footer link","url":"https://github.com/o/r/pull/42"}"#;
        assert_eq!(
            parse_pull_request(json),
            Some(PullRequestInfo {
                number: 42,
                url: "https://github.com/o/r/pull/42".into(),
                state: "OPEN".into(),
                title: "Add footer link".into(),
                is_draft: false,
                head_merged: false,
                checks: vec![],
                merge: MergeReadiness::default(),
                fix_prompt: None,
                host: None,
                review: None,
            })
        );
    }

    #[test]
    fn reads_how_github_stands_on_merging() {
        let json = r#"{"number":42,"state":"OPEN","title":"t","url":"https://github.com/o/r/pull/42","mergeable":"MERGEABLE","mergeStateStatus":"CLEAN","reviewDecision":"APPROVED","headRefOid":"9e7d031","baseRefName":"main"}"#;
        assert_eq!(
            parse_pull_request(json).unwrap().merge,
            MergeReadiness {
                mergeable: "MERGEABLE".into(),
                state: "CLEAN".into(),
                review: "APPROVED".into(),
                head: "9e7d031".into(),
                base: "main".into(),
            }
        );
        assert_eq!(
            parse_pull_request(json).unwrap().review.unwrap().state,
            "approved"
        );
        let unreviewed = r#"{"number":42,"state":"OPEN","title":"t","url":"https://github.com/o/r/pull/42","reviewDecision":null}"#;
        assert_eq!(parse_pull_request(unreviewed).unwrap().merge.review, "");
        assert_eq!(parse_pull_request(unreviewed).unwrap().review, None);
    }

    #[test]
    fn draft_defaults_to_false_when_gh_omits_it() {
        let json =
            r#"{"number":7,"state":"MERGED","title":"t","url":"https://github.com/o/r/pull/7"}"#;
        assert!(!parse_pull_request(json).unwrap().is_draft);
    }

    #[test]
    fn rejects_empty_malformed_or_numberless_output() {
        assert_eq!(parse_pull_request(""), None);
        assert_eq!(parse_pull_request("no pull requests found"), None);
        assert_eq!(
            parse_pull_request(
                r#"{"number":0,"state":"OPEN","title":"","url":"https://x/pull/0"}"#
            ),
            None
        );
        assert_eq!(
            parse_pull_request(r#"{"number":3,"state":"OPEN","title":"","url":""}"#),
            None
        );
    }

    fn check(name: &str, workflow: &str, state: &'static str, url: &str) -> PrCheck {
        PrCheck {
            name: name.into(),
            workflow: workflow.into(),
            state,
            url: url.into(),
            commit: None,
            ..Default::default()
        }
    }

    fn untimed(json: &str) -> Vec<PrCheck> {
        let checks = parse_pull_request(json).unwrap().checks;
        checks
            .into_iter()
            .map(|c| PrCheck {
                started_at: None,
                completed_at: None,
                ..c
            })
            .collect()
    }

    #[test]
    fn a_check_says_when_it_ran_once_it_has_started() {
        let json = r#"{"number":5,"state":"OPEN","title":"t","url":"https://github.com/o/r/pull/5","statusCheckRollup":[
            {"__typename":"CheckRun","name":"lint","status":"COMPLETED","conclusion":"SUCCESS","startedAt":"2026-10-29T10:00:00Z","completedAt":"2026-10-29T10:00:22Z"},
            {"__typename":"CheckRun","name":"test","status":"IN_PROGRESS","conclusion":"","startedAt":"2026-10-29T10:00:00Z","completedAt":"0001-01-01T00:00:00Z"},
            {"__typename":"CheckRun","name":"build","status":"QUEUED","conclusion":"","startedAt":"2026-10-29T10:00:00Z","completedAt":"0001-01-01T00:00:00Z"}
        ]}"#;
        let times: Vec<_> = parse_pull_request(json)
            .unwrap()
            .checks
            .into_iter()
            .map(|c| (c.started_at.is_some(), c.completed_at.is_some()))
            .collect();
        assert_eq!(times, vec![(true, true), (true, false), (false, false)]);
    }

    #[test]
    fn reads_check_runs_and_status_contexts() {
        let json = r#"{"isDraft":false,"number":142,"state":"OPEN","title":"t","url":"https://github.com/o/r/pull/142","statusCheckRollup":[
            {"__typename":"CheckRun","name":"test (ubuntu-latest)","workflowName":"CI","status":"COMPLETED","conclusion":"FAILURE","startedAt":"2026-10-29T10:00:00Z","detailsUrl":"https://github.com/o/r/actions/runs/11/job/21"},
            {"__typename":"CheckRun","name":"lint","workflowName":"CI","status":"IN_PROGRESS","conclusion":"","startedAt":"2026-10-29T10:00:00Z","detailsUrl":"https://github.com/o/r/actions/runs/11/job/22"},
            {"__typename":"CheckRun","name":"build","workflowName":"CI","status":"COMPLETED","conclusion":"SUCCESS","startedAt":"2026-10-29T10:00:00Z","detailsUrl":"https://github.com/o/r/actions/runs/11/job/23"},
            {"__typename":"CheckRun","name":"docs","workflowName":"CI","status":"COMPLETED","conclusion":"SKIPPED","startedAt":"2026-10-29T10:00:00Z","detailsUrl":""},
            {"__typename":"StatusContext","context":"vercel","state":"PENDING","startedAt":"2026-10-29T10:00:00Z","targetUrl":"https://vercel.com/x"},
            {"__typename":"StatusContext","context":"codecov","state":"ERROR","startedAt":"2026-10-29T10:00:00Z","targetUrl":""}
        ]}"#;
        assert_eq!(
            untimed(json),
            vec![
                check(
                    "test (ubuntu-latest)",
                    "CI",
                    "fail",
                    "https://github.com/o/r/actions/runs/11/job/21"
                ),
                check(
                    "lint",
                    "CI",
                    "pending",
                    "https://github.com/o/r/actions/runs/11/job/22"
                ),
                check(
                    "build",
                    "CI",
                    "pass",
                    "https://github.com/o/r/actions/runs/11/job/23"
                ),
                check("docs", "CI", "skipped", ""),
                check("vercel", "", "pending", "https://vercel.com/x"),
                check("codecov", "", "fail", ""),
            ]
        );
    }

    #[test]
    fn a_rerun_replaces_the_earlier_run_of_the_same_check() {
        let json = r#"{"number":5,"state":"OPEN","title":"t","url":"https://github.com/o/r/pull/5","statusCheckRollup":[
            {"__typename":"CheckRun","name":"test","workflowName":"CI","status":"COMPLETED","conclusion":"SUCCESS","startedAt":"2026-10-29T11:00:00Z","detailsUrl":"https://x/runs/2/job/2"},
            {"__typename":"CheckRun","name":"test","workflowName":"CI","status":"COMPLETED","conclusion":"FAILURE","startedAt":"2026-10-29T10:00:00Z","detailsUrl":"https://x/runs/1/job/1"},
            {"__typename":"CheckRun","name":"test","workflowName":"Nightly","status":"COMPLETED","conclusion":"FAILURE","startedAt":"2026-10-29T09:00:00Z","detailsUrl":"https://x/runs/3/job/3"}
        ]}"#;
        assert_eq!(
            untimed(json),
            vec![
                check("test", "CI", "pass", "https://x/runs/2/job/2"),
                check("test", "Nightly", "fail", "https://x/runs/3/job/3"),
            ]
        );
    }

    #[test]
    fn a_pull_request_without_checks_has_none() {
        let json = r#"{"number":9,"state":"OPEN","title":"t","url":"https://github.com/o/r/pull/9","statusCheckRollup":[]}"#;
        assert!(parse_pull_request(json).unwrap().checks.is_empty());
    }

    #[test]
    fn a_conflict_shows_in_either_field() {
        let readiness = |mergeable: &str, state: &str| MergeReadiness {
            mergeable: mergeable.into(),
            state: state.into(),
            ..Default::default()
        };
        assert!(readiness("CONFLICTING", "UNKNOWN").conflicts());
        assert!(readiness("UNKNOWN", "DIRTY").conflicts());
        assert!(!readiness("MERGEABLE", "CLEAN").conflicts());
    }
}
