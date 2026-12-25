//! Bringing its base branch's new commits into a pull request, as GitHub's
//! Update branch button does, then into the folder its branch is checked out
//! in, unless something there stands in the way.
use crate::git::{git_out, git_status, pull_out};
use crate::gitautopull::current_branch;
use crate::gitorigin::quiet_fetch;
use crate::pr_review_submit::plain_error;
use crate::pull_request::{gh_command, gh_out};
use serde::{Deserialize, Serialize};
use std::time::Duration;

/// The branch can move a moment after GitHub says it did.
const PULL_TRIES: u32 = 4;
const PULL_AGAIN_AFTER: Duration = Duration::from_secs(1);

#[derive(Serialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Pulled {
    Here,
    /// The folder has uncommitted changes.
    Changes,
    /// The folder has commits GitHub doesn't.
    Unpushed,
    /// The folder is on another branch.
    OtherBranch,
    Failed,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BranchUpdate {
    /// It had every commit already, so nothing changed.
    pub up_to_date: bool,
    /// What came of pulling the new commit into the folder; None without one.
    pub pulled: Option<Pulled>,
}

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Names {
    head_ref_name: String,
    base_ref_name: String,
}

#[tauri::command(async)]
pub fn update_pull_request_branch(cwd: String, number: u64) -> Result<BranchUpdate, String> {
    update(&cwd, number)
}

pub fn update(cwd: &str, number: u64) -> Result<BranchUpdate, String> {
    if number == 0 {
        return Err("No pull request to update".into());
    }
    if crate::githost::gitlab(cwd).is_some() {
        return Err("lpm can only update the branch of a GitHub pull request.".into());
    }
    let (names, updated) = std::thread::scope(|scope| {
        let names = scope.spawn(|| names(cwd, number));
        let updated = update_on_github(cwd, number);
        (names.join().unwrap_or_default(), updated)
    });
    let up_to_date = updated.map_err(|said| explain(&said, &names.base_ref_name))?;
    if up_to_date {
        return Ok(BranchUpdate {
            up_to_date,
            pulled: None,
        });
    }
    let pulled = pull_here(cwd, number, &names.head_ref_name);
    crate::gitmoved::announce(cwd);
    Ok(BranchUpdate {
        up_to_date,
        pulled: Some(pulled),
    })
}

fn names(cwd: &str, number: u64) -> Names {
    let number = number.to_string();
    gh_out(
        cwd,
        &["pr", "view", &number, "--json", "headRefName,baseRefName"],
    )
    .ok()
    .and_then(|json| serde_json::from_str(&json).ok())
    .unwrap_or_default()
}

/// Whether the pull request already had every commit of its base branch.
fn update_on_github(cwd: &str, number: u64) -> Result<bool, String> {
    let number = number.to_string();
    let out = gh_command(cwd, &["pr", "update-branch", &number])?
        .output()
        .map_err(|e| e.to_string())?;
    let said = format!(
        "{}\n{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    if out.status.success() {
        return Ok(said.contains("already up-to-date") || said.contains("already up to date"));
    }
    let said = said.trim();
    Err(if said.is_empty() {
        format!("gh exited with status {}", out.status)
    } else {
        said.to_string()
    })
}

/// `gh`'s refusal in plain words.
fn explain(said: &str, base: &str) -> String {
    let lower = said.to_lowercase();
    if lower.contains("due to conflicts") || lower.contains("merge conflict") {
        let base = if base.is_empty() {
            "its base branch"
        } else {
            base
        };
        return format!(
            "This branch conflicts with {base}, so GitHub can't update it. Merge {base} into it and resolve the conflicts."
        );
    }
    if lower.contains("unknown command") {
        return "Update the GitHub CLI (gh) to update branches from lpm.".into();
    }
    plain_error(said)
}

/// Fast-forwards the folder at `cwd` to the pull request's new commit, only while
/// it is on that branch with nothing of its own. Otherwise it fetches at most, so
/// the footer offers the pull.
fn pull_here(cwd: &str, number: u64, head: &str) -> Pulled {
    if head.is_empty() {
        return Pulled::Failed;
    }
    if !on_branch(cwd, number, head) {
        return Pulled::OtherBranch;
    }
    for attempt in 0..PULL_TRIES {
        if attempt > 0 {
            std::thread::sleep(PULL_AGAIN_AFTER);
        }
        let status = git_status(cwd.to_string());
        let in_the_way = if status.uncommitted > 0 {
            Some(Pulled::Changes)
        } else if status.ahead > 0 {
            Some(Pulled::Unpushed)
        } else {
            None
        };
        if let Some(reason) = in_the_way {
            quiet_fetch(cwd);
            return reason;
        }
        let before = commit(cwd);
        if pull_out(cwd, &["pull", "--ff-only"]).is_err() {
            return Pulled::Failed;
        }
        if commit(cwd) != before {
            return Pulled::Here;
        }
    }
    Pulled::Failed
}

fn commit(cwd: &str) -> Option<String> {
    git_out(cwd, &["rev-parse", "HEAD"]).ok()
}

/// Whether the branch checked out at `cwd` is pull request `number`'s, whose name
/// on GitHub is `head`.
fn on_branch(cwd: &str, number: u64, head: &str) -> bool {
    let Some(branch) = current_branch(cwd) else {
        return false;
    };
    match git_out(cwd, &["config", &format!("branch.{branch}.merge")]) {
        Ok(tracked) => {
            tracked == format!("refs/heads/{head}") || tracked == format!("refs/pull/{number}/head")
        }
        Err(_) => branch == head,
    }
}

#[cfg(test)]
#[path = "pr_branch_update_tests.rs"]
mod tests;
