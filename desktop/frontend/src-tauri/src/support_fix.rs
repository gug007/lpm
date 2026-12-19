// The support agent's fix, for when it can't become a pull request from this
// computer: whether GitHub's CLI is here and signed in, and the fix as a patch
// the user can hand the team on an issue instead.
use std::process::Stdio;

use serde::Serialize;

use crate::gitscratch::{git_dir, ScratchIndex};
use crate::pull_request::GH_QUIET;
use crate::pull_request_list::PullsProblem;
use crate::support_sandbox::{chat_dir, git, BASE_REF};

const MAX_PATCH: usize = 2 * 1024 * 1024;

/// What keeps `gh` from opening a pull request here, none when nothing does.
/// Asked fresh each time: the user may have just installed it or signed in.
#[tauri::command(async)]
pub fn support_github_status() -> Option<PullsProblem> {
    if !crate::sys::which("gh") {
        return Some(PullsProblem::NoCli);
    }
    let signed_in = crate::osproc::command("gh")
        .args(["auth", "status", "--hostname", "github.com"])
        .envs(GH_QUIET)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success());
    (!signed_in).then_some(PullsProblem::SignedOut)
}

/// The account `gh` is signed in to on github.com, so a sign-in that just
/// finished can say whose it is. None when it can't be asked.
#[tauri::command(async)]
pub fn support_github_account() -> Option<String> {
    crate::github_star::gh(&["user", "--jq", ".login"])
        .ok()
        .filter(|login| !login.is_empty())
}

#[derive(Serialize)]
pub struct SupportFix {
    /// The newest commit's subject since the checkout started, if any.
    title: String,
    patch: String,
}

/// Everything chat `chat_id` changed since its checkout started, committed or
/// not, new files included; an empty patch when nothing did. Added up in a copy
/// of the index, so the agent's own staging is left as it was.
#[tauri::command(async)]
pub fn support_fix(chat_id: String) -> Result<SupportFix, String> {
    let dir = chat_dir(&chat_id)?;
    let base = git(&dir, &["rev-parse", "--verify", "--quiet", BASE_REF])
        .or_else(|_| git(&dir, &["rev-list", "--max-parents=0", "HEAD"]))?;
    let base = base.lines().next().unwrap_or_default().to_string();
    let cwd = dir.to_string_lossy();
    let scratch = ScratchIndex::copied(&cwd, &git_dir(&cwd)?, "support-fix")?;
    scratch.git(&["add", "--all"])?;
    let patch = scratch.git(&["diff", "--cached", "--binary", &base])?;
    if patch.is_empty() {
        return Ok(SupportFix {
            title: String::new(),
            patch,
        });
    }
    if patch.len() > MAX_PATCH {
        return Err("The fix is too big to send as a patch.".into());
    }
    let range = format!("{base}..HEAD");
    let title = git(&dir, &["log", "-1", "--format=%s", &range]).unwrap_or_default();
    Ok(SupportFix {
        title,
        patch: patch + "\n",
    })
}
