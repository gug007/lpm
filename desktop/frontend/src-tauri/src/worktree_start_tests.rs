use super::*;
use std::process::Command;

fn git(dir: &Path, args: &[&str]) -> String {
    let who = ["-c", "user.name=t", "-c", "user.email=t@t"];
    let out = Command::new("git")
        .args(who)
        .args(["-c", "commit.gpgsign=false"])
        .args(args)
        .current_dir(dir)
        .output()
        .unwrap();
    assert!(out.status.success(), "git {args:?}");
    String::from_utf8_lossy(&out.stdout).trim().to_string()
}

fn commit_file(dir: &Path, name: &str) -> String {
    std::fs::write(dir.join(name), "x\n").unwrap();
    git(dir, &["add", "."]);
    git(dir, &["commit", "-q", "-m", name]);
    git(dir, &["rev-parse", "HEAD"])
}

fn repo() -> (tempfile::TempDir, String) {
    let dir = tempfile::tempdir().unwrap();
    git(dir.path(), &["init", "-q", "-b", "main"]);
    let first = commit_file(dir.path(), "a.txt");
    (dir, first)
}

#[test]
fn a_branch_here_or_on_a_remote_is_its_commit() {
    let (dir, first) = repo();
    let at = dir.path();
    git(at, &["checkout", "-q", "-b", "feat/billing"]);
    let billing = commit_file(at, "b.txt");
    git(at, &["update-ref", "refs/remotes/origin/main", &billing]);
    git(at, &["update-ref", "refs/remotes/origin/theirs", &billing]);
    git(at, &["tag", "main", &billing]);

    assert_eq!(commit(at, None).unwrap(), "HEAD");
    assert_eq!(commit(at, Some("  ")).unwrap(), "HEAD");
    assert_eq!(commit(at, Some("main")).unwrap(), first);
    assert_eq!(commit(at, Some("origin/main")).unwrap(), billing);
    assert_eq!(commit(at, Some("theirs")).unwrap(), billing);

    git(at, &["checkout", "-q", "--detach", "main~0"]);
    assert_eq!(commit(at, Some("feat/billing")).unwrap(), billing);
}

#[test]
fn only_a_branch_is_a_start() {
    let (dir, first) = repo();
    for name in [
        "-f",
        "--detach",
        "main~0",
        "main^{commit}",
        "HEAD",
        "../heads/main",
        &first,
    ] {
        let refused = commit(dir.path(), Some(name)).unwrap_err();
        assert!(
            refused.contains("has no branch called"),
            "{name}: {refused}"
        );
    }
}

#[test]
fn the_phones_list_says_how_far_a_branch_is_behind_origins() {
    let (dir, _) = repo();
    let at = dir.path();
    let cwd = at.to_string_lossy();
    let list = || listed(&cwd, &crate::git::list_branches(cwd.to_string()).unwrap());
    git(at, &["checkout", "-q", "-b", "feat/billing"]);
    assert!(list()
        .as_array()
        .unwrap()
        .iter()
        .all(|b| b["behind"].is_null()));

    let newer = commit_file(at, "b.txt");
    git(at, &["update-ref", "refs/remotes/origin/main", &newer]);
    let behind = |name: &str| {
        let list = list();
        let branch = list.as_array().unwrap().iter().find(|b| b["name"] == name);
        branch.unwrap()["behind"].clone()
    };
    assert_eq!(behind("main"), 1);
    assert!(behind("feat/billing").is_null());

    let ahead = git(at, &["rev-parse", "HEAD"]).trim().to_string();
    git(at, &["update-ref", "refs/remotes/origin/fix", &ahead]);
    git(at, &["branch", "fix", "HEAD~1"]);
    git(
        at,
        &["config", "remote.origin.url", "https://example.com/a.git"],
    );
    git(
        at,
        &[
            "config",
            "remote.origin.fetch",
            "+refs/heads/*:refs/remotes/origin/*",
        ],
    );
    git(at, &["branch", "-q", "--set-upstream-to=origin/fix", "fix"]);
    assert_eq!(behind("fix"), 1, "one that tracks origin's of its name");
    git(
        at,
        &[
            "branch",
            "-q",
            "--set-upstream-to=origin/main",
            "feat/billing",
        ],
    );
    assert!(
        behind("feat/billing").is_null(),
        "tracking another branch says nothing of origin's"
    );
}
