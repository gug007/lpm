// The support agent's fix, for when it can't become a pull request from this
// computer: whether GitHub's CLI is here and signed in, and the fix as a patch
// the user can hand the team on an issue instead.
use std::path::{Path, PathBuf};
use std::process::Stdio;

use serde::Serialize;

use crate::support_sandbox::{support_dir, BASE_REF};

const MAX_PATCH: usize = 2 * 1024 * 1024;

/// "ready" when `gh` can open a pull request, else "noCli" or "signedOut".
/// Asked fresh each time: the user may have just installed it or signed in.
#[tauri::command(async)]
pub fn support_github_status() -> String {
    if !crate::sys::which("gh") {
        return "noCli".into();
    }
    let signed_in = crate::osproc::command("gh")
        .args(["auth", "status", "--hostname", "github.com"])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success());
    if signed_in { "ready" } else { "signedOut" }.into()
}

fn chat_dir(path: &str) -> Result<PathBuf, String> {
    let dir = PathBuf::from(path);
    let chats = support_dir().join("chats");
    if dir.parent() != Some(chats.as_path()) || !dir.join(".git").exists() {
        return Err("Not a support chat's copy of lpm.".into());
    }
    Ok(dir)
}

fn git(dir: &Path, args: &[&str], envs: &[(&str, &str)]) -> Result<String, String> {
    crate::git::git_out_env(&dir.to_string_lossy(), args, envs)
}

#[derive(Serialize)]
pub struct SupportFix {
    /// The newest commit's subject since the checkout started, if any.
    title: String,
    patch: String,
}

/// Everything the chat changed since its checkout started, committed or not,
/// new files included; an empty patch when nothing did. Added up in a copy of
/// the index, so the agent's own staging is left as it was, and its file
/// times spare hashing every file again.
#[tauri::command(async)]
pub fn support_fix(path: String) -> Result<SupportFix, String> {
    let dir = chat_dir(&path)?;
    let base = git(&dir, &["rev-parse", "--verify", "--quiet", BASE_REF], &[])
        .or_else(|_| git(&dir, &["rev-list", "--max-parents=0", "HEAD"], &[]))?;
    let base = base.lines().next().unwrap_or_default().to_string();
    let index = dir.join(git(&dir, &["rev-parse", "--git-path", "index"], &[])?);
    let scratch = std::env::temp_dir().join(format!("lpm-support-{}.index", uuid::Uuid::new_v4()));
    let scratch_s = scratch.to_string_lossy().into_owned();
    let env = [("GIT_INDEX_FILE", scratch_s.as_str())];
    let filled = match std::fs::copy(&index, &scratch) {
        Ok(_) => Ok(String::new()),
        Err(_) => git(&dir, &["read-tree", "HEAD"], &env),
    };
    let patch = filled
        .and_then(|_| git(&dir, &["add", "--all"], &env))
        .and_then(|_| git(&dir, &["diff", "--cached", "--binary", &base], &env));
    let _ = std::fs::remove_file(&scratch);
    let patch = patch?;
    if patch.len() > MAX_PATCH {
        return Err("The fix is too big to send as a patch.".into());
    }
    let range = format!("{base}..HEAD");
    let title = git(&dir, &["log", "-1", "--format=%s", &range], &[]).unwrap_or_default();
    Ok(SupportFix {
        title,
        patch: if patch.is_empty() {
            patch
        } else {
            patch + "\n"
        },
    })
}
