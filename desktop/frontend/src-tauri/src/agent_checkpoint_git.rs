// The git side of turn checkpoints (agent_checkpoint.rs): the working copy
// saved as a commit under a per-worktree ref, and the two ways back. HEAD, the
// user's index and ignored files are never touched: trees are built in a
// scratch index copied from the user's, and files go back through `git apply`
// or a two-tree `read-tree -u` on a scratch index.
use crate::git::{git_command, git_out};
use crate::gitscratch::{commit_tree, local, now_ms, ScratchIndex};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::io::Write;
use std::path::Path;
use std::process::{Output, Stdio};

pub(crate) const REF_PREFIX: &str = "refs/worktree/lpm-checkpoints/";
/// Untracked files bigger than this stay out: a video or a database dump would
/// be written into the repo's objects at every turn.
const BIG_UNTRACKED: u64 = 5 << 20;
const MESSAGE: &str = "lpm: checkpoint";

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub(crate) struct Repo {
    pub(crate) top: String,
    pub(crate) git_dir: String,
}

/// The repo `cwd` is in, or None outside one.
pub(crate) fn repo(cwd: &str) -> Option<Repo> {
    let out = git_out(cwd, &["rev-parse", "--show-toplevel", "--absolute-git-dir"]).ok()?;
    let mut lines = out.lines().map(str::trim).filter(|l| !l.is_empty());
    Some(Repo {
        top: lines.next()?.to_string(),
        git_dir: lines.next()?.to_string(),
    })
}

/// A saved working copy: the ref it's kept under, and what it holds.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub(crate) struct Snap {
    pub(crate) id: String,
    pub(crate) commit: String,
    pub(crate) tree: String,
    /// HEAD when it was taken; empty before the first commit.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub(crate) head: String,
}

/// The working copy as a tree, built in a scratch index that holds it after.
pub(crate) fn working_tree(cwd: &str, repo: &Repo) -> Result<(ScratchIndex, String), String> {
    let scratch = ScratchIndex::copied(cwd, &repo.git_dir, "checkpoint")?;
    let excluded: Vec<String> = big_untracked(cwd, repo, &scratch)
        .iter()
        .map(|path| format!(":(top,literal,exclude){path}"))
        .collect();
    let mut args = vec!["add", "-A", "--", ":/"];
    args.extend(excluded.iter().map(String::as_str));
    scratch.git(&args)?;
    let tree = scratch.git(&["write-tree"])?;
    Ok((scratch, tree))
}

/// Only where the files can be read from here: a remote folder's sizes would
/// cost a round trip each.
fn big_untracked(cwd: &str, repo: &Repo, scratch: &ScratchIndex) -> Vec<String> {
    if !local(cwd) {
        return Vec::new();
    }
    let args = [
        "ls-files",
        "-z",
        "--others",
        "--exclude-standard",
        "--full-name",
        "--",
        ":/",
    ];
    let out = run_in(scratch, &args, None).unwrap_or_default();
    listed(&out).filter(|path| big(repo, path)).collect()
}

fn big(repo: &Repo, path: &str) -> bool {
    std::fs::symlink_metadata(Path::new(&repo.top).join(path))
        .is_ok_and(|meta| meta.is_file() && meta.len() > BIG_UNTRACKED)
}

pub(crate) fn head(cwd: &str) -> String {
    crate::gitdiscards::head(cwd).unwrap_or_default()
}

/// Saves the working copy, or hands back `last` when nothing changed since it.
pub(crate) fn snapshot(cwd: &str, repo: &Repo, last: Option<&Snap>) -> Result<Snap, String> {
    let (_scratch, tree) = working_tree(cwd, repo)?;
    save(cwd, tree, last)
}

/// Keeps `tree` under a ref of its own, unless `last` already holds it.
pub(crate) fn save(cwd: &str, tree: String, last: Option<&Snap>) -> Result<Snap, String> {
    let head = head(cwd);
    if let Some(last) = last.filter(|l| l.tree == tree && l.head == head && kept(cwd, &l.id)) {
        return Ok(last.clone());
    }
    let parents: Vec<&str> = [head.as_str()]
        .into_iter()
        .filter(|h| !h.is_empty())
        .collect();
    let commit = commit_tree(cwd, &tree, &parents, MESSAGE)?;
    let id = claim_ref(cwd, &commit)?;
    Ok(Snap {
        id,
        commit,
        tree,
        head,
    })
}

fn kept(cwd: &str, id: &str) -> bool {
    git_out(
        cwd,
        &["rev-parse", "--verify", "-q", &format!("{REF_PREFIX}{id}")],
    )
    .is_ok()
}

fn claim_ref(cwd: &str, sha: &str) -> Result<String, String> {
    let start = now_ms();
    for n in 0..20 {
        let id = (start + n).to_string();
        let name = format!("{REF_PREFIX}{id}");
        if git_out(cwd, &["update-ref", &name, sha, ""]).is_ok() {
            return Ok(id);
        }
    }
    Err("couldn't name the checkpoint".into())
}

pub(crate) const DIFF: [&str; 4] = [
    "-r",
    "--no-renames",
    "--ignore-submodules=all",
    "--no-color",
];

/// What git lists with `-z`: a name can start or end with a space.
pub(crate) fn names(out: &[u8]) -> impl Iterator<Item = &[u8]> {
    out.split(|byte| *byte == 0).filter(|name| !name.is_empty())
}

pub(crate) fn listed(out: &[u8]) -> impl Iterator<Item = String> + '_ {
    names(out).map(|name| String::from_utf8_lossy(name).into_owned())
}

/// The files that differ between two saved copies.
pub(crate) fn changed_files(cwd: &str, from: &str, to: &str) -> Result<Vec<String>, String> {
    changes(cwd, &[], from, to)
}

/// The files `to` holds otherwise than `from`, or that `from` lacks.
pub(crate) fn held_otherwise(cwd: &str, from: &str, to: &str) -> Result<HashSet<String>, String> {
    Ok(changes(cwd, &["--diff-filter=d"], from, to)?
        .into_iter()
        .collect())
}

fn changes(cwd: &str, only: &[&str], from: &str, to: &str) -> Result<Vec<String>, String> {
    let mut args = vec!["diff-tree", "--name-only", "-z"];
    args.extend(DIFF);
    args.extend(only);
    args.extend([from, to]);
    Ok(listed(&run(cwd, &args, None)?).collect())
}

/// The files, from the worktree's top, that `scratch` holds otherwise than `tree`.
pub(crate) fn differing(scratch: &ScratchIndex, tree: &str) -> Result<HashSet<String>, String> {
    let args = [
        "diff-index",
        "--cached",
        "--name-only",
        "-z",
        "--no-renames",
        "--ignore-submodules=all",
        tree,
    ];
    Ok(listed(&run_in(scratch, &args, None)?).collect())
}

/// Puts the working copy that `scratch` holds as `now` back to `target`: files
/// that differ are written, files `target` lacks are deleted. Refuses before
/// changing anything when a file changed since `now`, or when it would
/// overwrite an ignored file.
pub(crate) fn rewind(scratch: &ScratchIndex, now: &str, target: &str) -> Result<(), String> {
    scratch
        .git(&["read-tree", "-m", "-u", now, target])
        .map(|_| ())
}

/// `path` with its folder's links resolved, as git names the repo's own top. Where
/// that folder is gone, those of the nearest one still there.
pub(crate) fn real_path(path: &str) -> String {
    let path = Path::new(path);
    let resolved = match path.file_name() {
        Some(_) => path.ancestors().skip(1).find_map(|folder| {
            let rest = path.strip_prefix(folder).ok()?;
            Some(dunce::canonicalize(folder).ok()?.join(rest))
        }),
        None => dunce::canonicalize(path).ok(),
    };
    resolved
        .unwrap_or_else(|| path.to_path_buf())
        .to_string_lossy()
        .replace('\\', "/")
}

/// `path` from the worktree's top, where its links lead, its own included: git
/// holds what a link points to under its own name. None outside the worktree.
pub(crate) fn held_at(top: &str, path: &str) -> Option<String> {
    let real = |path: &str| {
        dunce::canonicalize(path)
            .map(|p| p.to_string_lossy().replace('\\', "/"))
            .unwrap_or_else(|_| real_path(path))
    };
    let path = real(path);
    from_top(top, &path).or_else(|| from_top(&real(top), &path))
}

pub(crate) fn from_top(top: &str, path: &str) -> Option<String> {
    let top = format!("{}/", top.replace('\\', "/").trim_end_matches('/'));
    path.strip_prefix(&top).map(String::from)
}

/// The checkpoints kept in this worktree, by id.
pub(crate) fn kept_ids(cwd: &str) -> Vec<String> {
    let out =
        git_out(cwd, &["for-each-ref", "--format=%(refname)", REF_PREFIX]).unwrap_or_default();
    out.lines()
        .filter_map(|line| line.trim().strip_prefix(REF_PREFIX))
        .map(String::from)
        .collect()
}

pub(crate) fn forget(cwd: &str, ids: &[String]) {
    if ids.is_empty() {
        return;
    }
    let script: String = ids
        .iter()
        .map(|id| format!("delete {REF_PREFIX}{id}\n"))
        .collect();
    let _ = run(cwd, &["update-ref", "--stdin"], Some(script.as_bytes()));
}

/// Raw stdout of git, `input` on its stdin; stderr as the error.
pub(crate) fn run(cwd: &str, args: &[&str], input: Option<&[u8]>) -> Result<Vec<u8>, String> {
    done(output(cwd, args, &[], input)?)
}

/// [`run`] on the files `scratch` holds.
pub(crate) fn run_in(
    scratch: &ScratchIndex,
    args: &[&str],
    input: Option<&[u8]>,
) -> Result<Vec<u8>, String> {
    let envs = [("GIT_INDEX_FILE", scratch.path.as_str())];
    done(output(scratch.cwd(), args, &envs, input)?)
}

pub(crate) fn output(
    cwd: &str,
    args: &[&str],
    envs: &[(&str, &str)],
    input: Option<&[u8]>,
) -> Result<Output, String> {
    let mut cmd = git_command(cwd, args, envs);
    cmd.stdin(if input.is_some() {
        Stdio::piped()
    } else {
        Stdio::null()
    })
    .stdout(Stdio::piped())
    .stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| e.to_string())?;
    let writer = match (input, child.stdin.take()) {
        (Some(bytes), Some(mut stdin)) => {
            let bytes = bytes.to_vec();
            Some(std::thread::spawn(move || {
                let _ = stdin.write_all(&bytes);
            }))
        }
        _ => None,
    };
    let out = child.wait_with_output().map_err(|e| e.to_string());
    if let Some(writer) = writer {
        let _ = writer.join();
    }
    out
}

fn done(out: Output) -> Result<Vec<u8>, String> {
    if out.status.success() {
        return Ok(out.stdout);
    }
    let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
    Err(if err.is_empty() {
        format!("git exited with status {}", out.status)
    } else {
        err
    })
}

#[cfg(test)]
#[path = "agent_checkpoint_git_tests.rs"]
pub(crate) mod tests;
