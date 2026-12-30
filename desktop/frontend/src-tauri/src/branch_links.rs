// Where each branch in the branch menu lives on GitHub or GitLab, and its pull
// request, so a row can open either one on the web.
use crate::githost::{self, Forge, GitLabRepo};
use crate::ttl_cache::TtlCache;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::time::Duration;

/// A new pull request shows within a minute, without asking GitHub each time
/// the menu opens.
const PULLS_FRESH: Duration = Duration::from_secs(60);

#[derive(Serialize, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct BranchLinks {
    /// "github" or "gitlab"; empty when origin is on neither, so nothing links.
    pub kind: &'static str,
    /// The repository's web page, like https://github.com/acme/app.
    pub repo_url: String,
    pub local: Vec<LocalBranchLink>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LocalBranchLink {
    pub name: String,
    /// Its branch on origin: the one it tracks there, else the same name when
    /// origin has one. Empty when origin has none.
    pub remote_name: String,
    /// The branch it tracked is gone from origin, as after a merged pull
    /// request deleted it.
    pub gone: bool,
}

#[derive(Serialize, Debug, PartialEq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BranchPull {
    pub branch: String,
    pub number: u64,
    pub url: String,
    /// OPEN, MERGED or CLOSED.
    pub state: String,
    pub is_draft: bool,
    pub title: String,
    /// The branch's other pull requests, newest first.
    pub others: Vec<u64>,
}

#[tauri::command(async)]
pub fn branch_links(cwd: String) -> BranchLinks {
    let Some((kind, repo_url)) = web_repo(&cwd) else {
        return BranchLinks::default();
    };
    let heads = crate::git::git_out(
        &cwd,
        &[
            "for-each-ref",
            "--format=%(refname:lstrip=2)%00%(upstream:lstrip=2)%00%(upstream:track)",
            "refs/heads",
        ],
    )
    .unwrap_or_default();
    let origin = crate::git::git_out(
        &cwd,
        &[
            "for-each-ref",
            "--format=%(refname:lstrip=2)",
            "refs/remotes/origin",
        ],
    )
    .unwrap_or_default();
    BranchLinks {
        kind,
        repo_url,
        local: local_links(&heads, &origin),
    }
}

/// The newest pull request of each branch, an open one first, as `gh pr view`
/// picks for the checked-out branch. Empty without the CLI or a sign-in.
#[tauri::command(async)]
pub fn branch_pulls(cwd: String) -> Vec<BranchPull> {
    static KEPT: TtlCache<String, Vec<BranchPull>> = TtlCache::new(PULLS_FRESH);
    KEPT.get_or(cwd.clone(), || match githost::forge(&cwd) {
        Forge::GitLab(repo) => gitlab_pulls(&cwd, &repo),
        Forge::GitHub => github_pulls(&cwd),
    })
}

pub(crate) fn web_repo(cwd: &str) -> Option<(&'static str, String)> {
    match githost::forge(cwd) {
        Forge::GitLab(repo) => Some(("gitlab", format!("https://{}/{}", repo.host, repo.path))),
        Forge::GitHub => {
            let url = crate::git::git_out(cwd, &["remote", "get-url", "origin"]).ok()?;
            github_web(&url).map(|page| ("github", page))
        }
    }
}

/// An origin on a GitHub host, as its web page. Any other host would get
/// GitHub's paths wrong, and a host without a dot is an ssh alias with no page.
fn github_web(origin: &str) -> Option<String> {
    let (host, path) = githost::origin_parts(origin)?;
    let name = host.to_lowercase();
    (name.contains("github") && name.contains('.')).then(|| format!("https://{host}/{path}"))
}

fn local_links(heads: &str, origin_refs: &str) -> Vec<LocalBranchLink> {
    let on_origin: HashSet<&str> = origin_refs
        .lines()
        .filter_map(|r| r.trim().strip_prefix("origin/"))
        .filter(|name| !name.is_empty() && *name != "HEAD")
        .collect();
    heads
        .lines()
        .filter_map(|line| {
            let mut parts = line.split('\u{0}');
            let name = parts.next()?.trim();
            if name.is_empty() {
                return None;
            }
            let upstream = parts.next().unwrap_or_default().trim();
            let track = parts.next().unwrap_or_default();
            let (remote_name, gone) =
                match upstream.strip_prefix("origin/").filter(|n| !n.is_empty()) {
                    Some(tracked) => (tracked.to_string(), track.contains("gone")),
                    None if on_origin.contains(name) => (name.to_string(), false),
                    None => (String::new(), false),
                };
            Some(LocalBranchLink {
                name: name.to_string(),
                remote_name,
                gone,
            })
        })
        .collect()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GhListed {
    number: u64,
    head_ref_name: String,
    state: String,
    #[serde(default)]
    is_draft: bool,
    url: String,
    title: String,
    #[serde(default)]
    is_cross_repository: bool,
}

fn github_pulls(cwd: &str) -> Vec<BranchPull> {
    crate::pull_request::gh_out(
        cwd,
        &[
            "pr",
            "list",
            "--state",
            "all",
            "--limit",
            "200",
            "--json",
            "number,headRefName,state,isDraft,url,title,isCrossRepository",
        ],
    )
    .map(|json| parse_github(&json))
    .unwrap_or_default()
}

/// A fork's pull request can share a branch name with one here, so only the
/// repository's own count.
fn parse_github(json: &str) -> Vec<BranchPull> {
    let listed: Vec<GhListed> = serde_json::from_str(json).unwrap_or_default();
    by_branch(
        listed
            .into_iter()
            .filter(|p| p.number > 0 && !p.is_cross_repository)
            .map(|p| BranchPull {
                branch: p.head_ref_name,
                number: p.number,
                url: p.url,
                state: p.state,
                is_draft: p.is_draft,
                title: p.title,
                others: Vec::new(),
            }),
    )
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct GlListed {
    iid: u64,
    web_url: String,
    state: String,
    title: String,
    draft: bool,
    work_in_progress: bool,
    source_branch: String,
    source_project_id: u64,
    target_project_id: u64,
}

fn gitlab_pulls(cwd: &str, repo: &GitLabRepo) -> Vec<BranchPull> {
    let list = "merge_requests?state=all&order_by=created_at&sort=desc&per_page=100";
    githost::glab_api(cwd, repo, list, &[])
        .map(|json| parse_gitlab(&json))
        .unwrap_or_default()
}

fn parse_gitlab(json: &str) -> Vec<BranchPull> {
    let listed: Vec<GlListed> = serde_json::from_str(json).unwrap_or_default();
    by_branch(
        listed
            .into_iter()
            .filter(|mr| mr.iid > 0 && mr.source_project_id == mr.target_project_id)
            .map(|mr| {
                let draft = mr.draft || mr.work_in_progress;
                let state = match mr.state.as_str() {
                    "opened" => "OPEN",
                    "merged" => "MERGED",
                    _ => "CLOSED",
                };
                BranchPull {
                    title: crate::gitlab_mr::plain_title(&mr.title, draft).to_string(),
                    branch: mr.source_branch,
                    number: mr.iid,
                    url: mr.web_url,
                    state: state.into(),
                    is_draft: draft,
                    others: Vec::new(),
                }
            }),
    )
}

fn by_branch(pulls: impl Iterator<Item = BranchPull>) -> Vec<BranchPull> {
    let mut grouped: HashMap<String, Vec<BranchPull>> = HashMap::new();
    for pull in pulls {
        grouped.entry(pull.branch.clone()).or_default().push(pull);
    }
    let mut out: Vec<BranchPull> = grouped
        .into_values()
        .map(|mut all| {
            all.sort_by(|a, b| b.number.cmp(&a.number));
            let at = all.iter().position(|p| p.state == "OPEN").unwrap_or(0);
            let mut picked = all.remove(at);
            picked.others = all.iter().map(|p| p.number).collect();
            picked
        })
        .collect();
    out.sort_by(|a, b| a.branch.cmp(&b.branch));
    out
}

#[cfg(test)]
#[path = "branch_links_tests.rs"]
mod tests;
