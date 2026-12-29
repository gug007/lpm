//! The commits that go with a copy's folder: they're on no remote, and the project
//! it was made from doesn't have them. A copy has a repository of its own, so what
//! is on its other branches goes as well. A worktree shares its repository and only
//! takes the branch lpm made for it along.
use crate::config;
use crate::git::{git_command, git_out};
use crate::{copy_worktrees, ignored_own};
use serde::Serialize;
use std::cell::OnceCell;
use std::collections::HashSet;
use std::io::Write;
use std::path::Path;
use std::process::Stdio;

#[derive(Serialize, Debug, PartialEq, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct OnlyHere {
    pub commits: u64,
    /// Those of them that what's checked out in the copy doesn't have, so its merged
    /// pull request says nothing about them.
    pub off_head: u64,
    /// Stashes its original doesn't have. A worktree's are its repository's, which stays.
    pub stashes: u64,
    /// The commit checked out, so a later look can tell whether it's still the one
    /// that was looked at.
    pub head: String,
    /// The branch lpm made for a worktree, which goes with it unless it's asked to
    /// stay (`remove_project`'s `keep_branch`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub branch: Option<String>,
    /// The copy whose folder that branch is in, when it isn't the original.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub branch_in: Option<String>,
    /// Those of the commits that go even when that branch stays.
    #[serde(skip_serializing_if = "is_zero")]
    pub off_branch: u64,
    /// The files Git ignores, such as a `.env`, that its original doesn't have the same.
    /// `None` when they weren't compared, which an older lpm never does, or not all of
    /// them: nobody can say then that nothing is lost.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ignored: Option<Vec<String>>,
}

impl OnlyHere {
    /// What goes when a worktree's branch stays: all of it where there is none to keep.
    pub(crate) fn without_branch(self) -> Self {
        if self.branch.is_none() {
            return self;
        }
        Self {
            commits: self.off_branch,
            off_head: 0,
            ..self
        }
    }
}

fn is_zero(count: &u64) -> bool {
    *count == 0
}

/// `None` when the folder is no copy's, or when Git can't tell. `ignored` also
/// compares the files Git ignores.
#[tauri::command(async)]
pub fn copy_only_here(cwd: String, ignored: Option<bool>) -> Option<OnlyHere> {
    let is_here = |name: &String| {
        config::project_root(name).is_ok_and(|(root, is_remote)| !is_remote && root == cwd)
    };
    let name = config::project_names().into_iter().find(is_here)?;
    match ignored {
        Some(true) => with_ignored(&name, None),
        _ => of_project(&name),
    }
}

/// All of it, for whoever is about to delete the copy. `ignored` are the files Git
/// ignores there, when they've been listed already.
pub(crate) fn with_ignored(name: &str, ignored: Option<Vec<String>>) -> Option<OnlyHere> {
    let answer = of_project(name)?;
    let own = || {
        let (root, _) = config::project_root(name).ok()?;
        let (original, _) = config::project_root(&config::peek_parent(name)?).ok()?;
        ignored_own::of_copy(&root, &original, ignored)
    };
    Some(OnlyHere {
        ignored: own(),
        ..answer
    })
}

/// Its commits and stashes alone.
pub(crate) fn of_project(name: &str) -> Option<OnlyHere> {
    let original = config::peek_parent(name)?;
    let (root, is_remote) = config::project_root(name).ok()?;
    if is_remote || root.trim().is_empty() {
        return None;
    }
    if config::peek_worktree(name) {
        let dropped = crate::projects_crud::branch_dropped_with(name, &root);
        let answer = of_worktree(&root, dropped)?;
        let keeper = answer
            .branch
            .as_ref()
            .and_then(|_| copy_worktrees::keeper(name, &root));
        return Some(OnlyHere {
            branch_in: keeper.map(|copy| config::project_display_name(&copy)),
            ..answer
        });
    }
    // The repository of a folder around it stays.
    if !crate::copy_git::owns_git(Path::new(&root)) {
        return Some(OnlyHere::default());
    }
    let original = config::project_root(&original)
        .ok()
        .map(|(root, _)| root)
        .filter(|root| Path::new(root).is_dir());
    let stashes = stashes_only_in(&root, original.as_deref())?;
    let answer = Kept::of_copy(&root, original.as_deref())?.answer(&root, original.as_deref())?;
    Some(OnlyHere { stashes, ..answer })
}

fn of_worktree(root: &str, dropped: Option<String>) -> Option<OnlyHere> {
    let gone = Kept::of_worktree(root, dropped.as_deref())?;
    let stays = gone.with_branch_kept();
    let branch = dropped.filter(|_| stays.is_some());
    let answer = gone.answer(root, None)?;
    let off_branch = match stays {
        Some(stays) if answer.commits > 0 => stays.count(root, None, &OnceCell::new())?,
        _ => 0,
    };
    Some(OnlyHere {
        branch,
        off_branch,
        ..answer
    })
}

fn stashes_only_in(root: &str, original: Option<&str>) -> Option<u64> {
    let listed = |root: &str| git_out(root, &["stash", "list", "--format=%H"]);
    let own = listed(root).ok()?;
    if own.is_empty() {
        return Some(0);
    }
    let kept = original
        .and_then(|root| listed(root).ok())
        .unwrap_or_default();
    let kept: HashSet<&str> = kept.lines().collect();
    Some(own.lines().filter(|id| !kept.contains(id)).count() as u64)
}

/// What goes with the folder, and what is still there afterwards, as commit ids.
struct Kept {
    head: Option<String>,
    tips: Vec<String>,
    kept: HashSet<String>,
    /// The tip of the branch that goes with a worktree, when that's there.
    branch: Option<String>,
}

impl Kept {
    fn of_copy(root: &str, original: Option<&str>) -> Option<Self> {
        let mut kept: HashSet<String> = ids(refs(root, &["refs/remotes"])?).collect();
        if let Some(original) = original {
            kept.extend(ids(refs(original, &["refs/heads", "refs/remotes"])?));
            kept.extend(crate::gitdiscards::head(original));
        }
        let tips = ids(refs(root, &["refs/heads"])?).collect();
        Some(Self::new(root, tips, kept))
    }

    fn of_worktree(root: &str, dropped: Option<&str>) -> Option<Self> {
        let dropped = dropped.map(|branch| format!("refs/heads/{branch}"));
        let (gone, stays): (Vec<_>, Vec<_>) = refs(root, &["refs/heads", "refs/remotes"])?
            .into_iter()
            .partition(|(_, name)| Some(name) == dropped.as_ref());
        let gone: Vec<String> = ids(gone).collect();
        Some(Self {
            branch: gone.first().cloned(),
            ..Self::new(root, gone, ids(stays).collect())
        })
    }

    /// What goes when the worktree's branch stays: only what's checked out can.
    fn with_branch_kept(&self) -> Option<Self> {
        let mut kept = self.kept.clone();
        kept.insert(self.branch.clone()?);
        Some(Self {
            head: self.head.clone(),
            tips: self.head.iter().cloned().collect(),
            kept,
            branch: None,
        })
    }

    fn new(root: &str, mut tips: Vec<String>, kept: HashSet<String>) -> Self {
        let head = crate::gitdiscards::head(root);
        tips.extend(head.clone());
        Self {
            head,
            tips,
            kept,
            branch: None,
        }
    }

    fn answer(mut self, root: &str, original: Option<&str>) -> Option<OnlyHere> {
        let lent = OnceCell::new();
        let commits = self.count(root, original, &lent)?;
        let head = self.head.take();
        self.kept.extend(head.clone());
        let off_head = if commits == 0 {
            0
        } else {
            self.count(root, original, &lent)?
        };
        Some(OnlyHere {
            commits,
            off_head,
            head: head.unwrap_or_default(),
            ..OnlyHere::default()
        })
    }

    fn count(
        &self,
        root: &str,
        original: Option<&str>,
        lent: &OnceCell<Option<String>>,
    ) -> Option<u64> {
        let Some(asked) = self.question() else {
            return Some(0);
        };
        let lent = lent.get_or_init(|| original.and_then(objects_of));
        let envs: Vec<_> = lent
            .iter()
            .map(|objects| ("GIT_ALTERNATE_OBJECT_DIRECTORIES", objects.as_str()))
            .collect();
        let mut child = git_command(root, &["rev-list", "--count", "--stdin"], &envs)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .ok()?;
        let written = child.stdin.take()?.write_all(asked.as_bytes());
        let out = child.wait_with_output().ok()?;
        written.ok()?;
        out.status.success().then_some(())?;
        String::from_utf8_lossy(&out.stdout).trim().parse().ok()
    }

    /// What `rev-list` reads: all the tips have and nothing kept does. `None` when
    /// every tip is kept.
    fn question(&self) -> Option<String> {
        let gone: Vec<_> = self
            .tips
            .iter()
            .filter(|id| !self.kept.contains(*id))
            .collect();
        if gone.is_empty() {
            return None;
        }
        let gone = gone.into_iter().map(|id| format!("{id}\n"));
        Some(
            gone.chain(self.kept.iter().map(|id| format!("^{id}\n")))
                .collect(),
        )
    }
}

/// Each ref's commit and full name.
fn refs(root: &str, spaces: &[&str]) -> Option<Vec<(String, String)>> {
    let args = [
        &["for-each-ref", "--format=%(objectname) %(refname)"],
        spaces,
    ]
    .concat();
    let listed = git_out(root, &args).ok()?;
    let pair = |line: &str| {
        line.split_once(' ')
            .map(|(id, name)| (id.into(), name.into()))
    };
    Some(listed.lines().filter_map(pair).collect())
}

fn ids(refs: Vec<(String, String)>) -> impl Iterator<Item = String> {
    refs.into_iter().map(|(id, _)| id)
}

/// Where a repository keeps its commits, as Git takes a list of such folders: one
/// with the list's separator in its name goes in quotes.
pub(crate) fn objects_of(root: &str) -> Option<String> {
    let path = git_out(root, &["rev-parse", "--git-path", "objects"]).ok()?;
    let path = Path::new(root).join(path).to_string_lossy().into_owned();
    let separator = if cfg!(windows) { ';' } else { ':' };
    if !path.contains(separator) && !path.starts_with('"') {
        return Some(path);
    }
    Some(format!(
        "\"{}\"",
        path.replace('\\', "\\\\").replace('"', "\\\"")
    ))
}

#[cfg(test)]
#[path = "copy_only_here_tests.rs"]
mod tests;
