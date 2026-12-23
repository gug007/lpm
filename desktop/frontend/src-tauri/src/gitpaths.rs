//! Git names a file from the top of its repository, lpm from the project's
//! folder, which may sit further down (`docs/` or one app of a monorepo). Names
//! read from git become the project's here; a file outside the project leads out
//! with `../`, which git takes back as it is.

use crate::git::{git_out, ChangedFile};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

/// The project's folder below the top of its repository: `docs/`, or empty at
/// the top.
pub(crate) struct Place(String);

impl Place {
    pub(crate) fn of(cwd: &str) -> Self {
        if crate::sshexec::remote_project_for_path(cwd).is_some() {
            return Self(remote_prefix(cwd));
        }
        Self(local_prefix(cwd).unwrap_or_default())
    }

    /// A name of git's as the project's.
    pub(crate) fn from_top(&self, path: &str) -> String {
        if let Some(own) = path.strip_prefix(&self.0) {
            return own.to_string();
        }
        let mut rest = path;
        let mut folders = self.0.trim_end_matches('/').split('/').peekable();
        while let (Some(folder), Some((first, below))) = (folders.peek(), rest.split_once('/')) {
            if *folder != first {
                break;
            }
            folders.next();
            rest = below;
        }
        format!("{}{rest}", "../".repeat(folders.count()))
    }

    /// A name of the project's as git's.
    pub(crate) fn to_top(&self, path: &str) -> String {
        let mut folders: Vec<&str> = self.0.split('/').filter(|f| !f.is_empty()).collect();
        let mut rest = path;
        while let Some(above) = rest.strip_prefix("../") {
            folders.pop();
            rest = above;
        }
        folders.push(rest);
        folders.join("/")
    }

    pub(crate) fn listed(&self, mut files: Vec<ChangedFile>) -> Vec<ChangedFile> {
        if !self.0.is_empty() {
            for f in &mut files {
                f.path = self.from_top(&f.path);
                f.old_path = f.old_path.as_deref().map(|p| self.from_top(p));
            }
        }
        files
    }
}

/// A file of the project's in `rev`, or in the index when `rev` is empty.
pub(crate) fn blob(rev: &str, path: &str) -> String {
    format!("{rev}:./{path}")
}

fn local_prefix(cwd: &str) -> Option<String> {
    let here = std::fs::canonicalize(cwd).ok()?;
    let top = here.ancestors().find(|d| d.join(".git").exists())?;
    let below = here.strip_prefix(top).ok()?;
    Some(
        below
            .components()
            .map(|c| format!("{}/", c.as_os_str().to_string_lossy()))
            .collect(),
    )
}

/// Asked of the host once: a project's folder doesn't move within its repository.
fn remote_prefix(cwd: &str) -> String {
    static KNOWN: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
    let known = KNOWN.get_or_init(Default::default);
    if let Some(prefix) = known.lock().unwrap().get(cwd) {
        return prefix.clone();
    }
    let Ok(prefix) = git_out(cwd, &["rev-parse", "--show-prefix"]) else {
        return String::new();
    };
    known
        .lock()
        .unwrap()
        .insert(cwd.to_string(), prefix.clone());
    prefix
}

#[cfg(test)]
#[path = "gitpaths_tests.rs"]
mod tests;
