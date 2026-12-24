//! What a standalone copy leaves behind: build output and caches, which come back
//! by themselves. They go by folder name (config::DUPLICATE_SKIP_DIRS), and a name
//! alone proves little, so a folder that holds the user's work is copied anyway:
//! one Git tracks something inside, or a dist/build/out/target with new files Git
//! would offer to commit.
use crate::config::DUPLICATE_SKIP_DIRS;
use std::collections::HashSet;
use std::ffi::OsStr;
use std::fs::FileType;
use std::path::{Path, PathBuf};

const DEPENDENCIES: &str = "node_modules";

/// Copied as they are, never searched. Installed packages ship a dist or build
/// they need, and Git keeps a branch named `build/ci` in a folder called build.
const WHOLE: &[&str] = &[".git", DEPENDENCIES, "site-packages", "vendor", "Pods"];

/// The skipped names people also give folders of their own.
const ALSO_SOURCE: &[&str] = &["dist", "build", "out", "target"];

pub(crate) struct Prune {
    skip_node_modules: bool,
    kept: HashSet<PathBuf>,
    /// Every folder of the project with a `.git` of its own, the root included.
    repos: Vec<PathBuf>,
}

impl Prune {
    pub(crate) fn of(root: &Path, skip_node_modules: bool) -> Self {
        let mut kept = HashSet::new();
        // The root is asked even without a `.git`: it can be a folder of a repository.
        keep_work(root, &mut kept);
        let repos = repos(root);
        for repo in repos.iter().filter(|r| *r != root) {
            keep_work(repo, &mut kept);
        }
        Self {
            skip_node_modules,
            kept,
            repos,
        }
    }

    /// Whether a copy goes without the entry at `path`. A plain file is never a cache.
    pub(crate) fn skips(&self, path: &Path, kind: FileType) -> bool {
        let Some(name) = path.file_name() else {
            return false;
        };
        if name == DEPENDENCIES {
            return self.skip_node_modules;
        }
        !kind.is_file() && is_one_of(name, DUPLICATE_SKIP_DIRS) && !self.kept.contains(path)
    }

    pub(crate) fn repos(&self) -> &[PathBuf] {
        &self.repos
    }
}

pub(crate) fn copied_whole(name: &OsStr) -> bool {
    is_one_of(name, WHOLE)
}

/// Whether a folder called `name` is taken for build output or a cache.
pub(crate) fn is_cache(name: &OsStr) -> bool {
    is_one_of(name, DUPLICATE_SKIP_DIRS)
}

fn is_one_of(name: &OsStr, names: &[&str]) -> bool {
    name.to_str().is_some_and(|n| names.contains(&n))
}

fn repos(root: &Path) -> Vec<PathBuf> {
    let mut found = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let name = entry.file_name();
            if name == ".git" {
                found.push(dir.clone());
            } else if entry.file_type().is_ok_and(|t| t.is_dir())
                && !copied_whole(&name)
                && !is_cache(&name)
            {
                stack.push(entry.path());
            }
        }
    }
    found
}

fn keep_work(repo: &Path, kept: &mut HashSet<PathBuf>) {
    keep_named(repo, DUPLICATE_SKIP_DIRS, &["--cached"], kept);
    let untracked = ["--others", "--exclude-standard"];
    keep_named(repo, ALSO_SOURCE, &untracked, kept);
}

/// Adds the folders called one of `names` that hold a file `git ls-files` lists.
fn keep_named(repo: &Path, names: &[&str], which: &[&str], kept: &mut HashSet<PathBuf>) {
    let inside = names
        .iter()
        .flat_map(|n| [format!(":(glob)**/{n}"), format!(":(glob)**/{n}/**")]);
    let specs: Vec<String> = inside
        .chain(WHOLE.iter().map(|n| format!(":(exclude,glob)**/{n}/**")))
        .collect();
    let mut args = vec!["ls-files", "-z"];
    args.extend(which);
    args.push("--");
    args.extend(specs.iter().map(String::as_str));
    let Ok(listed) = crate::git::git_out(&repo.to_string_lossy(), &args) else {
        return;
    };
    for file in listed.split('\0').filter(|f| !f.is_empty()) {
        let mut path = repo.to_path_buf();
        for part in Path::new(file) {
            path.push(part);
            if !is_one_of(part, DUPLICATE_SKIP_DIRS) {
                continue;
            }
            if !is_one_of(part, names) {
                break;
            }
            kept.insert(path.clone());
        }
    }
}

#[cfg(test)]
#[path = "copy_prune_tests.rs"]
mod tests;
