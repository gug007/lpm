// The git side of turn checkpoints (agent_checkpoint.rs): the working copy
// saved as a commit under a per-worktree ref, and the two ways back. HEAD, the
// user's index and ignored files are never touched: trees are built in a
// scratch index copied from the user's, and files go back through `git apply`
// or a two-tree `read-tree -u` on a scratch index.
use crate::git::{git_command, git_out};
use crate::gitscratch::{commit_tree, local, now_ms, ScratchIndex};
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::Path;
use std::process::Stdio;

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
    let out = scratch.git(&args).unwrap_or_default();
    out.split('\0')
        .filter(|path| !path.is_empty())
        .filter(|path| {
            std::fs::symlink_metadata(Path::new(&repo.top).join(path))
                .is_ok_and(|meta| meta.is_file() && meta.len() > BIG_UNTRACKED)
        })
        .map(String::from)
        .collect()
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

/// The files that differ between two saved copies.
pub(crate) fn changed_files(cwd: &str, from: &str, to: &str) -> Result<Vec<String>, String> {
    let mut args = vec!["diff-tree", "--name-only", "-z"];
    args.extend(DIFF);
    args.extend([from, to]);
    let out = git_out(cwd, &args)?;
    Ok(out
        .split('\0')
        .filter(|p| !p.is_empty())
        .map(String::from)
        .collect())
}

/// What turns `from` into `to`, as a patch `git apply` takes, but for the files
/// in `leave`, named from the worktree's top.
pub(crate) fn patch(cwd: &str, from: &str, to: &str, leave: &[String]) -> Result<Vec<u8>, String> {
    let left = leave
        .iter()
        .map(|file| format!(":(exclude,top,literal){file}"));
    patch_of(cwd, from, to, [":(top)".to_string()].into_iter().chain(left))
}

/// The same patch for one file alone.
pub(crate) fn file_patch(cwd: &str, from: &str, to: &str, file: &str) -> Result<Vec<u8>, String> {
    patch_of(cwd, from, to, [format!(":(top,literal){file}")].into_iter())
}

fn patch_of(
    cwd: &str,
    from: &str,
    to: &str,
    specs: impl Iterator<Item = String>,
) -> Result<Vec<u8>, String> {
    let mut args = vec!["diff-tree", "-p", "--binary", "--full-index"];
    args.extend(DIFF);
    args.extend([from, to, "--"]);
    let specs: Vec<String> = specs.collect();
    args.extend(specs.iter().map(String::as_str));
    run(cwd, &args, None)
}

/// Applies `patch` to the working copy alone, all of it or none.
pub(crate) fn apply(cwd: &str, repo: &Repo, patch: &[u8], check: bool) -> Result<(), String> {
    if patch.is_empty() {
        return Ok(());
    }
    let mut args = vec!["-C", repo.top.as_str(), "apply", "--whitespace=nowarn"];
    if check {
        args.push("--check");
    }
    args.push("-");
    run(cwd, &args, Some(patch)).map(|_| ())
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

/// Whether any of `paths` (the agent's own, absolute or from `cwd`) is somewhere
/// a checkpoint doesn't hold: outside the repo, or ignored.
pub(crate) fn uncovered(cwd: &str, repo: &Repo, paths: &[String]) -> bool {
    let top = format!("{}/", repo.top.replace('\\', "/").trim_end_matches('/'));
    let mut inside = Vec::new();
    for path in paths {
        let slashed = path.replace('\\', "/");
        let absolute = slashed.starts_with('/') || slashed.chars().nth(1) == Some(':');
        if !absolute {
            inside.push(slashed);
            continue;
        }
        let real = if slashed.starts_with(&top) || !local(cwd) {
            slashed
        } else {
            real_path(&slashed)
        };
        if !real.starts_with(&top) {
            return true;
        }
        inside.push(real);
    }
    if inside.is_empty() {
        return false;
    }
    let mut args = vec!["check-ignore", "--"];
    args.extend(inside.iter().map(String::as_str));
    match git_command(cwd, &args, &[]).output() {
        Ok(out) => out.status.code() != Some(1),
        Err(_) => true,
    }
}

/// `path` with its folder's links resolved, as git names the repo's own top.
pub(crate) fn real_path(path: &str) -> String {
    let path = Path::new(path);
    let resolved = match (path.parent(), path.file_name()) {
        (Some(parent), Some(name)) => dunce::canonicalize(parent).map(|p| p.join(name)),
        _ => dunce::canonicalize(path),
    };
    resolved
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .unwrap_or_else(|_| path.to_string_lossy().replace('\\', "/"))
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
    let mut cmd = git_command(cwd, args, &[]);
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
    let out = out?;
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
