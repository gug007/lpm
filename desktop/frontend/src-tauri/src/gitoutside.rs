//! A project's Git folder, when it isn't inside the project: a linked
//! worktree's belongs to the main checkout, and a project in a subfolder shares
//! its repository's. A watch on the project alone misses commits, checkouts and
//! fetches there.

use crate::git::{git_entry_matters, relative_to, watch_root};
use crate::project_paths::fold;
use notify::{RecursiveMode, Watcher};
use std::path::{Path, PathBuf};

#[derive(Clone)]
pub(crate) struct OutsideGit {
    /// HEAD and the index of this checkout.
    git_dir: String,
    /// The branches, shared by every worktree.
    common_dir: String,
}

/// Folded first: a worktree's shared folder is written `copy/../..`, and
/// `watch_root` leaves a path as it is on Windows.
fn canonical(path: PathBuf) -> String {
    watch_root(fold(&path).to_string_lossy().into_owned())
}

impl OutsideGit {
    /// `root` as the watcher reports it (`watch_root`).
    pub(crate) fn of(root: &str) -> Option<Self> {
        let repo = crate::label_git::locate(root)?;
        let git_dir = canonical(repo.git_dir);
        if relative_to(root, &git_dir).is_some_and(|rel| rel == ".git") {
            return None;
        }
        Some(Self {
            git_dir,
            common_dir: canonical(repo.common_dir),
        })
    }

    pub(crate) fn watch(&self, watcher: &mut impl Watcher) {
        let refs = Path::new(&self.common_dir).join("refs");
        let mut folders = vec![(Path::new(&self.git_dir), RecursiveMode::NonRecursive)];
        if self.common_dir != self.git_dir {
            folders.push((Path::new(&self.common_dir), RecursiveMode::NonRecursive));
        }
        folders.push((&refs, RecursiveMode::Recursive));
        for (folder, mode) in folders {
            let _ = watcher.watch(folder, mode);
        }
    }

    /// Whether `full` says this checkout or a branch moved.
    pub(crate) fn moved(&self, full: &str) -> bool {
        let entry = |dir: &str| {
            relative_to(dir, full)
                .filter(|rel| Path::new(full).starts_with(dir) && git_entry_matters(rel))
        };
        // The shared folder's own HEAD and index are the main checkout's.
        entry(&self.git_dir).is_some()
            || entry(&self.common_dir)
                .is_some_and(|rel| rel == "packed-refs" || rel.starts_with("refs/"))
    }
}

#[cfg(test)]
#[path = "gitoutside_tests.rs"]
mod tests;
