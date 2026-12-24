//! Where a branch's own work starts, for reviewing all of it: the commit it
//! left the default branch at, or on the default branch itself, the upstream it
//! hasn't pushed to yet. The same rule the phone's branch review follows.
use serde::Serialize;

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BranchBase {
    /// The commit the branch's own work comes after.
    pub rev: String,
    /// What it is called: the default branch, or the upstream.
    pub name: String,
    /// "since" when the branch left `name`; "unpushed" for commits `name` lacks.
    pub range: String,
    pub commits: i64,
}

#[tauri::command(async)]
pub fn git_branch_base(cwd: String) -> Option<BranchBase> {
    let git = |args: &[&str]| {
        crate::git::git_out(&cwd, args)
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
    };
    let branch = git(&["rev-parse", "--abbrev-ref", "HEAD"]).unwrap_or_default();
    let default = crate::git::git_default_branch(cwd.clone());
    let (target, name, range) = if !default.is_empty() && branch != default && branch != "HEAD" {
        let remote = format!("origin/{default}");
        let tracked = git(&[
            "rev-parse",
            "--verify",
            "--quiet",
            &format!("refs/remotes/{remote}"),
        ])
        .is_some();
        (
            if tracked { remote } else { default.clone() },
            default,
            "since",
        )
    } else {
        let upstream = git(&[
            "rev-parse",
            "--abbrev-ref",
            "--symbolic-full-name",
            "@{upstream}",
        ])?;
        (upstream.clone(), upstream, "unpushed")
    };
    let rev = git(&["merge-base", "HEAD", &target])?;
    let commits = crate::git::git_commit_count(cwd.clone(), rev.clone(), "HEAD".into());
    Some(BranchBase {
        rev,
        name,
        range: range.into(),
        commits,
    })
}

/// What a pull request into `base` is compared with: the remote's copy of it,
/// as the local one may be behind and would count others' merged work in. Of
/// several remotes (a fork and where it came from), the closest to HEAD.
pub(crate) fn pull_base(cwd: &str, base: &str) -> Result<String, String> {
    if base.is_empty() {
        return Err("base branch required".into());
    }
    let copies = format!("refs/remotes/*/{base}");
    let copies = crate::git::git_out(cwd, &["for-each-ref", "--format=%(refname)", &copies])
        .unwrap_or_default();
    let ahead = |rev: &str| crate::git::git_commit_count(cwd.into(), rev.into(), "HEAD".into());
    match copies.lines().min_by_key(|copy| ahead(copy)) {
        Some(copy) => Ok(copy.to_string()),
        None => crate::git::resolve_base(cwd, base),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;
    use std::process::Command;

    fn git(dir: &Path, args: &[&str]) {
        let ok = Command::new("git")
            .args([
                "-c",
                "user.name=t",
                "-c",
                "user.email=t@t",
                "-c",
                "commit.gpgsign=false",
            ])
            .args(args)
            .current_dir(dir)
            .output()
            .unwrap()
            .status
            .success();
        assert!(ok, "git {args:?}");
    }

    fn repo() -> tempfile::TempDir {
        let dir = tempfile::tempdir().unwrap();
        git(dir.path(), &["init", "-q", "-b", "main"]);
        std::fs::write(dir.path().join("a.txt"), "a\n").unwrap();
        git(dir.path(), &["add", "."]);
        git(dir.path(), &["commit", "-q", "-m", "one"]);
        dir
    }

    #[test]
    fn a_branch_starts_where_it_left_the_default_branch() {
        let dir = repo();
        let cwd = dir.path().to_string_lossy().into_owned();
        let left_at = crate::git::git_out(&cwd, &["rev-parse", "HEAD"]).unwrap();
        git(dir.path(), &["checkout", "-q", "-b", "feat"]);
        for n in ["b", "c"] {
            std::fs::write(dir.path().join(format!("{n}.txt")), "x\n").unwrap();
            git(dir.path(), &["add", "."]);
            git(dir.path(), &["commit", "-q", "-m", n]);
        }
        git(dir.path(), &["checkout", "-q", "main"]);
        std::fs::write(dir.path().join("later.txt"), "x\n").unwrap();
        git(dir.path(), &["add", "."]);
        git(dir.path(), &["commit", "-q", "-m", "main moved on"]);
        git(dir.path(), &["checkout", "-q", "feat"]);

        let base = git_branch_base(cwd).unwrap();
        assert_eq!(base.rev, left_at.trim());
        assert_eq!(base.name, "main");
        assert_eq!(base.range, "since");
        assert_eq!(base.commits, 2);
    }

    #[test]
    fn a_pull_request_leaves_out_what_the_remote_already_has() {
        let dir = repo();
        let cwd = dir.path().to_string_lossy().into_owned();
        let subjects = || -> Vec<String> {
            let commits = crate::git::git_log_branch(cwd.clone(), "main".into()).unwrap();
            commits.into_iter().map(|c| c.subject).collect()
        };
        git(dir.path(), &["checkout", "-q", "-b", "feat"]);
        for (n, theirs) in [("merged by someone else", true), ("mine", false)] {
            std::fs::write(dir.path().join(format!("{n}.txt")), "x\n").unwrap();
            git(dir.path(), &["add", "."]);
            git(dir.path(), &["commit", "-q", "-m", n]);
            if theirs {
                assert_eq!(subjects(), [n]);
                for (remote, at) in [("fork", "main"), ("origin", "HEAD")] {
                    let copy = format!("refs/remotes/{remote}/main");
                    git(dir.path(), &["update-ref", &copy, at]);
                }
            }
        }
        assert_eq!(subjects(), ["mine"]);
        let diff = crate::git::git_diff_branch(cwd.clone(), "main".into()).unwrap();
        assert!(diff.contains("mine.txt") && !diff.contains("someone else"));
    }

    #[test]
    fn the_default_branch_without_an_upstream_has_nothing_to_compare() {
        let dir = repo();
        assert_eq!(
            git_branch_base(dir.path().to_string_lossy().into_owned()),
            None
        );
    }
}
