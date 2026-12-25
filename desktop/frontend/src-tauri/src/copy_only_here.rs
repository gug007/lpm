//! The commits that go with a copy's folder: they're on no remote, and the project
//! it was made from doesn't have them. A copy has a repository of its own, so what
//! is on its other branches goes as well. A worktree shares its repository and only
//! takes the branch lpm made for it along.
use crate::config;
use crate::git::{git_command, git_out};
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
}

/// `None` when the folder is no copy's, or when Git can't tell.
#[tauri::command(async)]
pub fn copy_only_here(cwd: String) -> Option<OnlyHere> {
    let is_here = |name: &String| {
        config::project_root(name).is_ok_and(|(root, is_remote)| !is_remote && root == cwd)
    };
    of_project(&config::project_names().into_iter().find(is_here)?)
}

pub(crate) fn of_project(name: &str) -> Option<OnlyHere> {
    let original = config::peek_parent(name)?;
    let (root, is_remote) = config::project_root(name).ok()?;
    if is_remote || root.trim().is_empty() {
        return None;
    }
    if config::peek_worktree(name) {
        let dropped = crate::projects_crud::branch_dropped_with(name, &root);
        return Kept::of_worktree(&root, dropped.as_deref())?.answer(&root, None);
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
        Some(Self::new(root, ids(gone).collect(), ids(stays).collect()))
    }

    fn new(root: &str, mut tips: Vec<String>, kept: HashSet<String>) -> Self {
        let head = crate::gitdiscards::head(root);
        tips.extend(head.clone());
        Self { head, tips, kept }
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
            stashes: 0,
            head: head.unwrap_or_default(),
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
fn objects_of(root: &str) -> Option<String> {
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
mod tests {
    use super::*;

    fn kept(head: &str, tips: &[&str], kept: &[&str]) -> Kept {
        Kept {
            head: Some(head.into()),
            tips: tips.iter().map(|id| id.to_string()).collect(),
            kept: kept.iter().map(|id| id.to_string()).collect(),
        }
    }

    #[test]
    fn nothing_is_asked_when_every_tip_is_kept() {
        assert_eq!(kept("a", &["a", "b"], &["a", "b", "c"]).question(), None);
        assert_eq!(kept("a", &[], &["a"]).question(), None);
    }

    #[test]
    fn a_tip_nothing_else_has_is_counted_without_what_is_kept() {
        let asked = kept("a", &["a", "b"], &["b"]).question();
        assert_eq!(asked.as_deref(), Some("a\n^b\n"));
    }

    #[test]
    fn a_folder_that_is_no_repository_has_no_answer() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_string_lossy();
        assert!(Kept::of_copy(&root, None).is_none());
        assert!(Kept::of_worktree(&root, Some("lpm/x")).is_none());
    }

    #[test]
    fn a_new_repository_has_nothing_to_lose() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_string_lossy();
        git_out(&root, &["init"]).unwrap();
        let answer = Kept::of_copy(&root, None).unwrap().answer(&root, None);
        assert_eq!(answer, Some(OnlyHere::default()));
    }

    #[test]
    fn a_stash_the_original_has_too_is_not_lost() {
        let dir = tempfile::tempdir().unwrap();
        let folder = |name: &str| {
            let path = dir.path().join(name);
            std::fs::create_dir_all(&path).unwrap();
            path.to_string_lossy().into_owned()
        };
        let (original, copy) = (folder("shop"), folder("shop-2"));
        let git = |root: &str, args: &[&str]| {
            let who = ["-c", "user.name=t", "-c", "user.email=t@t"];
            git_out(root, &[&who, args].concat()).unwrap()
        };
        let stash = |root: &str, text: &str| {
            std::fs::write(Path::new(root).join("a.txt"), text).unwrap();
            git(root, &["stash"]);
        };
        git(&original, &["init", "-q"]);
        std::fs::write(Path::new(&original).join("a.txt"), "one").unwrap();
        git(&original, &["add", "a.txt"]);
        git(&original, &["commit", "-qm", "one"]);
        assert_eq!(stashes_only_in(&original, None), Some(0));
        stash(&original, "two");
        git(&copy, &["init", "-q"]);
        git(&copy, &["fetch", "-q", &original, "HEAD"]);
        git(&copy, &["reset", "-q", "--hard", "FETCH_HEAD"]);
        git(&copy, &["fetch", "-q", &original, "refs/stash:refs/shared"]);
        git(&copy, &["stash", "store", "refs/shared"]);
        assert_eq!(stashes_only_in(&copy, Some(&original)), Some(0));
        stash(&copy, "three");
        assert_eq!(stashes_only_in(&copy, Some(&original)), Some(1));
        assert_eq!(stashes_only_in(&copy, None), Some(2));
    }
}
