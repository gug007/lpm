//! Where a new worktree's branch starts: the commit its project is on, or the tip
//! of a branch picked for it.
use crate::git::{git_commit_count, git_default_branch, git_out, Branch};
use serde_json::{json, Value};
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

/// The branches as the phone's Start from lists them: the default one with how many
/// commits origin's has that it lacks, so the phone can offer origin's too.
pub(crate) fn listed(cwd: &str, branches: &[Branch]) -> Value {
    let mut list = json!(branches);
    let default = git_default_branch(cwd.into());
    let here = branches
        .iter()
        .position(|b| b.remote.is_empty() && b.name == default);
    if let Some(at) = here {
        let origin = format!("origin/{default}");
        let behind = git_commit_count(cwd.into(), default, origin);
        if behind > 0 {
            list[at]["behind"] = json!(behind);
        }
    }
    list
}

#[cfg(test)]
#[path = "worktree_start_tests.rs"]
mod tests;
