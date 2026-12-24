// How long each check usually takes, from the last runs that passed: what a
// running check's time is shown against. Read only when someone looks at a list
// with something still running, and kept a while, since it moves slowly.
use crate::pull_request::gh_out;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

const KEEP_FOR: Duration = Duration::from_secs(60 * 60);

/// The last merged pull requests, and the default branch for repositories that
/// push straight to it.
const QUERY: &str = "query($owner:String!,$name:String!){repository(owner:$owner,name:$name){pullRequests(last:8,states:MERGED){nodes{commits(last:1){nodes{commit{...Runs}}}}} defaultBranchRef{target{... on Commit{history(first:8){nodes{...Runs}}}}}}} fragment Runs on Commit{statusCheckRollup{contexts(first:60){nodes{... on CheckRun{name conclusion startedAt completedAt checkSuite{workflowRun{workflow{name}}}}}}}}";

/// How long a check of this name usually takes to pass.
#[derive(Serialize, Debug, PartialEq, Clone)]
pub struct UsualTime {
    pub workflow: String,
    pub name: String,
    pub seconds: u64,
}

/// One finished run: the check it was, and how long it took.
pub(crate) struct Timed {
    pub workflow: String,
    pub name: String,
    pub seconds: u64,
}

type Cache = HashMap<String, (Instant, Vec<UsualTime>)>;

fn cache() -> &'static Mutex<Cache> {
    static CACHE: OnceLock<Mutex<Cache>> = OnceLock::new();
    CACHE.get_or_init(Default::default)
}

/// The usual time of each check in `cwd`'s repository; empty when it can't be read.
#[tauri::command(async)]
pub fn usual_check_times(cwd: String) -> Vec<UsualTime> {
    if let Some(times) = known(&cwd) {
        return times;
    }
    let runs = match crate::githost::gitlab(&cwd) {
        Some(repo) => crate::gitlab_ci::passed_jobs(&cwd, &repo),
        None => github_runs(&cwd),
    };
    let Ok(runs) = runs else { return Vec::new() };
    let times = medians(runs);
    let mut cache = cache().lock().unwrap();
    cache.retain(|_, (at, _)| at.elapsed() < KEEP_FOR);
    cache.insert(cwd, (Instant::now(), times.clone()));
    times
}

/// `usual_check_times` as already read, without asking anyone.
pub(crate) fn known(cwd: &str) -> Option<Vec<UsualTime>> {
    let cache = cache().lock().unwrap();
    let (at, times) = cache.get(cwd)?;
    (at.elapsed() < KEEP_FOR).then(|| times.clone())
}

fn github_runs(cwd: &str) -> Result<Vec<Timed>, String> {
    let query = format!("query={QUERY}");
    let json = gh_out(
        cwd,
        &[
            "api",
            "graphql",
            "-F",
            "owner={owner}",
            "-F",
            "name={repo}",
            "-f",
            &query,
        ],
    )?;
    Ok(parse_runs(&json))
}

fn parse_runs(json: &str) -> Vec<Timed> {
    let v: Value = serde_json::from_str(json).unwrap_or_default();
    let list = |node: &Value, at: &str| -> Vec<Value> {
        node.pointer(at)
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default()
    };
    let mut commits = list(&v, "/data/repository/defaultBranchRef/target/history/nodes");
    for pr in list(&v, "/data/repository/pullRequests/nodes") {
        commits.extend(pr.pointer("/commits/nodes/0/commit").cloned());
    }
    commits
        .iter()
        .flat_map(|commit| list(commit, "/statusCheckRollup/contexts/nodes"))
        .filter_map(|run| timed(&run))
        .collect()
}

fn timed(run: &Value) -> Option<Timed> {
    let text = |k: &str| run.get(k).and_then(Value::as_str).unwrap_or_default();
    if text("conclusion") != "SUCCESS" {
        return None;
    }
    Some(Timed {
        workflow: run
            .pointer("/checkSuite/workflowRun/workflow/name")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string(),
        name: text("name").to_string(),
        seconds: seconds_between(text("startedAt"), text("completedAt"))?,
    })
}

fn seconds_between(from: &str, to: &str) -> Option<u64> {
    let at = |text| chrono::DateTime::parse_from_rfc3339(text).ok();
    u64::try_from((at(to)? - at(from)?).num_seconds()).ok()
}

/// The middle run of each check, so one stuck runner doesn't move it. A check
/// that took no time at all says nothing.
fn medians(runs: Vec<Timed>) -> Vec<UsualTime> {
    let mut by_check: HashMap<(String, String), Vec<u64>> = HashMap::new();
    for run in runs.into_iter().filter(|run| run.seconds > 0) {
        by_check
            .entry((run.workflow, run.name))
            .or_default()
            .push(run.seconds);
    }
    let mut times: Vec<UsualTime> = by_check
        .into_iter()
        .map(|((workflow, name), mut seconds)| {
            seconds.sort_unstable();
            UsualTime {
                workflow,
                name,
                seconds: seconds[seconds.len() / 2],
            }
        })
        .collect();
    times.sort_by(|a, b| (&a.workflow, &a.name).cmp(&(&b.workflow, &b.name)));
    times
}

#[cfg(test)]
#[path = "ci_durations_tests.rs"]
mod tests;
