//! The index for a commit made in lpm, which holds exactly the files the user
//! picked. Plain `git add` gets three cases wrong. It refuses a tracked file inside
//! an ignored folder. Clearing the stage first forgets a file taken out of the
//! index only (`git rm --cached`, which is how a skill is kept out of Git): the
//! file is still on disk, so nothing in the working tree brings that removal back.
//! And mid-merge, where the stage is kept, a file the merge deleted is in neither
//! the index nor the working tree: its removal is already staged, and `git add`
//! refuses the path. A staged rename is listed under its new name only, so
//! picking it must take the old name's removal along.

use crate::git::{git_command, git_out, path_args};
use crate::gitconflict::nul_separated;
use crate::gitdiscards::staged_renames;
use crate::githook::Stopped;
use crate::gitparts::PickedParts;
use crate::gitpaths::Place;
use std::collections::HashSet;
use std::path::Path;

/// Commits `files` and the picked `parts` alone, with git's `args`. `reset` empties
/// the index of everything else.
pub(crate) fn commit_only(
    cwd: &str,
    files: &[String],
    parts: &[PickedParts],
    args: &[&str],
    skip_hooks: bool,
    reset: impl FnOnce() -> Result<(), String>,
) -> Result<(), Stopped> {
    let parts = crate::gitparts::build(cwd, parts)?;
    let removals = Removals::staged(cwd);
    reset()?;
    let committed = removals
        .add(cwd, files)
        .and_then(|()| crate::gitparts::stage(cwd, &parts))
        .map_err(|e| Stopped::Other(format!("staging files: {e}")))
        .and_then(|()| crate::githook::commit(cwd, args, skip_hooks, files))
        .map_err(|e| e.rewriting(crate::gitparts::rewritten(cwd, &parts)));
    removals.keep(cwd, files);
    committed
}

/// Removals staged while their files stay on disk, and the staged renames as
/// (old, new) names.
pub(crate) struct Removals {
    kept: Vec<String>,
    renames: Vec<(String, String)>,
}

impl Removals {
    /// Read before the stage is cleared.
    pub(crate) fn staged(cwd: &str) -> Self {
        let deleted = listed(
            cwd,
            &["diff", "--cached", "--name-only", "-z", "--diff-filter=D"],
        );
        let place = Place::of(cwd);
        Self {
            kept: deleted
                .iter()
                .map(|p| place.from_top(p))
                .filter(|p| on_disk(cwd, p))
                .collect(),
            renames: staged_renames(cwd),
        }
    }

    /// Stages `files`, a picked removal as the removal it was, and a picked
    /// rename with its old name.
    pub(crate) fn add(&self, cwd: &str, files: &[String]) -> Result<(), String> {
        let old_names = self
            .renames
            .iter()
            .filter(|(old, new)| files.contains(new) && !files.contains(old))
            .map(|(old, _)| old);
        let (gone, changed): (Vec<&str>, Vec<&str>) = files
            .iter()
            .chain(old_names)
            .map(String::as_str)
            .partition(|f| self.kept.iter().any(|r| r == f));
        add(cwd, &changed)?;
        unindex(cwd, &gone)
    }

    /// Puts back the removals that weren't picked, once the commit is made.
    pub(crate) fn keep(&self, cwd: &str, files: &[String]) {
        let left: Vec<&str> = self
            .kept
            .iter()
            .map(String::as_str)
            .filter(|r| !files.iter().any(|f| f == r))
            .collect();
        let _ = unindex(cwd, &left);
    }
}

fn add(cwd: &str, files: &[&str]) -> Result<(), String> {
    if files.is_empty() {
        return Ok(());
    }
    let tracked: HashSet<String> = listed(cwd, &path_args(&["ls-files", "-z"], files))
        .into_iter()
        .collect();
    let (known, new): (Vec<&str>, Vec<&str>) = files
        .iter()
        .filter(|f| tracked.contains(**f) || on_disk(cwd, f))
        .partition(|f| tracked.contains(**f));
    // `-u` takes a tracked file whatever the ignore rules say of its folder.
    if !known.is_empty() {
        git_out(cwd, &path_args(&["add", "-u"], &known))?;
    }
    if !new.is_empty() {
        git_out(cwd, &path_args(&["add"], &new))?;
    }
    Ok(())
}

fn unindex(cwd: &str, paths: &[&str]) -> Result<(), String> {
    if paths.is_empty() {
        return Ok(());
    }
    git_out(
        cwd,
        &path_args(&["rm", "-q", "--cached", "--ignore-unmatch"], paths),
    )
    .map(|_| ())
}

fn listed(cwd: &str, args: &[&str]) -> Vec<String> {
    git_command(cwd, args, &[])
        .output()
        .map(|o| nul_separated(&o.stdout))
        .unwrap_or_default()
}

fn on_disk(cwd: &str, path: &str) -> bool {
    Path::new(cwd).join(path).symlink_metadata().is_ok()
}

#[cfg(test)]
#[path = "gitstage_tests.rs"]
mod tests;
