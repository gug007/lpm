//! Pull requests waiting on the review of whoever `gh` is signed in as, for the
//! phone: the list, one of them with its reviewers and discussion, and its
//! files' diffs, which need no checkout of its branch.
use crate::pr_inbox_stacks::in_stacks;
use crate::pull_request::{checks_from_rollup, gh_out, PrCheck};
use crate::pull_request_approval::reviewer;
use crate::pull_request_review::{discussion_on, line_comments, PullRequestDiscussion};
use crate::pull_stacks::StackPlace;
use crate::ttl_cache::TtlCache;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;

const LIST_FIELDS: &str =
    "number,title,author,additions,deletions,changedFiles,isDraft,statusCheckRollup";
const VIEW_FIELDS: &str = "number,title,url,body,author,additions,deletions,changedFiles,isDraft,state,headRefOid,baseRefName,headRefName,statusCheckRollup,latestReviews,reviewRequests,comments,reviews";
/// GitHub sends at most this many files a page; past it the phone says so.
const FILES_PAGE: usize = 100;
/// All the diffs of one reply together; files past it come without theirs.
const FILES_BYTES: usize = 3 * 1024 * 1024;
const LOGIN_FOR: Duration = Duration::from_secs(10 * 60);

#[derive(Deserialize, Default)]
#[serde(default)]
struct GhAuthor {
    login: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GhListed {
    number: u64,
    #[serde(default)]
    title: String,
    author: Option<GhAuthor>,
    #[serde(default)]
    additions: u64,
    #[serde(default)]
    deletions: u64,
    #[serde(default)]
    changed_files: u64,
    #[serde(default)]
    is_draft: bool,
    #[serde(default)]
    status_check_rollup: Vec<Value>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WaitingPr {
    pub number: u64,
    pub title: String,
    pub author: String,
    pub additions: u64,
    pub deletions: u64,
    pub changed_files: u64,
    pub is_draft: bool,
    /// "pass", "fail", "pending", or "none" without checks.
    pub checks: &'static str,
    /// Where it stands among the open ones built on one another.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stack: Option<StackPlace>,
}

/// The open pull requests in this repository whose review is asked of the
/// signed-in person, or of a team they're on; newest activity first, but one
/// built on another after it.
pub fn review_requests(cwd: &str) -> Result<Vec<WaitingPr>, String> {
    let json = gh_out(
        cwd,
        &[
            "pr",
            "list",
            "--search",
            "review-requested:@me sort:updated-desc",
            "--state",
            "open",
            "--limit",
            "50",
            "--json",
            LIST_FIELDS,
        ],
    )?;
    let waiting = parse_list(&json)?;
    if waiting.is_empty() {
        return Ok(waiting);
    }
    Ok(in_stacks(cwd, waiting))
}

pub(crate) fn parse_list(json: &str) -> Result<Vec<WaitingPr>, String> {
    let listed: Vec<GhListed> = serde_json::from_str(json).map_err(|e| e.to_string())?;
    Ok(listed
        .into_iter()
        .map(|p| WaitingPr {
            checks: checks_summary(&checks_from_rollup(&p.status_check_rollup)),
            number: p.number,
            title: p.title,
            author: login(p.author),
            additions: p.additions,
            deletions: p.deletions,
            changed_files: p.changed_files,
            is_draft: p.is_draft,
            stack: None,
        })
        .collect())
}

fn login(author: Option<GhAuthor>) -> String {
    crate::issues::author(author.map(|a| a.login))
}

pub(crate) fn checks_summary(checks: &[PrCheck]) -> &'static str {
    let any = |state: &str| checks.iter().any(|c| c.state == state);
    if any("fail") {
        "fail"
    } else if any("pending") {
        "pending"
    } else if any("pass") {
        "pass"
    } else {
        "none"
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GhView {
    number: u64,
    #[serde(default)]
    title: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    body: String,
    author: Option<GhAuthor>,
    #[serde(default)]
    additions: u64,
    #[serde(default)]
    deletions: u64,
    #[serde(default)]
    changed_files: u64,
    #[serde(default)]
    is_draft: bool,
    #[serde(default)]
    state: String,
    #[serde(default)]
    head_ref_oid: String,
    #[serde(default)]
    base_ref_name: String,
    #[serde(default)]
    head_ref_name: String,
    #[serde(default)]
    status_check_rollup: Vec<Value>,
    #[serde(default)]
    latest_reviews: Vec<Value>,
    #[serde(default)]
    review_requests: Vec<Value>,
}

#[derive(Serialize, Debug, PartialEq, Clone)]
pub struct Reviewer {
    pub login: String,
    /// "approved", "changes", "commented" or "waiting".
    pub state: &'static str,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PrDetails {
    pub number: u64,
    pub title: String,
    pub url: String,
    pub body: String,
    pub author: String,
    pub additions: u64,
    pub deletions: u64,
    pub changed_files: u64,
    pub is_draft: bool,
    pub state: String,
    /// The commit the review is left on, so notes land on the lines shown.
    pub head_sha: String,
    pub base: String,
    pub head: String,
    pub checks: &'static str,
    /// Whether the signed-in person opened it: GitHub lets them only comment.
    pub mine: bool,
    pub reviewers: Vec<Reviewer>,
}

/// Pull request `number` and its discussion.
pub fn details(
    cwd: &str,
    number: u64,
) -> Result<(PrDetails, Option<PullRequestDiscussion>), String> {
    std::thread::scope(|scope| {
        let viewer = scope.spawn(|| viewer_login(cwd));
        let lines = scope.spawn(|| line_comments(cwd, number));
        let json = gh_out(
            cwd,
            &["pr", "view", &number.to_string(), "--json", VIEW_FIELDS],
        )?;
        let viewer = viewer.join().unwrap_or_default();
        let details = parse_details(&json, &viewer)?;
        let discussion = discussion_on(&json, lines.join().unwrap_or_default()).ok();
        Ok((details, discussion))
    })
}

fn parse_details(json: &str, viewer: &str) -> Result<PrDetails, String> {
    let v: GhView = serde_json::from_str(json).map_err(|e| e.to_string())?;
    let author = login(v.author);
    Ok(PrDetails {
        checks: checks_summary(&checks_from_rollup(&v.status_check_rollup)),
        reviewers: reviewers(&v.latest_reviews, &v.review_requests),
        mine: !viewer.is_empty() && viewer.eq_ignore_ascii_case(&author),
        number: v.number,
        title: v.title,
        url: v.url,
        body: v.body.trim().to_string(),
        author,
        additions: v.additions,
        deletions: v.deletions,
        changed_files: v.changed_files,
        is_draft: v.is_draft,
        state: v.state,
        head_sha: v.head_ref_oid,
        base: v.base_ref_name,
        head: v.head_ref_name,
    })
}

/// Everyone still asked, then everyone who has reviewed, by their latest verdict.
pub(crate) fn reviewers(latest: &[Value], requests: &[Value]) -> Vec<Reviewer> {
    let mut out: Vec<Reviewer> = requests
        .iter()
        .filter_map(reviewer)
        .map(|login| Reviewer {
            login,
            state: "waiting",
        })
        .collect();
    for r in latest {
        let Some(login) = r.pointer("/author/login").and_then(Value::as_str) else {
            continue;
        };
        if login.is_empty() || out.iter().any(|o| o.login == login) {
            continue;
        }
        let state = match r.get("state").and_then(Value::as_str).unwrap_or_default() {
            "APPROVED" => "approved",
            "CHANGES_REQUESTED" => "changes",
            "COMMENTED" => "commented",
            _ => continue,
        };
        out.push(Reviewer {
            login: login.to_string(),
            state,
        });
    }
    out
}

/// Who `gh` is signed in as for this repository's host; empty when it can't say.
fn viewer_login(cwd: &str) -> String {
    static LOGINS: TtlCache<String, String> = TtlCache::new(LOGIN_FOR);
    LOGINS
        .try_get_or(cwd.to_string(), || {
            gh_out(cwd, &["api", "user", "--jq", ".login"])
        })
        .unwrap_or_default()
}

#[derive(Deserialize)]
struct GhFile {
    #[serde(default)]
    filename: String,
    #[serde(default)]
    previous_filename: Option<String>,
    #[serde(default)]
    status: String,
    #[serde(default)]
    additions: u64,
    #[serde(default)]
    deletions: u64,
    patch: Option<String>,
    /// The file's blob: the same until its text changes.
    sha: Option<String>,
    /// Ends in `?ref=<commit>`: the one the diff was made from.
    #[serde(default)]
    contents_url: String,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PrFile {
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub previous_path: Option<String>,
    /// "added", "modified", "deleted" or "renamed", as the phone's Changes names them.
    pub status: String,
    pub additions: u64,
    pub deletions: u64,
    /// Its hunks, without a header; empty for a binary file or one too big.
    pub diff: String,
    pub binary: bool,
    pub truncated: bool,
    /// GitHub, or this reply, left its diff out for size.
    pub too_big: bool,
    /// Names what the file holds, so a Viewed mark goes once that changes.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub contents: Option<String>,
}

#[derive(Serialize, Debug)]
pub struct PrFiles {
    pub files: Vec<PrFile>,
    /// It changes more files than one reply lists.
    pub more: bool,
    /// The commit these diffs are of. A review of them is left on it, so a push
    /// in the meantime can't move its notes onto other lines.
    pub commit: String,
}

/// The files pull request `number` changes, with their diffs as GitHub has them.
pub fn files(cwd: &str, number: u64) -> Result<PrFiles, String> {
    let endpoint = format!("repos/{{owner}}/{{repo}}/pulls/{number}/files?per_page={FILES_PAGE}");
    let json = gh_out(cwd, &["api", &endpoint])?;
    let mut read = parse_files(&json)?;
    if read.commit.is_empty() {
        let number = number.to_string();
        let head = [
            "pr",
            "view",
            &number,
            "--json",
            "headRefOid",
            "--jq",
            ".headRefOid",
        ];
        read.commit = gh_out(cwd, &head)?;
    }
    Ok(read)
}

/// The commit the listed files are of. A removed file names the one it was
/// removed from instead.
fn commit_of(listed: &[GhFile]) -> String {
    listed
        .iter()
        .filter(|f| f.status != "removed")
        .find_map(|f| f.contents_url.split_once("ref="))
        .map(|(_, commit)| commit.split('&').next().unwrap_or(commit).to_string())
        .unwrap_or_default()
}

fn parse_files(json: &str) -> Result<PrFiles, String> {
    let listed: Vec<GhFile> = serde_json::from_str(json).map_err(|e| e.to_string())?;
    let mut budget = FILES_BYTES;
    let commit = commit_of(&listed);
    let more = listed.len() >= FILES_PAGE;
    let files = listed
        .into_iter()
        .map(|f| {
            let changed = f.additions + f.deletions > 0;
            let (diff, truncated) = match &f.patch {
                Some(patch) if patch.len() <= budget => crate::remote::cap_git_diff(patch),
                _ => (String::new(), false),
            };
            budget = budget.saturating_sub(diff.len());
            let status = match f.status.as_str() {
                "removed" => "deleted",
                "renamed" | "added" => f.status.as_str(),
                _ => "modified",
            };
            PrFile {
                too_big: diff.is_empty() && changed,
                binary: f.patch.is_none() && !changed && f.status != "renamed",
                status: status.to_string(),
                previous_path: f.previous_filename.filter(|p| !p.is_empty()),
                path: f.filename,
                additions: f.additions,
                deletions: f.deletions,
                diff,
                truncated,
                contents: f.sha.filter(|sha| !sha.is_empty()),
            }
        })
        .collect();
    Ok(PrFiles {
        files,
        more,
        commit,
    })
}

#[cfg(test)]
#[path = "pr_inbox_tests.rs"]
mod tests;
