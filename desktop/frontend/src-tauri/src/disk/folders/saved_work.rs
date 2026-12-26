//! Work in a folder that Git holds: what isn't committed, which keeps lpm from
//! emptying it at all, and commits that are nowhere else, which keep it from doing
//! so by itself.
use super::{is_real_dir, name_of};
use crate::git;
use crate::project_size::{self, Found, Step};
use std::cell::RefCell;
use std::path::{Path, PathBuf};

/// Whether `dir` is a repository without files of its own, as a mirror is.
fn is_bare(dir: &Path) -> bool {
    dir.join("HEAD").is_file() && dir.join("objects").is_dir() && dir.join("refs").is_dir()
}

/// The repositories in `folder`, itself included, also the ones without files.
pub(super) fn repositories(folder: &Path) -> Vec<PathBuf> {
    let found = RefCell::new(Vec::new());
    let note = |repo: Option<&Path>| found.borrow_mut().extend(repo.map(Path::to_path_buf));
    if is_bare(folder) {
        note(Some(folder));
    }
    let pick = |dir: &Path, name: &str| {
        if name == ".git" {
            note(dir.parent());
        } else if is_bare(dir) {
            note(Some(dir));
        } else {
            return Step::<()>::Enter;
        }
        Step::Skip
    };
    project_size::search(folder, pick, |seen| {
        if let Found::File { path, .. } = seen {
            // A worktree or a submodule has a file by that name.
            if path.file_name().is_some_and(|name| name == ".git") {
                note(path.parent());
            }
        }
    });
    found.into_inner()
}

/// Refuses a folder with work in it that Git hasn't saved, else returns the
/// repositories in it.
pub(super) fn ensure_saved(folder: &Path) -> Result<Vec<PathBuf>, String> {
    let ask = |at: &Path, args: &[&str]| {
        git::git_out(&at.to_string_lossy(), args)
            .map_err(|_| format!("lpm couldn't check the Git changes in {}.", name_of(at)))
    };
    let above = folder.ancestors().skip(1);
    if let Some(repo) = above.into_iter().find(|up| up.join(".git").exists()) {
        let here = folder.to_string_lossy();
        if !ask(repo, &["ls-files", "--", &here])?.is_empty() {
            return Err(format!(
                "Files in it belong to the Git repository {}.",
                name_of(repo)
            ));
        }
        let new = ["ls-files", "--others", "--exclude-standard", "--", &here];
        if !ask(repo, &new)?.is_empty() {
            return Err("It has uncommitted Git changes.".into());
        }
    }
    let repos = repositories(folder);
    for repo in repos.iter().filter(|repo| !is_bare(repo)) {
        let said = |what: &str| {
            Err(match repo == folder {
                true => format!("It has {what}."),
                false => format!("{} has {what}.", name_of(repo)),
            })
        };
        if !ask(repo, &["status", "--porcelain"])?.is_empty() {
            return said("uncommitted Git changes");
        }
        if !ask(repo, &["stash", "list"])?.is_empty() {
            return said("stashed Git changes");
        }
    }
    Ok(repos)
}

/// Whether one of `repos`, all in `folder`, may have commits that are gone once it
/// is. One that Git can't tell of counts, and so does one without files, which doesn't
/// say what of it is elsewhere.
pub(super) fn has_unpushed(folder: &Path, repos: &[PathBuf]) -> bool {
    repos.iter().any(|repo| {
        if is_bare(repo) {
            return true;
        }
        let ask = |args: &[&str]| git::git_out(&repo.to_string_lossy(), args);
        let kept_in = || ask(&["rev-parse", "--path-format=absolute", "--git-common-dir"]).ok();
        let is_out =
            |at: String| dunce::canonicalize(at.trim()).is_ok_and(|at| !at.starts_with(folder));
        // A worktree of a repository elsewhere: its branches stay there.
        let is_elsewhere = !is_real_dir(&repo.join(".git")) && kept_in().is_some_and(is_out);
        let only_here: &[&str] = match is_elsewhere {
            true => &["HEAD", "--not", "--branches", "--remotes", "--tags"],
            false => &["--all", "--not", "--remotes"],
        };
        ask(&[&["rev-list", "-1"], only_here].concat()).map_or(true, |said| !said.is_empty())
    })
}
