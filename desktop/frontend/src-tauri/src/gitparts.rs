//! Committing some of a file's changes and leaving the rest for later. Each run
//! of added and removed lines is one change. The version a commit takes is put
//! together from git's own two stored versions of the file, the last commit's
//! and the one `git add` would store, so the working copy is only ever read and
//! the lines come out byte for byte. The pick names both versions, and one made
//! on any other is refused.
use crate::agent_checkpoint_git::run;
use crate::git::{git_command, git_out, path_args};
use crate::gitconflict::{name_files, nul_separated, unmerged_files};
use crate::githeaddiff::PLAIN;
use crate::gitpaths::Place;
use crate::gitscratch::ScratchIndex;
use crate::secretscan::{scan_diff, SecretFinding};
use lines::{apply, changes};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

mod lines;

/// Past this a file goes in whole: a diff this long isn't read change by change.
const MAX_DIFF_BYTES: usize = 512 * 1024;

const SPLIT: &str = "Couldn't tell this file's changes apart. Commit the whole file instead.";

/// A file's changes, to pick from.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FileParts {
    /// The two versions the changes are between, which a pick hands back.
    pub stamp: String,
    /// The hunks, with git's usual context. A run of `+` and `-` lines is one
    /// change, numbered from 0 in the order they come.
    pub diff: String,
    pub parts: usize,
    /// Its permissions changed too, which go in only with all of its changes.
    pub mode_changed: bool,
}

/// The changes picked in one file.
#[derive(Deserialize, Debug, Clone, PartialEq)]
pub struct PickedParts {
    pub path: String,
    pub stamp: String,
    pub parts: Vec<usize>,
}

/// A changed file whose changes can be told apart, as the last commit has it and
/// as `git add` would store it now.
struct Versions {
    top: String,
    old_mode: String,
    new_mode: String,
    old: String,
    new: String,
}

impl Versions {
    fn stamp(&self) -> String {
        format!("{}:{}", self.old, self.new)
    }
}

/// One picked file, ready for the index.
#[derive(Debug)]
pub(crate) struct PartStage {
    path: String,
    top: String,
    mode: String,
    old: String,
    new: String,
    blob: String,
}

/// The changes in `path`, or `null` when it only goes in whole: a file added,
/// deleted or renamed, or one that isn't plain text.
#[tauri::command(async)]
pub fn git_file_parts(cwd: String, path: String) -> Result<Option<FileParts>, String> {
    let mut found = versions(&cwd, &[path.as_str()])?;
    let Some(file) = found.remove(&path) else {
        return Ok(None);
    };
    let Some(diff) = hunks(&cwd, &file.old, &file.new)? else {
        return Ok(None);
    };
    let parts = changes(&diff).len();
    if parts == 0 {
        return Ok(None);
    }
    Ok(Some(FileParts {
        stamp: file.stamp(),
        diff: String::from_utf8_lossy(&diff).into_owned(),
        parts,
        mode_changed: file.old_mode != file.new_mode,
    }))
}

/// Stores the version of each picked file that a commit takes. Nothing the user
/// has is touched, and a file that changed since it was read is an error.
pub(crate) fn build(cwd: &str, picked: &[PickedParts]) -> Result<Vec<PartStage>, String> {
    as_picked(cwd, picked)?
        .into_iter()
        .zip(picked)
        .map(|(file, p)| {
            let blob = assemble(cwd, &file, &p.parts)?;
            Ok(PartStage {
                path: p.path.clone(),
                top: file.top,
                mode: if blob == file.new {
                    file.new_mode
                } else {
                    file.old_mode
                },
                old: file.old,
                new: file.new,
                blob,
            })
        })
        .collect()
}

/// The picked files, in order, each still the one it was picked from.
fn as_picked(cwd: &str, picked: &[PickedParts]) -> Result<Vec<Versions>, String> {
    if picked.is_empty() {
        return Ok(Vec::new());
    }
    let paths: Vec<&str> = picked.iter().map(|p| p.path.as_str()).collect();
    let mut found = versions(cwd, &paths)?;
    let moved: Vec<String> = picked
        .iter()
        .filter(|p| found.get(&p.path).is_none_or(|v| v.stamp() != p.stamp))
        .map(|p| p.path.clone())
        .collect();
    if !moved.is_empty() {
        return Err(changed_since(&moved));
    }
    picked
        .iter()
        .map(|p| {
            found
                .remove(&p.path)
                .ok_or_else(|| format!("{} was picked twice.", p.path))
        })
        .collect()
}

/// Puts the built versions in the index, in place of the last commit's.
pub(crate) fn stage(cwd: &str, files: &[PartStage]) -> Result<(), String> {
    if files.is_empty() {
        return Ok(());
    }
    let entries: Vec<String> = files
        .iter()
        .map(|f| format!("{},{},{}", f.mode, f.blob, f.top))
        .collect();
    git_out(cwd, &indexing(&entries)).map(|_| ())
}

/// Puts `<mode>,<blob>,<path>` entries in an index.
fn indexing(entries: &[String]) -> Vec<&str> {
    let each = entries.iter().flat_map(|entry| ["--cacheinfo", entry]);
    ["update-index", "--add"].into_iter().chain(each).collect()
}

/// The files whose working copy a hook rewrote. Their unpicked changes keep them
/// different from what was committed anyway, so the versions are compared.
pub(crate) fn rewritten(cwd: &str, files: &[PartStage]) -> Vec<String> {
    let paths: Vec<&str> = files.iter().map(|f| f.path.as_str()).collect();
    let now = versions(cwd, &paths).unwrap_or_default();
    files
        .iter()
        .filter(|f| now.get(&f.path).is_none_or(|v| v.new != f.new))
        .map(|f| f.path.clone())
        .collect()
}

/// What the picks change, in the form `git diff` has it, for the AI's message.
pub(crate) fn picked_diff(cwd: &str, picked: &[PickedParts]) -> Result<String, String> {
    let mut out = String::new();
    for file in build(cwd, picked)? {
        let diff = hunks(cwd, &file.old, &file.blob)?.ok_or(SPLIT)?;
        out.push_str(&with_header(&file.top, &diff));
    }
    Ok(out)
}

/// `scan_diff` for the picked changes, at the lines the file has them on.
pub(crate) fn secrets(cwd: &str, picked: &[PickedParts]) -> Result<Vec<SecretFinding>, String> {
    let mut found = Vec::new();
    for (file, pick) in as_picked(cwd, picked)?.iter().zip(picked) {
        let diff = hunks(cwd, &file.old, &file.new)?.ok_or(SPLIT)?;
        let changes = changes(&diff);
        let taken = |line: u32| {
            line == 0
                || pick.parts.iter().any(|p| {
                    changes
                        .get(*p)
                        .is_some_and(|c| c.new.contains(&(line as usize - 1)))
                })
        };
        let whole = scan_diff(&with_header(&file.top, &diff));
        found.extend(whole.into_iter().filter(|f| taken(f.line)));
    }
    Ok(found)
}

fn with_header(top: &str, hunks: &[u8]) -> String {
    let hunks = String::from_utf8_lossy(hunks);
    let end = if hunks.ends_with('\n') { "" } else { "\n" };
    format!("diff --git a/{top} b/{top}\n--- a/{top}\n+++ b/{top}\n{hunks}{end}")
}

fn changed_since(files: &[String]) -> String {
    format!(
        "{} changed after you picked {} changes. Check {} again.",
        name_files(files),
        if files.len() == 1 { "its" } else { "their" },
        if files.len() == 1 { "it" } else { "them" },
    )
}

/// The files of `paths` that can go in by parts, by path. Each one's `new` side
/// is what `git add` stores, line endings and encodings converted, found out in
/// an index of its own.
fn versions(cwd: &str, paths: &[&str]) -> Result<HashMap<String, Versions>, String> {
    if paths.is_empty() || crate::gitresolve::merging(cwd) {
        return Ok(HashMap::new());
    }
    let place = Place::of(cwd);
    let tops: Vec<String> = paths.iter().map(|p| place.to_top(p)).collect();
    let names: Vec<&str> = tops.iter().map(String::as_str).collect();
    let tree = path_args(&["ls-tree", "-z", "--full-tree", "HEAD"], &names);
    // Before the first commit every file is new.
    let committed: HashMap<String, (String, String)> = git_out(cwd, &tree)
        .map(|out| tree_entries(&out))
        .unwrap_or_default();
    let unmerged = unmerged_files(cwd);
    let filtered = filtered(cwd, paths);
    let regular: Vec<(&str, &String)> = paths
        .iter()
        .copied()
        .zip(&tops)
        .filter(|(path, top)| {
            committed.contains_key(*top)
                && !filtered.contains(*path)
                && !unmerged.iter().any(|u| u == path)
        })
        .collect();
    if regular.is_empty() {
        return Ok(HashMap::new());
    }

    let scratch = ScratchIndex::new(cwd, "parts")?;
    let entries: Vec<String> = regular
        .iter()
        .map(|(_, top)| {
            let (mode, blob) = &committed[*top];
            format!("{mode},{blob},{top}")
        })
        .collect();
    scratch.git(&indexing(&entries))?;
    let own: Vec<&str> = regular.iter().map(|(path, _)| *path).collect();
    scratch.git(&path_args(&["add", "-u"], &own))?;
    let listed = scratch.git(&path_args(&["ls-files", "-s", "-z", "--full-name"], &own))?;
    let now = index_entries(&listed);

    Ok(regular
        .into_iter()
        .filter_map(|(path, top)| {
            let (mode, old) = &committed[top];
            let (new_mode, new) = now.get(top)?;
            (is_regular(new_mode) && old != new).then(|| {
                let file = Versions {
                    top: top.clone(),
                    old_mode: mode.clone(),
                    new_mode: new_mode.clone(),
                    old: old.clone(),
                    new: new.clone(),
                };
                (path.to_string(), file)
            })
        })
        .collect())
}

fn is_regular(mode: &str) -> bool {
    matches!(mode, "100644" | "100755")
}

/// `<mode> <type> <blob>\t<path>`, the plain files of them, by path.
fn tree_entries(raw: &str) -> HashMap<String, (String, String)> {
    entries(raw, 2)
}

/// `<mode> <blob> <stage>\t<path>`, by path.
fn index_entries(raw: &str) -> HashMap<String, (String, String)> {
    entries(raw, 1)
}

fn entries(raw: &str, blob_at: usize) -> HashMap<String, (String, String)> {
    raw.split('\0')
        .filter_map(|entry| {
            let (about, path) = entry.split_once('\t')?;
            let about: Vec<&str> = about.split(' ').collect();
            let (mode, blob) = (*about.first()?, *about.get(blob_at)?);
            is_regular(mode).then(|| (path.to_string(), (mode.to_string(), blob.to_string())))
        })
        .collect()
}

/// The files a filter rewrites on their way in (Git LFS, git-crypt): what git
/// stores isn't the text in the file.
fn filtered(cwd: &str, paths: &[&str]) -> HashSet<String> {
    let args = [&["check-attr", "-z", "filter", "--"], paths].concat();
    let raw = git_command(cwd, &args, &[])
        .output()
        .map(|o| nul_separated(&o.stdout))
        .unwrap_or_default();
    raw.chunks_exact(3)
        .filter(|entry| !matches!(entry[2].as_str(), "unspecified" | "unset"))
        .map(|entry| entry[0].clone())
        .collect()
}

/// The hunks between two stored versions, or `None` for one that isn't text or
/// is too long. Its options are spelled out, so the same two versions always
/// split into the same changes.
fn hunks(cwd: &str, old: &str, new: &str) -> Result<Option<Vec<u8>>, String> {
    let options = [
        "--no-textconv",
        "--diff-algorithm=myers",
        "--indent-heuristic",
        "--unified=3",
        "--inter-hunk-context=0",
    ];
    let args = [&["diff"], &PLAIN[..], &options, &[old, new]].concat();
    let diff = run(cwd, &args, None)?;
    // Git's own header comes before the first of them.
    let Some(end) = diff.windows(4).position(|at| at == b"\n@@ ") else {
        return Ok(None);
    };
    let hunks = &diff[end + 1..];
    Ok((hunks.len() <= MAX_DIFF_BYTES).then(|| hunks.to_vec()))
}

/// Stores the version of `file` with only `parts` of its changes.
fn assemble(cwd: &str, file: &Versions, parts: &[usize]) -> Result<String, String> {
    let diff = hunks(cwd, &file.old, &file.new)?.ok_or(SPLIT)?;
    let changes = changes(&diff);
    let picked: HashSet<usize> = parts.iter().copied().collect();
    if picked.is_empty() || picked.iter().any(|p| *p >= changes.len()) {
        return Err(changed_since(&[file.top.clone()]));
    }
    let old = run(cwd, &["cat-file", "blob", &file.old], None)?;
    let new = run(cwd, &["cat-file", "blob", &file.new], None)?;
    // Every change made has to give the new version back, or the diff was misread
    // and no part of it can be trusted.
    let all: HashSet<usize> = (0..changes.len()).collect();
    if apply(&old, &new, &changes, &all).as_deref() != Some(&new[..]) {
        return Err(SPLIT.into());
    }
    store(cwd, &apply(&old, &new, &changes, &picked).ok_or(SPLIT)?)
}

/// Writes `content` as a git blob, as it is.
fn store(cwd: &str, content: &[u8]) -> Result<String, String> {
    let args = ["hash-object", "-w", "--no-filters", "--stdin"];
    run(cwd, &args, Some(content)).map(|name| String::from_utf8_lossy(&name).trim().to_string())
}

#[cfg(test)]
#[path = "gitparts_tests.rs"]
mod tests;
