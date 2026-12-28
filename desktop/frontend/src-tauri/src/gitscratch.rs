// A throwaway index beside the repo's own, for building trees out of the
// working copy without touching what the user staged. Discards (gitdiscards.rs)
// and turn checkpoints (agent_checkpoint_git.rs) both build theirs here. Every
// git call goes through git.rs's tool_command, so an SSH project's or a WSL
// folder's index is made and removed where its git runs.
use crate::git::{git_out, git_out_env, tool_out};
use crate::gitworkstate::LPM_IDENTITY;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

pub(crate) fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Whether git for `cwd` runs on this machine, so its files are this
/// machine's to read and write.
pub(crate) fn local(cwd: &str) -> bool {
    #[cfg(windows)]
    if crate::wsl::parse(cwd).is_some() {
        return false;
    }
    crate::sshexec::remote_project_for_path(cwd).is_none()
}

pub(crate) fn git_dir(cwd: &str) -> Result<String, String> {
    git_out(cwd, &["rev-parse", "--absolute-git-dir"])
}

/// Removed when dropped.
pub(crate) struct ScratchIndex {
    cwd: String,
    pub(crate) path: String,
}

impl ScratchIndex {
    /// An empty one.
    pub(crate) fn new(cwd: &str, kind: &str) -> Result<Self, String> {
        Ok(Self::in_git_dir(cwd, &git_dir(cwd)?, kind))
    }

    pub(crate) fn in_git_dir(cwd: &str, git_dir: &str, kind: &str) -> Self {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        let name = format!(
            "lpm-{kind}-{}-{}-{}.index",
            std::process::id(),
            now_ms(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        );
        let scratch = Self {
            cwd: cwd.to_string(),
            path: format!("{}/{name}", git_dir.trim_end_matches(['/', '\\'])),
        };
        scratch.remove();
        scratch
    }

    /// One that starts as the user's own index, so its cached file stats come
    /// along and only files changed since are hashed again; HEAD's tree when the
    /// repo has no index yet.
    pub(crate) fn copied(cwd: &str, git_dir: &str, kind: &str) -> Result<Self, String> {
        let scratch = Self::in_git_dir(cwd, git_dir, kind);
        let real = format!("{}/index", git_dir.trim_end_matches(['/', '\\']));
        if copy_index(cwd, &real, &scratch.path).is_err()
            && git_out(cwd, &["rev-parse", "--verify", "-q", "HEAD^{commit}"]).is_ok()
        {
            scratch.git(&["read-tree", "HEAD"])?;
        }
        Ok(scratch)
    }

    pub(crate) fn git(&self, args: &[&str]) -> Result<String, String> {
        git_out_env(&self.cwd, args, &[("GIT_INDEX_FILE", self.path.as_str())])
    }

    pub(crate) fn cwd(&self) -> &str {
        &self.cwd
    }

    fn remove(&self) {
        if local(&self.cwd) {
            let _ = std::fs::remove_file(&self.path);
        } else {
            let _ = tool_out(&self.cwd, "rm", &["-f", &self.path], &[]);
        }
    }
}

impl Drop for ScratchIndex {
    fn drop(&mut self) {
        self.remove();
    }
}

/// Copies an index with its mtime, read first so a git writing meanwhile can only
/// leave it older. Git trusts a file's cached stat only when it predates the index,
/// so a newer copy would hide a same-size edit from the second it was written in.
fn copy_index(cwd: &str, from: &str, to: &str) -> Result<(), String> {
    if !local(cwd) {
        return tool_out(cwd, "cp", &["-p", from, to], &[]).map(|_| ());
    }
    let copy = || -> std::io::Result<()> {
        let written = std::fs::metadata(from)?.modified()?;
        std::fs::copy(from, to)?;
        let copy = std::fs::File::options().write(true).open(to)?;
        copy.set_modified(written)
    };
    copy().map_err(|e| e.to_string())
}

pub(crate) fn commit_tree(
    cwd: &str,
    tree: &str,
    parents: &[&str],
    message: &str,
) -> Result<String, String> {
    let mut args = vec!["commit-tree", tree];
    for p in parents {
        args.extend(["-p", p]);
    }
    args.extend(["-m", message]);
    git_out_env(cwd, &args, &LPM_IDENTITY)
}
