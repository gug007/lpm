use super::*;
use std::path::PathBuf;

struct Repo {
    _dir: tempfile::TempDir,
    root: PathBuf,
}

impl Repo {
    /// A clone of a repository whose only commit is on `main`.
    fn cloned() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let origin = dir.path().join("origin");
        let root = dir.path().join("app");
        std::fs::create_dir(&origin).unwrap();
        let here = dir.path().to_string_lossy().to_string();
        let at = origin.to_string_lossy().to_string();
        git_out(&at, &["init", "-q", "-b", "main"]).unwrap();
        identify(&at);
        git_out(&at, &["commit", "-q", "--allow-empty", "-m", "first"]).unwrap();
        git_out(&here, &["clone", "-q", "origin", "app"]).unwrap();
        identify(&root.to_string_lossy());
        Self { _dir: dir, root }
    }

    fn git(&self, args: &[&str]) -> String {
        git_out(&self.path(), args).unwrap()
    }

    fn path(&self) -> String {
        self.root.to_string_lossy().to_string()
    }
}

fn identify(root: &str) {
    git_out(root, &["config", "user.name", "Test"]).unwrap();
    git_out(root, &["config", "user.email", "test@example.com"]).unwrap();
}

#[test]
fn a_branch_lpm_made_goes_until_it_has_work_of_its_own() {
    let repo = Repo::cloned();
    repo.git(&["checkout", "-q", "-b", "perf/search"]);
    assert!(!can_drop_branch(&repo.path(), "perf/search"));

    remember(&repo.path(), "perf/search", 57, false, true).unwrap();
    assert!(can_drop_branch(&repo.path(), "perf/search"));

    repo.git(&["commit", "-q", "--allow-empty", "-m", "my fix"]);
    assert!(!can_drop_branch(&repo.path(), "perf/search"));

    repo.git(&["push", "-q", "origin", "perf/search"]);
    assert!(can_drop_branch(&repo.path(), "perf/search"));
}

#[test]
fn a_branch_the_user_already_had_stays() {
    let repo = Repo::cloned();
    repo.git(&["checkout", "-q", "-b", "perf/search"]);
    remember(&repo.path(), "perf/search", 57, false, false).unwrap();
    assert!(!can_drop_branch(&repo.path(), "perf/search"));
}

#[test]
fn finds_a_pull_request_by_its_branch_and_a_forks_only_by_its_link() {
    let repo = Repo::cloned();
    let on = |branch: &str| Checkouts {
        local: true,
        on: vec![("app".into(), repo.path(), branch.into())],
    };
    repo.git(&["checkout", "-q", "-b", "perf/search"]);
    assert_eq!(
        on("perf/search").holding(57, "perf/search", false),
        Some("app".into())
    );
    assert_eq!(on("main").holding(57, "perf/search", false), None);

    assert_eq!(on("main").holding(64, "main", true), None);
    repo.git(&["checkout", "-q", "-b", "alex/main"]);
    remember(&repo.path(), "alex/main", 64, true, true).unwrap();
    assert_eq!(
        on("alex/main").holding(64, "main", true),
        Some("app".into())
    );
    assert_eq!(on("alex/main").holding(65, "main", true), None);
}

#[test]
fn a_detached_worktree_takes_a_branch_and_goes_with_it() {
    let repo = Repo::cloned();
    let tree = repo.root.with_file_name("app-pr57");
    projects_crud::add_detached_worktree(&repo.root, &tree).unwrap();
    let at = tree.to_string_lossy().to_string();
    assert_eq!(crate::gitbringhost::branch_of(&at), None);

    git_out(&at, &["checkout", "-q", "-b", "perf/search"]).unwrap();
    assert_eq!(local_branches(&repo.path()), ["main", "perf/search"]);
    projects_crud::remove_linked_worktree(&repo.root, &tree, Some("perf/search")).unwrap();
    assert_eq!(local_branches(&repo.path()), ["main"]);
    assert!(!tree.exists());
}

#[test]
fn says_in_plain_words_why_a_branch_cant_be_checked_out() {
    assert_eq!(
        in_plain_words("fatal: 'perf/search' is already used by worktree at '/work/app'"),
        "perf/search is already checked out in /work/app"
    );
    assert!(
        in_plain_words("fatal: Not possible to fast-forward, aborting.")
            .starts_with("You already have this branch")
    );
    assert_eq!(in_plain_words("no such host"), "no such host");
}

#[test]
fn a_forks_branch_is_told_from_one_of_ours() {
    let repo = Repo::cloned();
    let at = repo.path();
    let follows = |branch: &str, remote: &str, merge: &str| {
        repo.git(&["branch", branch]);
        repo.git(&["config", &key_of(branch, "remote"), remote]);
        repo.git(&["config", &key_of(branch, "merge"), merge]);
    };
    follows("ours", "origin", "refs/heads/ours");
    assert!(!is_forks(&at, "ours"));

    remember(&at, "ours", 57, false, true).unwrap();
    assert!(!is_forks(&at, "ours"));
    remember(&at, "ours", 64, true, true).unwrap();
    assert!(is_forks(&at, "ours"));
}

#[test]
fn a_fork_checked_out_before_that_was_noted_is_still_one() {
    let repo = Repo::cloned();
    let at = repo.path();
    let checked_out = |branch: &str, remote: &str, merge: &str| {
        repo.git(&["branch", branch]);
        repo.git(&["config", &key_of(branch, "remote"), remote]);
        repo.git(&["config", &key_of(branch, "merge"), merge]);
        link(&at, branch, PULL_KEY, "64").unwrap();
        is_forks(&at, branch)
    };
    let fork = "https://github.com/alex/app.git";
    assert!(checked_out("patch-1", fork, "refs/heads/patch-1"));
    assert!(checked_out("patch-2", "origin", "refs/pull/64/head"));
    assert!(checked_out("patch-3", "alex", "refs/heads/patch-3"));
    assert!(!checked_out("ours", "origin", "refs/heads/ours"));
}
