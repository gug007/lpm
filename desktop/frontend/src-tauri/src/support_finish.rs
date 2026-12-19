// How a support chat ends: the pull request its agent opened, found on GitHub,
// and the chat's copy of lpm's source, which the user can delete before lpm
// sweeps it.
use serde::{Deserialize, Serialize};

use crate::support_sandbox::{chat_dir, git, KEEP_CHATS, SOURCE_REPO};

#[derive(Debug, Deserialize, PartialEq, Serialize)]
pub struct SupportPull {
    number: u64,
    url: String,
    title: String,
}

/// The pull request chat `chat_id`'s agent opened from its branch, none until
/// there is one. GitHub is asked only once the branch was pushed somewhere, so
/// a turn that pushed nothing costs no network.
#[tauri::command(async)]
pub fn support_pull(chat_id: String) -> Option<SupportPull> {
    let dir = chat_dir(&chat_id).ok()?;
    let refs = git(
        &dir,
        &[
            "for-each-ref",
            "--format=%(HEAD)%(refname)%09%(upstream:lstrip=3)",
            "refs/heads",
            "refs/remotes",
        ],
    )
    .ok()?;
    let head = pushed_as(&refs)?;
    let out = crate::pull_request::gh_out(
        &dir.to_string_lossy(),
        &[
            "pr",
            "list",
            "--repo",
            SOURCE_REPO,
            "--head",
            head,
            "--author",
            "@me",
            "--state",
            "all",
            "--limit",
            "1",
            "--json",
            "number,url,title",
        ],
    )
    .ok()?;
    serde_json::from_str::<Vec<SupportPull>>(&out)
        .ok()?
        .into_iter()
        .next()
}

/// The name the checked-out branch has on a remote, from `for-each-ref` lines
/// of `*` on the checked-out one, a ref and its upstream's branch: its
/// upstream's, else its own when a remote has it.
fn pushed_as(refs: &str) -> Option<&str> {
    let rows: Vec<(&str, &str)> = refs
        .lines()
        .map(|line| line.split_once('\t').unwrap_or((line, "")))
        .collect();
    let (head, upstream) = rows.iter().find(|(name, _)| name.starts_with('*'))?;
    let branch = head.strip_prefix("*refs/heads/")?;
    if !upstream.is_empty() {
        return Some(upstream);
    }
    rows.iter()
        .filter_map(|(name, _)| {
            name.trim_start()
                .strip_prefix("refs/remotes/")?
                .split_once('/')
        })
        .map(|(_, b)| b)
        .find(|b| *b == branch)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SupportCopy {
    /// What deleting it frees: git objects shared with lpm's download of its
    /// source aren't counted.
    bytes: u64,
    /// Before lpm deletes it itself.
    days_left: u64,
}

#[tauri::command(async)]
pub fn support_copy_size(chat_id: String) -> Result<SupportCopy, String> {
    let dir = chat_dir(&chat_id)?;
    let bytes = crate::project_size::walk(&dir, |_, _| false, crate::diskusage::own_bytes).0;
    let age = std::fs::metadata(&dir)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|m| m.elapsed().ok())
        .unwrap_or_default();
    Ok(SupportCopy {
        bytes,
        days_left: KEEP_CHATS
            .saturating_sub(age)
            .as_secs()
            .div_ceil(24 * 60 * 60),
    })
}

/// Deletes chat `chat_id`'s copy of lpm, once its agent has stopped.
#[tauri::command(async)]
pub fn delete_support_copy(chat_id: String) -> Result<(), String> {
    crate::config::remove_folder(&chat_dir(&chat_id)?)
}

#[cfg(test)]
mod tests {
    use super::pushed_as;

    #[test]
    fn a_branch_is_found_by_its_upstream_then_by_a_remote_that_has_it() {
        let refs = " refs/heads/main\t\n*refs/heads/support/ab12cd34\tfix-port\n refs/remotes/fork/support/ab12cd34\t\n";
        assert_eq!(pushed_as(refs), Some("fix-port"));
        let refs = "*refs/heads/support/ab12cd34\t\n refs/remotes/fork/support/ab12cd34";
        assert_eq!(pushed_as(refs), Some("support/ab12cd34"));
    }

    #[test]
    fn a_branch_never_pushed_has_no_pull_request() {
        let refs = "*refs/heads/support/ab12cd34\t\n refs/remotes/origin/main\t\n";
        assert_eq!(pushed_as(refs), None);
        assert_eq!(pushed_as(" refs/remotes/origin/main\t\n"), None);
    }
}
