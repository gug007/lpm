//! A project's open pull requests for its Pull requests tab: the ones waiting
//! for the user's review, their own and everyone else's, each with the project
//! or worktree that already has its branch. Read in one GitHub request, and
//! GitHub only.
use crate::pr_worktree::Checkouts;
use crate::pull_request::{checks_from_rollup, gh_out};
use crate::pull_request_approval::{review, PrReview};
use crate::pull_stacks::{places, Link, StackPlace};
use crate::ttl_cache::TtlCache;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::time::Duration;

/// Coming back to the tab asks again after this long.
const FRESH: Duration = Duration::from_secs(30);

const QUERY: &str = "\
fragment Pull on PullRequest{number title url isDraft createdAt headRefName baseRefName isCrossRepository \
changedFiles additions deletions \
author{login} reviewThreads(first:100){nodes{isResolved}} \
reviewDecision latestReviews(first:20){nodes{state author{login}}} \
reviewRequests(first:20){nodes{requestedReviewer{__typename ...on User{login} ...on Team{slug}}}} \
commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100){nodes{__typename \
...on CheckRun{name status conclusion startedAt checkSuite{workflowRun{workflow{name}}}} \
...on StatusContext{context state createdAt}}}}}}}}\
query($owner:String!,$repo:String!,$requested:String!,$mine:String!){\
requested:search(query:$requested,type:ISSUE,first:50){nodes{...Pull}}\
mine:search(query:$mine,type:ISSUE,first:50){nodes{...Pull}}\
repository(owner:$owner,name:$repo){pullRequests(states:OPEN,first:50,\
orderBy:{field:CREATED_AT,direction:DESC}){totalCount nodes{...Pull}}}}";

#[derive(Serialize, Debug, PartialEq, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub enum PullsProblem {
    NotOnGitHub,
    GitLab,
    NoCli,
    SignedOut,
}

#[derive(Serialize, Debug, PartialEq, Clone, Default)]
pub struct PullChecks {
    pub failed: usize,
    pub pending: usize,
    pub passed: usize,
}

#[derive(Serialize, Debug, PartialEq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPull {
    pub number: u64,
    pub title: String,
    pub url: String,
    pub author: String,
    pub branch: String,
    /// The branch it merges into.
    pub base: String,
    pub is_draft: bool,
    pub from_fork: bool,
    /// Unix seconds.
    pub created_at: i64,
    pub checks: PullChecks,
    /// Review conversations nobody has resolved.
    pub open_comments: usize,
    pub changed_files: u64,
    pub additions: u64,
    pub deletions: u64,
    pub review_requested: bool,
    pub mine: bool,
    /// The project, this one or a copy of it, that has its branch checked out.
    pub checked_out_in: Option<String>,
    /// Where it stands among the ones built on one another.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stack: Option<StackPlace>,
    /// None when nobody was asked and nobody has reviewed.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub review: Option<PrReview>,
}

#[derive(Serialize, Debug, PartialEq, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPulls {
    pub problem: Option<PullsProblem>,
    pub pulls: Vec<ProjectPull>,
    /// Every open one, which can be more than `pulls` holds.
    pub total: u64,
    /// False for an SSH project, whose worktrees lpm doesn't make.
    pub can_check_out: bool,
}

impl ProjectPulls {
    fn stopped_by(problem: PullsProblem) -> Self {
        Self {
            problem: Some(problem),
            pulls: Vec::new(),
            total: 0,
            can_check_out: false,
        }
    }
}

/// `project`'s open pull requests, newest first. `fresh` asks GitHub again.
#[tauri::command(async)]
pub fn project_pull_requests(
    project: String,
    cwd: String,
    fresh: Option<bool>,
) -> Result<ProjectPulls, String> {
    static LISTS: TtlCache<String, ProjectPulls> = TtlCache::new(FRESH);
    if let Some(problem) = problem_before_asking(&cwd) {
        return Ok(ProjectPulls::stopped_by(problem));
    }
    if fresh == Some(true) {
        LISTS.forget(&cwd);
    }
    let mut list = match LISTS.try_get_or(cwd.clone(), || read(&cwd)) {
        Ok(list) => list,
        Err(e) if signed_out(&e) => return Ok(ProjectPulls::stopped_by(PullsProblem::SignedOut)),
        Err(e) => return Err(e),
    };
    let checkouts = Checkouts::of(&project, &cwd);
    list.can_check_out = checkouts.local;
    for pull in &mut list.pulls {
        pull.checked_out_in = checkouts.holding(pull.number, &pull.branch, pull.from_fork);
    }
    Ok(list)
}

fn problem_before_asking(cwd: &str) -> Option<PullsProblem> {
    if crate::githost::gitlab(cwd).is_some() {
        return Some(PullsProblem::GitLab);
    }
    if !crate::githost::on_github(cwd) {
        return Some(PullsProblem::NotOnGitHub);
    }
    let local = crate::sshexec::remote_project_for_path(cwd).is_none();
    (local && !crate::git::check_ghcli()).then_some(PullsProblem::NoCli)
}

/// Whether gh or glab failed because nobody is signed in to it.
pub(crate) fn signed_out(error: &str) -> bool {
    [
        "auth login",
        "Bad credentials",
        "HTTP 401",
        "401 Unauthorized",
    ]
    .iter()
    .any(|sign| error.contains(sign))
}

fn read(cwd: &str) -> Result<ProjectPulls, String> {
    let json = gh_out(
        cwd,
        &[
            "api",
            "graphql",
            "-F",
            "owner={owner}",
            "-F",
            "repo={repo}",
            "-F",
            "requested=repo:{owner}/{repo} is:pr is:open review-requested:@me",
            "-F",
            "mine=repo:{owner}/{repo} is:pr is:open author:@me",
            "-f",
            &format!("query={QUERY}"),
        ],
    )?;
    parse(&json)
}

#[derive(Deserialize)]
struct Reply {
    data: Data,
}

#[derive(Deserialize)]
struct Data {
    requested: Nodes,
    mine: Nodes,
    repository: Repository,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Repository {
    pull_requests: Nodes,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Nodes {
    #[serde(default)]
    total_count: u64,
    nodes: Vec<Value>,
}

fn parse(json: &str) -> Result<ProjectPulls, String> {
    let data = serde_json::from_str::<Reply>(json)
        .map_err(|e| format!("Couldn't read GitHub's answer: {e}"))?
        .data;
    let open = data.repository.pull_requests;
    let mut pulls: BTreeMap<u64, ProjectPull> = BTreeMap::new();
    let mut add = |nodes: &[Value], mark: fn(&mut ProjectPull)| {
        for pull in nodes.iter().filter_map(pull_of) {
            mark(pulls.entry(pull.number).or_insert(pull));
        }
    };
    add(&data.requested.nodes, |p| p.review_requested = true);
    add(&data.mine.nodes, |p| p.mine = true);
    add(&open.nodes, |_| {});
    let mut pulls: Vec<ProjectPull> = pulls.into_values().rev().collect();
    let links: Vec<Link> = pulls
        .iter()
        .map(|p| Link {
            number: p.number,
            branch: &p.branch,
            base: &p.base,
            from_fork: p.from_fork,
        })
        .collect();
    let mut stacks = places(&links);
    for pull in &mut pulls {
        pull.stack = stacks.remove(&pull.number);
    }
    Ok(ProjectPulls {
        problem: None,
        total: open.total_count.max(pulls.len() as u64),
        pulls,
        can_check_out: false,
    })
}

fn pull_of(node: &Value) -> Option<ProjectPull> {
    let text = |path: &str| {
        node.pointer(path)
            .and_then(Value::as_str)
            .unwrap_or_default()
    };
    let flag = |path: &str| node.pointer(path) == Some(&Value::Bool(true));
    let count = |key: &str| node.get(key).and_then(Value::as_u64).unwrap_or(0);
    let number = node.get("number").and_then(Value::as_u64)?;
    Some(ProjectPull {
        number,
        title: text("/title").to_string(),
        url: text("/url").to_string(),
        // GitHub leaves out an author whose account is gone.
        author: Some(text("/author/login"))
            .filter(|login| !login.is_empty())
            .unwrap_or("ghost")
            .to_string(),
        branch: text("/headRefName").to_string(),
        base: text("/baseRefName").to_string(),
        is_draft: flag("/isDraft"),
        from_fork: flag("/isCrossRepository"),
        created_at: chrono::DateTime::parse_from_rfc3339(text("/createdAt"))
            .map(|at| at.timestamp())
            .unwrap_or(0),
        checks: checks_of(node),
        open_comments: list(node, "/reviewThreads/nodes")
            .iter()
            .filter(|thread| thread.get("isResolved") == Some(&Value::Bool(false)))
            .count(),
        changed_files: count("changedFiles"),
        additions: count("additions"),
        deletions: count("deletions"),
        review_requested: false,
        mine: false,
        checked_out_in: None,
        stack: None,
        review: review_of(node),
    })
}

fn list<'a>(node: &'a Value, path: &str) -> &'a [Value] {
    node.pointer(path)
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or_default()
}

/// Told the way the sidebar row tells the branch's own.
fn review_of(node: &Value) -> Option<PrReview> {
    let asked: Vec<Value> = list(node, "/reviewRequests/nodes")
        .iter()
        .filter_map(|request| request.get("requestedReviewer").cloned())
        .collect();
    let decision = node.get("reviewDecision").and_then(Value::as_str);
    review(
        decision.unwrap_or_default(),
        list(node, "/latestReviews/nodes"),
        &asked,
    )
}

/// Counted the way the footer counts the branch's own pull request.
fn checks_of(node: &Value) -> PullChecks {
    let rollup: Vec<Value> = list(
        node,
        "/commits/nodes/0/commit/statusCheckRollup/contexts/nodes",
    )
    .iter()
    .map(as_gh_lists_it)
    .collect();
    let mut counts = PullChecks::default();
    for check in checks_from_rollup(&rollup) {
        match check.state {
            "fail" => counts.failed += 1,
            "pending" => counts.pending += 1,
            "pass" => counts.passed += 1,
            _ => {}
        }
    }
    counts
}

/// `gh pr view` lifts a check's workflow and start to the top; the API doesn't.
fn as_gh_lists_it(context: &Value) -> Value {
    let mut context = context.clone();
    let workflow = context
        .pointer("/checkSuite/workflowRun/workflow/name")
        .cloned();
    let started = context
        .get("startedAt")
        .or(context.get("createdAt"))
        .cloned();
    if let Some(map) = context.as_object_mut() {
        map.insert("workflowName".into(), workflow.unwrap_or_default());
        map.insert("startedAt".into(), started.unwrap_or_default());
    }
    context
}

#[cfg(test)]
#[path = "pull_request_list_tests.rs"]
mod tests;
