//! Which files a saved copy (agent_checkpoint_git.rs) can put back. A save leaves
//! out what git ignores and files too big to keep, so one an earlier save held can
//! be missing from a later one and still be on disk.
use crate::agent_checkpoint_git::{from_top, held_at, listed, names, output, run, run_in, Repo};
use crate::agent_conversation_codex_commands::absolute;
use crate::gitscratch::{local, ScratchIndex};
use std::collections::HashSet;

/// Files looked for by their own names; for more, the folders they are in.
const LOOKED_FOR: usize = 100;

/// `now`, the working copy as `scratch` holds it, with those of `files` that a save
/// held and that are still there, whatever left them out of it: they would pass for
/// deleted, and an undo would write over them with no copy kept.
pub(crate) fn with_held(
    scratch: &ScratchIndex,
    repo: &Repo,
    now: String,
    files: &[String],
) -> Result<String, String> {
    let top = ["-C", repo.top.as_str()];
    let saved = run_in(scratch, &[&top[..], &["ls-files", "-z"]].concat(), None)?;
    let saved: HashSet<_> = names(&saved).map(String::from_utf8_lossy).collect();
    let missing: HashSet<&str> = files
        .iter()
        .map(String::as_str)
        .filter(|file| !saved.contains(*file))
        .collect();
    if missing.is_empty() {
        return Ok(now);
    }
    let within = within(&missing);
    let mut args = [&top[..], &["ls-files", "-z", "--others", "--"]].concat();
    args.extend(within.iter().map(String::as_str));
    let found = run_in(scratch, &args, None)?;
    let there: Vec<u8> = names(&found)
        .filter(|path| missing.contains(String::from_utf8_lossy(path).as_ref()))
        .flat_map(|path| path.iter().copied().chain([0]))
        .collect();
    if there.is_empty() {
        return Ok(now);
    }
    let args = [&top[..], &["update-index", "--add", "-z", "--stdin"]].concat();
    run_in(scratch, &args, Some(&there))?;
    scratch.git(&["write-tree"])
}

fn within(files: &HashSet<&str>) -> Vec<String> {
    let odd = |file: &str| file.contains(char::REPLACEMENT_CHARACTER);
    let mut within = files.clone();
    if within.len() > LOOKED_FOR || within.iter().any(|file| odd(file)) {
        within = files
            .iter()
            .map(|file| file.split('/').next().unwrap_or(file))
            .collect();
    }
    if within.len() > LOOKED_FOR || within.iter().any(|file| odd(file)) {
        return vec![":/".into()];
    }
    within
        .into_iter()
        .map(|file| format!(":(top,literal){file}"))
        .collect()
}

/// Those of `paths` (the agent's own, absolute or from `cwd`) somewhere a
/// checkpoint doesn't hold, outside the repo or ignored without being in `saved`:
/// named from the worktree's top, or by its name alone outside it.
pub(crate) fn uncovered(cwd: &str, repo: &Repo, saved: &str, paths: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    let mut inside = Vec::new();
    for path in paths {
        let path = absolute(path, cwd).replace('\\', "/");
        let held = if local(cwd) {
            held_at(&repo.top, &path)
        } else {
            from_top(&repo.top, &path)
        };
        match held {
            Some(file) => inside.push(file),
            None => out.push(path.rsplit('/').next().unwrap_or_default().to_string()),
        }
    }
    // One file git can't say anything of, in a submodule, would hide the others.
    let ignored = ignored(cwd, repo, &inside).unwrap_or_else(|| {
        inside
            .into_iter()
            .filter(|file| {
                ignored(cwd, repo, std::slice::from_ref(file)).is_none_or(|of| !of.is_empty())
            })
            .collect()
    });
    out.extend(not_in(cwd, saved, ignored));
    let mut seen = HashSet::new();
    out.retain(|name| seen.insert(name.clone()));
    out
}

/// Those of `files`, from the worktree's top, that git ignores; None when it can't say.
fn ignored(cwd: &str, repo: &Repo, files: &[String]) -> Option<Vec<String>> {
    if files.is_empty() {
        return Some(Vec::new());
    }
    let args = ["-C", &repo.top, "check-ignore", "-z", "--stdin"];
    let out = output(cwd, &args, &[], Some(files.join("\0").as_bytes())).ok()?;
    matches!(out.status.code(), Some(0 | 1)).then(|| listed(&out.stdout).collect())
}

/// Those of `files` that the saved copy `tree` lacks.
fn not_in(cwd: &str, tree: &str, mut files: Vec<String>) -> Vec<String> {
    let asked: String = files
        .iter()
        .map(|file| format!("{tree}:{}\n", file.replace('\n', "")))
        .collect();
    if asked.is_empty() {
        return files;
    }
    let out = run(cwd, &["cat-file", "--batch-check"], Some(asked.as_bytes())).unwrap_or_default();
    let out = String::from_utf8_lossy(&out);
    let mut answers = out.lines();
    files.retain(|_| answers.next().is_none_or(|line| line.ends_with(" missing")));
    files
}

#[cfg(test)]
#[path = "agent_checkpoint_held_tests.rs"]
mod tests;
