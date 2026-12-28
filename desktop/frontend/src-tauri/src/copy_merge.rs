//! Merging a copy's commits into the project it was made from: in that project's
//! folder, into the branch it's on. A worktree's are in the same repository; a
//! duplicate's are fetched from its folder, so nothing has to be pushed.
use crate::config;
use crate::copy_only_here::objects_of;
use crate::git::{git_out, git_out_env};
use crate::{git_halfway, gitconflict, gitdiscards, gitresolve_run};
use serde::Serialize;

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CopyMerge {
    /// The branch its original is on; empty when none is checked out.
    into: String,
    /// The copy's commits that branch doesn't have.
    commits: u64,
    /// Files with changes that aren't committed, which stay in the copy.
    uncommitted: u64,
    /// Git waits on a merge or a rebase in the original.
    open: bool,
}

/// How a merge ended that Git took on.
#[derive(Serialize, Debug, PartialEq, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub enum Merged {
    Merged,
    /// It waits in the original's folder for its conflicts to be resolved.
    Conflicts,
}

struct Pair {
    copy: String,
    copy_name: String,
    original: String,
    original_name: String,
}

fn pair(name: &str) -> Result<Pair, String> {
    let original = config::peek_parent(name).ok_or("This project isn't a copy.")?;
    let root = |name: &str| match config::project_root(name)? {
        (root, false) if std::path::Path::new(&root).is_dir() => Ok(root),
        _ => Err(format!(
            "The folder of {} isn't there.",
            config::project_display_name(name)
        )),
    };
    Ok(Pair {
        copy: root(name)?,
        copy_name: config::project_display_name(name),
        original: root(&original)?,
        original_name: config::project_display_name(&original),
    })
}

fn branch_of(root: &str) -> String {
    crate::gitautopull::current_branch(root).unwrap_or_default()
}

fn head_of(root: &str) -> Result<String, String> {
    gitdiscards::head(root).ok_or_else(|| "Nothing is committed there yet.".into())
}

impl Pair {
    fn look(&self) -> Result<CopyMerge, String> {
        let head = head_of(&self.copy)?;
        // Neither folder may have the other's newest commits.
        let lent = objects_of(&self.copy).unwrap_or_default();
        let count = git_out_env(
            &self.original,
            &["rev-list", "--count", &format!("HEAD..{head}")],
            &[("GIT_ALTERNATE_OBJECT_DIRECTORIES", &lent)],
        )?;
        let changed = git_out(
            &self.copy,
            &["status", "--porcelain", "--untracked-files=all"],
        )?;
        Ok(CopyMerge {
            into: branch_of(&self.original),
            commits: count.trim().parse().map_err(|_| "Git gave no count.")?,
            uncommitted: changed.lines().count() as u64,
            open: self.is_open(),
        })
    }

    fn is_open(&self) -> bool {
        git_halfway::of(&self.original).is_some()
            || !gitconflict::unmerged_files(&self.original).is_empty()
    }

    fn merge(&self) -> Result<Merged, String> {
        gitresolve_run::check_idle(&self.original)?;
        if self.is_open() {
            return Err(format!(
                "{} is in the middle of another merge. Finish or abort that one first.",
                self.original_name
            ));
        }
        let head = head_of(&self.copy)?;
        let commit = format!("{head}^{{commit}}");
        if git_out(&self.original, &["cat-file", "-e", &commit]).is_err() {
            let from = crate::wsl::parse(&self.copy).map_or(self.copy.clone(), |t| t.linux);
            let fetch = ["fetch", "--quiet", "--no-tags", &from, "HEAD"];
            git_out(&self.original, &fetch)?;
        }
        let message = self.message(&branch_of(&self.copy), &branch_of(&self.original), &head);
        match git_out(&self.original, &["merge", "-m", &message, &head]) {
            Ok(_) => Ok(Merged::Merged),
            // There were none before.
            Err(_) if !gitconflict::unmerged_files(&self.original).is_empty() => {
                Ok(Merged::Conflicts)
            }
            Err(e) => Err(e),
        }
    }

    /// As git words it, with the copy's name where it would write its path.
    fn message(&self, branch: &str, into: &str, head: &str) -> String {
        let what = match branch {
            "" => format!("commit '{}'", &head[..head.len().min(7)]),
            branch => format!("branch '{branch}'"),
        };
        let of = if crate::copy_git::owns_git(std::path::Path::new(&self.copy)) {
            format!(" of {}", self.copy_name)
        } else {
            String::new()
        };
        match into {
            "" | "main" | "master" => format!("Merge {what}{of}"),
            into => format!("Merge {what}{of} into {into}"),
        }
    }
}

/// What merging `name` into its original would bring.
#[tauri::command(async)]
pub fn copy_merge_preview(name: String) -> Result<CopyMerge, String> {
    pair(&name)?.look()
}

/// Merges `name`'s commits into the branch its original is on.
#[tauri::command(async)]
pub fn copy_merge_into_original(name: String) -> Result<Merged, String> {
    let pair = pair(&name)?;
    let merged = pair.merge();
    crate::gitmoved::announce(&pair.original);
    merged
}

#[cfg(test)]
#[path = "copy_merge_tests.rs"]
mod tests;
