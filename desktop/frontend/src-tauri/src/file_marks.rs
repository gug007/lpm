//! Names what a changed file was and is by its contents, for a review that ticks
//! files off: a tick holds until one of the two is something else.
use crate::agent_checkpoint::repo_of;
use crate::agent_checkpoint_git::run;
use crate::git::{cat_file_spec_ok, review_revs, FileDiffRequest};
use crate::gitbringapply::is_object_id;
use crate::gitpaths::{blob, Place};
use serde::Serialize;
use std::collections::HashMap;

/// Git's names for the two contents, empty where there is no file.
#[derive(Serialize, Debug, PartialEq, Default, Clone)]
pub struct FileMark {
    pub from: String,
    pub to: String,
}

/// The mark of each of `files`, as `git_file_diffs` reads them for the same
/// `source`, `base` and `head`.
#[tauri::command(async)]
pub fn git_file_marks(
    cwd: String,
    files: Vec<FileDiffRequest>,
    source: String,
    base: String,
    head: Option<String>,
) -> Result<HashMap<String, FileMark>, String> {
    let files: Vec<FileDiffRequest> = files
        .into_iter()
        .filter(|f| cat_file_spec_ok(&f.path))
        .collect();
    if files.is_empty() {
        return Ok(HashMap::new());
    }
    let sides = review_revs(&cwd, &source, base, head)?;
    let (from, to) = match &sides {
        Some((from, to)) => (from.as_str(), Some(to.as_str())),
        None => ("HEAD", None),
    };
    let was = stored(&cwd, from, &files)?;
    let is = match to {
        Some(to) => stored(&cwd, to, &files)?,
        None => on_disk(&cwd, &files)?,
    };
    Ok(files
        .into_iter()
        .zip(was.into_iter().zip(is))
        .map(|(file, (from, to))| (file.path, FileMark { from, to }))
        .collect())
}

fn stored(cwd: &str, rev: &str, files: &[FileDiffRequest]) -> Result<Vec<String>, String> {
    let specs: String = files
        .iter()
        .map(|f| format!("{}\n", blob(rev, &f.path)))
        .collect();
    let args = ["cat-file", "--batch-check=%(objectname)"];
    let out = run(cwd, &args, Some(specs.as_bytes()))?;
    let mut names = lines(&out).map(|line| if is_object_id(line) { line } else { "" });
    Ok(files
        .iter()
        .map(|_| names.next().unwrap_or_default().to_string())
        .collect())
}

/// Hashed the way `git add` would, writing nothing, so a file is called here what
/// it is called once it's saved or committed.
fn on_disk(cwd: &str, files: &[FileDiffRequest]) -> Result<Vec<String>, String> {
    let repo = repo_of(cwd).ok_or("This folder isn't in a Git repository any more.")?;
    let place = Place::of(cwd);
    let there: Vec<String> = files
        .iter()
        .filter(|f| f.status.as_deref() != Some("deleted"))
        .map(|f| place.to_top(&f.path))
        .collect();
    let hashed = |paths: &[String]| {
        let args = ["-C", &repo.top, "hash-object", "--stdin-paths"];
        let listed: String = paths.iter().map(|p| format!("{p}\n")).collect();
        run(cwd, &args, Some(listed.as_bytes()))
            .map(|out| lines(&out).map(String::from).collect::<Vec<_>>())
    };
    // Git stops at the first it can't read: a file just deleted, a submodule.
    let names = if there.is_empty() {
        Vec::new()
    } else {
        hashed(&there).unwrap_or_else(|_| {
            there
                .iter()
                .map(|path| {
                    hashed(std::slice::from_ref(path))
                        .ok()
                        .and_then(|names| names.into_iter().next())
                        .unwrap_or_default()
                })
                .collect()
        })
    };
    let mut names = names.into_iter();
    Ok(files
        .iter()
        .map(|f| match f.status.as_deref() {
            Some("deleted") => String::new(),
            _ => names.next().unwrap_or_default(),
        })
        .collect())
}

fn lines(out: &[u8]) -> impl Iterator<Item = &str> {
    out.split(|b| *b == b'\n')
        .map(|line| std::str::from_utf8(line).unwrap_or_default().trim_end())
}

#[cfg(test)]
#[path = "file_marks_tests.rs"]
mod tests;
