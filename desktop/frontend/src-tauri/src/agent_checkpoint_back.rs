//! Taking an agent's changes back alone (agent_checkpoint_restore.rs). Each
//! stretch of changes comes off a scratch copy of the files as they are now,
//! newest first, so what anyone changed since stays. Whether one was changed
//! again since, and so won't come off, shows before any file is written.
use crate::agent_checkpoint_git::{self as cgit, Repo};
use crate::agent_checkpoint_held::with_held;
use crate::agent_checkpoint_patch::{apply, apply_in, between, patch, with_files};
use crate::agent_checkpoint_restore::end_of;
use crate::agent_checkpoint_store::{self as store, Record};
use crate::agent_checkpoint_whose::among;
use crate::gitscratch::{local, ScratchIndex};
use std::cmp::Reverse;
use std::collections::HashSet;

const NOT_WRITTEN: &str =
    "Some files couldn't be written. Check that they aren't locked or read-only.";
const LEFT_CHANGED: &str =
    "Some files couldn't be written, and the ones already changed couldn't be put back. \
     All of them are saved as they were in Git commit";
const CHANGED_MEANWHILE: &str =
    "Some files changed while they were being put back, so none were. Those stay as they are now, \
     and how they were before is saved in Git commit";

/// Changes between two saved copies: `files` of them go back to `start`.
pub(crate) struct Stretch {
    pub(crate) start: String,
    pub(crate) end: String,
    pub(crate) files: Vec<String>,
}

impl Stretch {
    /// What `turn` changed, up to `now` when nothing says where it ended, but for
    /// what undoing it leaves.
    pub(crate) fn of(turn: &Record, now: &str) -> Result<Self, String> {
        let end = end_of(turn).unwrap_or_else(|| now.to_string());
        let mut stretch = Self::between(&turn.dir, &turn.start.commit, &end)?;
        let left = turn.left();
        stretch.files.retain(|file| !left.contains(file));
        Ok(stretch)
    }

    pub(crate) fn between(dir: &str, start: &str, end: &str) -> Result<Self, String> {
        Ok(Self {
            start: start.to_string(),
            end: end.to_string(),
            files: cgit::changed_files(dir, start, end)?,
        })
    }
}

/// The files `scratch` holds without `stretches`, newest first, as a tree; None
/// when one was changed again since. A file that is already back stays as it is.
pub(crate) fn without(
    dir: &str,
    repo: &Repo,
    scratch: &ScratchIndex,
    stretches: &[Stretch],
) -> Result<Option<String>, String> {
    let apart = match stretches.last() {
        Some(oldest) => cgit::differing(scratch, &oldest.start)?,
        None => HashSet::new(),
    };
    for stretch in stretches {
        let own = stretch.files.iter().filter(|file| apart.contains(*file));
        let mut files: Vec<String> = own.cloned().collect();
        if files.is_empty() {
            continue;
        }
        if stretches.len() > 1 {
            let differs = cgit::differing(scratch, &stretch.start)?;
            files.retain(|file| differs.contains(file));
        }
        let patch = patch(dir, &stretch.end, &stretch.start, &files)?;
        if apply_in(scratch, repo, &patch).is_err() {
            return Ok(None);
        }
    }
    scratch.git(&["write-tree"]).map(Some)
}

/// What an undo of a turn takes back.
pub(crate) struct Reach {
    /// The turns, newest first, and what each of them changed.
    pub(crate) turns: Vec<String>,
    pub(crate) stretches: Vec<Stretch>,
    /// Files put back already, or left as another agent's.
    left: HashSet<String>,
}

impl Reach {
    /// `turn` alone or, with `since`, every turn its chat took from it on.
    pub(crate) fn of(turn: &Record, now: &str, since: bool) -> Result<Self, String> {
        let mut own: Vec<Record> = store::read(|records| {
            records
                .iter()
                .filter(|r| r.id == turn.id || (since && r.follows(turn)))
                .cloned()
                .collect()
        });
        own.sort_by_key(|r| Reverse(r.at));
        let left = own.iter().flat_map(Record::left).collect();
        own.retain(|r| !r.undone);
        let stretches = own.iter().map(|r| Stretch::of(r, now));
        Ok(Self {
            stretches: stretches.collect::<Result<_, _>>()?,
            turns: own.into_iter().map(|r| r.id).collect(),
            left,
        })
    }

    /// Whether `after` still holds a change to one of `edited`, the files the chat
    /// says it edited, that no turn of it saved.
    pub(crate) fn missed(
        &self,
        turn: &Record,
        edited: &[String],
        after: &str,
    ) -> Result<bool, String> {
        let known = |file: &str| {
            let own = |stretch: &Stretch| stretch.files.iter().any(|own| own == file);
            self.left.contains(file) || self.stretches.iter().any(own)
        };
        let named =
            |path: &str, of: &dyn Fn(&str) -> bool| among(&turn.top, &turn.dir, path, of).is_some();
        let unknown: Vec<&String> = edited.iter().filter(|path| !named(path, &known)).collect();
        if unknown.is_empty() {
            return Ok(false);
        }
        let changed = cgit::changed_files(&turn.dir, &turn.start.commit, after)?;
        let differs = |file: &str| changed.iter().any(|path| path == file);
        Ok(unknown.iter().any(|path| named(path, &differs)))
    }
}

/// Writes what `after` has otherwise than `now`, the files as they are.
pub(crate) fn put(dir: &str, repo: &Repo, now: &str, after: &str) -> Result<(), String> {
    let patch = between(dir, now, after)?;
    apply(dir, repo, &patch).map_err(|e| {
        eprintln!("lpm: could not put files back in {dir}: {e}");
        stopped(dir, repo, now, after, NOT_WRITTEN.to_string())
    })
}

/// Takes back what a write from the saved copy `before` to `after` did until it failed,
/// and answers what to say: `why`, or where the files are saved when that fails too or
/// some hold something else by now.
pub(crate) fn stopped(dir: &str, repo: &Repo, before: &str, after: &str, why: String) -> String {
    match take_back_part(dir, repo, before, after) {
        Ok(true) => why,
        Ok(false) => format!("{CHANGED_MEANWHILE} {before:.10}."),
        Err(e) => {
            eprintln!("lpm: could not undo a write that failed in {dir}: {e}");
            format!("{LEFT_CHANGED} {before:.10}.")
        }
    }
}

/// Whether every file is as `before` has it again. One that is there as neither copy has
/// it was edited since, which can be why git refused to write, and stays.
fn take_back_part(dir: &str, repo: &Repo, before: &str, after: &str) -> Result<bool, String> {
    // Git takes a folder away with the last file in it, and `dir` can be one.
    let cwd = if local(dir) { repo.top.as_str() } else { dir };
    let mut files = cgit::changed_files(cwd, before, after)?;
    let (scratch, now) = cgit::working_tree(cwd, repo)?;
    let now = with_held(&scratch, repo, now, &files)?;
    let mut edited = cgit::held_otherwise(cwd, before, &now)?;
    let unwritten = cgit::held_otherwise(cwd, after, &now)?;
    edited.retain(|file| unwritten.contains(file));
    let written = files.len();
    files.retain(|file| !edited.contains(file));
    if let Some(whole) = with_files(cwd, &now, before, &files)? {
        cgit::rewind(&scratch, &now, &whole)?;
    }
    Ok(files.len() == written)
}

#[cfg(test)]
#[path = "agent_checkpoint_back_tests.rs"]
mod tests;
