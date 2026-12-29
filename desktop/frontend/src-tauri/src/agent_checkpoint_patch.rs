//! What turns some files of one saved copy (agent_checkpoint_git.rs) into
//! another's, as a patch. They are picked by the names git answers with, byte for
//! byte, so a wildcard, a space or a byte that isn't UTF-8 names only its own file.
use crate::agent_checkpoint_git::{names, run, run_in, Repo, DIFF};
use crate::gitscratch::ScratchIndex;
use std::collections::HashSet;

/// What turns `files` of `from`, named from the worktree's top, into `to`'s, as a
/// patch `git apply` takes.
pub(crate) fn patch(cwd: &str, from: &str, to: &str, files: &[String]) -> Result<Vec<u8>, String> {
    match with_files(cwd, from, to, files)? {
        Some(to) => between(cwd, from, &to),
        None => Ok(Vec::new()),
    }
}

/// `from` with `files`, named from the worktree's top, as `to` has them, as a tree;
/// None when both have them the same.
pub(crate) fn with_files(
    cwd: &str,
    from: &str,
    to: &str,
    files: &[String],
) -> Result<Option<String>, String> {
    let wanted: HashSet<&str> = files.iter().map(String::as_str).collect();
    if wanted.is_empty() {
        return Ok(None);
    }
    let mut args = vec!["diff-tree", "--raw", "--no-abbrev", "-z"];
    args.extend(DIFF);
    args.extend([from, to]);
    let out = run(cwd, &args, None)?;
    let mut fields = names(&out);
    let mut picked = Vec::new();
    let mut all = true;
    while let (Some(change), Some(path)) = (fields.next(), fields.next()) {
        if wanted.contains(String::from_utf8_lossy(path).as_ref()) {
            picked.extend(entry(change, path).ok_or("git's list of changes can't be read")?);
        } else {
            all = false;
        }
    }
    if picked.is_empty() {
        return Ok(None);
    }
    if all {
        return Ok(Some(to.to_string()));
    }
    let part = ScratchIndex::new(cwd, "patch")?;
    part.git(&["read-tree", from])?;
    run_in(
        &part,
        &["update-index", "-z", "--index-info"],
        Some(&picked),
    )?;
    part.git(&["write-tree"]).map(Some)
}

/// `path` as a change (":<mode> <mode> <sha> <sha> <status>") leaves it, for
/// `update-index --index-info`: a deleted one is all zeros on both sides.
fn entry(change: &[u8], path: &[u8]) -> Option<Vec<u8>> {
    let mut parts = change.split(|byte| *byte == b' ');
    let (mode, sha) = (parts.nth(1)?, parts.nth(1)?);
    Some([mode, b" ", sha, b"\t", path, b"\0"].concat())
}

/// What turns all of `from` into `to`, as a patch `git apply` takes.
pub(crate) fn between(cwd: &str, from: &str, to: &str) -> Result<Vec<u8>, String> {
    let mut args = vec!["diff-tree", "-p", "--binary", "--full-index"];
    args.extend(DIFF);
    args.extend([from, to]);
    run(cwd, &args, None)
}

/// Applies `patch` to the working copy alone. Git takes away every file it changes
/// before it writes the first, so one it can't write leaves the others gone
/// (agent_checkpoint_back.rs brings them back).
pub(crate) fn apply(cwd: &str, repo: &Repo, patch: &[u8]) -> Result<(), String> {
    if patch.is_empty() {
        return Ok(());
    }
    let args = ["-C", &repo.top, "apply", "--whitespace=nowarn", "-"];
    run(cwd, &args, Some(patch)).map(|_| ())
}

/// Applies `patch` to the files `scratch` holds, all of it or none.
pub(crate) fn apply_in(scratch: &ScratchIndex, repo: &Repo, patch: &[u8]) -> Result<(), String> {
    if patch.is_empty() {
        return Ok(());
    }
    let args = [
        "-C",
        &repo.top,
        "apply",
        "--cached",
        "--whitespace=nowarn",
        "-",
    ];
    run_in(scratch, &args, Some(patch)).map(|_| ())
}

#[cfg(test)]
#[path = "agent_checkpoint_patch_tests.rs"]
mod tests;
