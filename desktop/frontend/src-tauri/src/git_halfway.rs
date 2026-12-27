//! A merge or a rebase Git has open, waiting for its conflicts to be resolved
//! or to be finished.
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};

use crate::git::git_out;
use crate::gitscratch;

#[derive(Serialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Halfway {
    Merge,
    Rebase,
}

/// The one a rebase stops with first: rebasing a merge commit has both open.
const MARKS: [(&str, Halfway); 2] = [
    ("REBASE_HEAD", Halfway::Rebase),
    ("MERGE_HEAD", Halfway::Merge),
];

pub(crate) fn of(cwd: &str) -> Option<Halfway> {
    let dir = git_dir(cwd);
    let found = |mark: &str| match &dir {
        Some(dir) => dir.join(mark).exists(),
        None => git_out(cwd, &["rev-parse", "-q", "--verify", mark]).is_ok(),
    };
    MARKS
        .into_iter()
        .find(|(mark, _)| found(mark))
        .map(|(_, open)| open)
}

/// The project's Git folder where it is this machine's to look in. Remembered,
/// as a status is read on every change to a project and asking takes a process.
fn git_dir(cwd: &str) -> Option<PathBuf> {
    static KNOWN: LazyLock<Mutex<HashMap<String, PathBuf>>> = LazyLock::new(Default::default);
    if !gitscratch::local(cwd) {
        return None;
    }
    if let Some(dir) = KNOWN.lock().unwrap().get(cwd) {
        if dir.join("HEAD").exists() {
            return Some(dir.clone());
        }
    }
    let dir = PathBuf::from(gitscratch::git_dir(cwd).ok()?);
    KNOWN.lock().unwrap().insert(cwd.to_string(), dir.clone());
    Some(dir)
}

/// The branch a rebase is moving, and the one it goes on top of when that is
/// the branch it tracks.
pub(crate) fn rebased(cwd: &str) -> (String, String) {
    let branch = ["rebase-merge/head-name", "rebase-apply/head-name"]
        .iter()
        .find_map(|file| read(cwd, file))
        .and_then(|name| name.trim().strip_prefix("refs/heads/").map(String::from))
        .unwrap_or_default();
    let onto = if branch.is_empty() {
        String::new()
    } else {
        let upstream = format!("{branch}@{{upstream}}");
        git_out(cwd, &["rev-parse", "--abbrev-ref", &upstream]).unwrap_or_default()
    };
    (branch, onto)
}

/// A file Git keeps in its own folder, wherever the project is.
pub(crate) fn read(cwd: &str, file: &str) -> Option<String> {
    if let Some(dir) = git_dir(cwd) {
        return std::fs::read_to_string(dir.join(file)).ok();
    }
    let rel = git_out(cwd, &["rev-parse", "--git-path", file]).ok()?;
    match crate::sshexec::remote_project_for_path(cwd) {
        Some(ssh) => crate::sshexec::remote_output(&ssh, cwd, "cat", &[&rel])
            .map(|b| String::from_utf8_lossy(&b).into_owned())
            .ok(),
        None => std::fs::read_to_string(Path::new(cwd).join(rel)).ok(),
    }
}

/// Goes on with a rebase, keeping each commit's message. Stopping again on the
/// next commit's conflicts is no failure: they are there to be resolved.
pub(crate) fn continue_rebase(cwd: &str) -> Result<(), String> {
    match git_out(cwd, &["-c", "core.editor=true", "rebase", "--continue"]) {
        Err(_) if !crate::gitconflict::unmerged_files(cwd).is_empty() => Ok(()),
        other => other.map(|_| ()),
    }
}

#[cfg(test)]
#[path = "git_halfway_tests.rs"]
mod tests;
