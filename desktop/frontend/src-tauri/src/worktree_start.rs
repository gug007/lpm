//! Where a new worktree's branch starts: the commit its project is on, or the tip
//! of a branch picked for it.
use crate::git::{git_commit_count, git_default_branch, git_out, Branch};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;

/// This build takes `from` for a new worktree. An older one ignores it and starts
/// on the project's own commit.
pub const FEATURE: &str = "worktreeFrom";

/// The branch asked for, if one was.
pub(crate) fn picked(from: Option<&str>) -> Option<&str> {
    from.map(str::trim).filter(|name| !name.is_empty())
}

/// What Git starts the worktree at: `main`, `origin/main`, or origin's branch when
/// only origin has it. Its commit rather than its name, so nothing asked for is
/// read as an option and the new branch doesn't track someone else's.
pub(crate) fn commit(root: &Path, from: Option<&str>) -> Result<String, String> {
    let Some(name) = picked(from) else {
        return Ok("HEAD".into());
    };
    let cwd = root.to_string_lossy();
    ["refs/heads/", "refs/remotes/", "refs/remotes/origin/"]
        .iter()
        .find_map(|space| {
            let full = format!("{space}{name}");
            git_out(&cwd, &["show-ref", "--verify", "--hash", &full]).ok()
        })
        .map(|id| id.trim().to_string())
        .ok_or_else(|| format!("This project has no branch called {name}."))
}

/// How many commits origin's branch has that the local one of its name lacks, for
/// those that track it. One Git call, however many there are.
fn behind_origin(cwd: &str) -> HashMap<String, i64> {
    let format = "--format=%(refname:short)%00%(upstream:short)%00%(upstream:track,nobracket)";
    let out = git_out(cwd, &["for-each-ref", format, "refs/heads"]).unwrap_or_default();
    out.lines()
        .filter_map(|line| {
            let mut parts = line.split('\0');
            let (name, upstream, track) = (parts.next()?, parts.next()?, parts.next()?);
            if upstream.strip_prefix("origin/") != Some(name) {
                return None;
            }
            let behind = track.split(", ").find_map(|t| t.strip_prefix("behind "))?;
            Some((name.to_string(), behind.parse().ok()?))
        })
        .collect()
}

/// The branches as the phone's Start from lists them: a local one with how many
/// commits origin's has that it lacks, so the phone can offer origin's too.
pub(crate) fn listed(cwd: &str, branches: &[Branch]) -> Value {
    let mut list = json!(branches);
    let mut behind = behind_origin(cwd);
    let default = git_default_branch(cwd.into());
    let local = |b: &&Branch| b.remote.is_empty();
    if !behind.contains_key(&default) && branches.iter().filter(local).any(|b| b.name == default) {
        let count = git_commit_count(cwd.into(), default.clone(), format!("origin/{default}"));
        behind.insert(default, count);
    }
    for (at, branch) in branches
        .iter()
        .enumerate()
        .filter(|(_, b)| b.remote.is_empty())
    {
        if let Some(count) = behind.get(&branch.name).filter(|n| **n > 0) {
            list[at]["behind"] = json!(count);
        }
    }
    list
}

#[cfg(test)]
#[path = "worktree_start_tests.rs"]
mod tests;
