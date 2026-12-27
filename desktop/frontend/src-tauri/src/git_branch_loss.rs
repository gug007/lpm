//! What deleting a local branch would lose, for the dialog that asks first.
use serde::Serialize;

use crate::git::{git_default_branch, git_out};

#[derive(Serialize, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct BranchLoss {
    /// Commits on no other branch, remote or tag.
    pub count: usize,
    pub newest_subject: String,
    pub newest_date: i64,
    /// A branch that has everything on it; empty when none does.
    pub also_on: String,
}

impl BranchLoss {
    fn nothing(also_on: &str) -> Self {
        BranchLoss {
            also_on: also_on.to_string(),
            ..Default::default()
        }
    }
}

#[tauri::command(async)]
pub fn branch_loss(cwd: String, name: String) -> Result<BranchLoss, String> {
    let name = name.trim();
    let branch = format!("refs/heads/{name}");
    git_out(&cwd, &["rev-parse", "--verify", "-q", &branch])
        .map_err(|_| format!("branch {name:?} not found"))?;

    let main = git_default_branch(cwd.clone());
    let mains = main_refs(&cwd, &main, &branch);
    if mains
        .iter()
        .any(|r| git_out(&cwd, &["merge-base", "--is-ancestor", &branch, r]).is_ok())
    {
        return Ok(BranchLoss::nothing(&main));
    }

    let only_here = git_out(
        &cwd,
        &[
            "log",
            "--format=%ct%x00%s",
            &branch,
            "--not",
            "HEAD",
            &format!("--exclude={name}"),
            "--branches",
            "--remotes",
            "--tags",
        ],
    )?;
    let Some((date, subject)) = only_here.lines().next().and_then(|l| l.split_once('\0')) else {
        return Ok(BranchLoss::nothing(&holder(&cwd, &branch)));
    };
    if mains.iter().any(|r| adds_nothing(&cwd, r, &branch)) {
        return Ok(BranchLoss::nothing(&main));
    }
    Ok(BranchLoss {
        count: only_here.lines().count(),
        newest_subject: subject.to_string(),
        newest_date: date.parse().unwrap_or_default(),
        also_on: String::new(),
    })
}

/// The main branch as it is here and on origin, whichever exist.
fn main_refs(cwd: &str, main: &str, branch: &str) -> Vec<String> {
    [
        format!("refs/heads/{main}"),
        format!("refs/remotes/origin/{main}"),
    ]
    .into_iter()
    .filter(|r| r != branch && git_out(cwd, &["rev-parse", "--verify", "-q", r]).is_ok())
    .collect()
}

/// Whether merging the branch would change nothing, as after a squash merge,
/// which leaves its commits behind but has their changes.
fn adds_nothing(cwd: &str, main: &str, branch: &str) -> bool {
    let merged = git_out(cwd, &["merge-tree", "--write-tree", main, branch]);
    let tree = git_out(cwd, &["rev-parse", &format!("{main}^{{tree}}")]);
    matches!((merged, tree), (Ok(merged), Ok(tree)) if merged == tree)
}

/// Another branch, remote or tag that has all of this one.
fn holder(cwd: &str, branch: &str) -> String {
    let refs = git_out(
        cwd,
        &[
            "for-each-ref",
            "--format=%(refname) %(refname:short)",
            "--contains",
            branch,
            "refs/remotes",
            "refs/heads",
            "refs/tags",
        ],
    )
    .unwrap_or_default();
    let others: Vec<(&str, &str)> = refs
        .lines()
        .filter_map(|l| l.split_once(' '))
        .filter(|(full, _)| *full != branch && !full.ends_with("/HEAD"))
        .collect();
    let on_remote = others
        .iter()
        .find(|(full, _)| full.starts_with("refs/remotes/"));
    on_remote
        .or(others.first())
        .map(|(_, short)| short.to_string())
        .unwrap_or_default()
}

#[cfg(test)]
#[path = "git_branch_loss_tests.rs"]
mod tests;
