use super::*;
use crate::git::{git_abort_merge, git_status};
use crate::gitresolve::{git_continue_merge, git_merge_state, git_take_conflict_side};

fn git(root: &str, args: &[&str]) {
    let _ = git_out(root, args);
}

fn commit(root: &str, file: &str, text: &str, message: &str) {
    std::fs::write(Path::new(root).join(file), text).unwrap();
    git(root, &["add", "-A"]);
    git(root, &["commit", "-q", "-m", message]);
}

/// `feat` and `main` each changed a.txt, with `feat` checked out and following
/// `origin/feat`, which stands where `main` does.
fn repo() -> (tempfile::TempDir, String) {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_str().unwrap().to_string();
    git(&root, &["init", "-q", "-b", "main"]);
    git(&root, &["config", "user.email", "lpm@example.com"]);
    git(&root, &["config", "user.name", "lpm"]);
    git(&root, &["config", "commit.gpgsign", "false"]);
    git(&root, &["config", "core.autocrlf", "false"]);
    git(
        &root,
        &["remote", "add", "origin", "https://example.com/web.git"],
    );
    commit(&root, "a.txt", "one\ntwo\n", "Start");
    git(&root, &["checkout", "-q", "-b", "feat"]);
    commit(&root, "a.txt", "one\nours\nmore\n", "On feat");
    git(&root, &["checkout", "-q", "main"]);
    commit(&root, "a.txt", "one\ntheirs\n", "On main");
    git(&root, &["update-ref", "refs/remotes/origin/feat", "main"]);
    git(&root, &["checkout", "-q", "feat"]);
    git(&root, &["branch", "-q", "--set-upstream-to=origin/feat"]);
    (dir, root)
}

fn head(root: &str) -> String {
    git_out(root, &["log", "-1", "--format=%D %s"]).unwrap()
}

#[test]
fn an_open_merge_shows_in_the_status_until_it_is_finished() {
    let (_dir, root) = repo();
    assert_eq!(git_status(root.clone()).halfway, None);

    git(&root, &["merge", "-q", "main"]);
    let status = git_status(root.clone());
    assert_eq!(
        (status.halfway, status.conflicts),
        (Some(Halfway::Merge), 1)
    );

    git_take_conflict_side(root.clone(), "a.txt".into(), "ours".into()).unwrap();
    let status = git_status(root.clone());
    assert_eq!(
        (status.halfway, status.conflicts),
        (Some(Halfway::Merge), 0)
    );

    git_continue_merge(root.clone()).unwrap();
    assert_eq!(git_status(root).halfway, None);
}

#[test]
fn a_conflicted_file_says_what_each_side_has_that_the_other_lacks() {
    let (_dir, root) = repo();
    git(&root, &["merge", "-q", "main"]);
    let state = git_merge_state(root);
    let file = &state.files[0];
    assert_eq!((file.ours_only, file.theirs_only), (Some(2), Some(1)));
}

#[test]
fn undoing_a_pull_puts_the_branch_back_whichever_way_it_pulls() {
    let (_dir, root) = repo();
    let before = head(&root);
    for (verb, open) in [("merge", Halfway::Merge), ("rebase", Halfway::Rebase)] {
        git(&root, &[verb, "origin/feat"]);
        assert_eq!(git_status(root.clone()).halfway, Some(open));
        git_abort_merge(root.clone()).unwrap();
        assert_eq!(git_status(root.clone()).halfway, None);
        assert_eq!(head(&root), before);
    }
}

#[test]
fn a_stopped_rebase_names_its_branches_and_can_be_continued() {
    let (_dir, root) = repo();
    commit(&root, "b.txt", "b\n", "More on feat");
    git(&root, &["rebase", "origin/feat"]);

    let state = git_merge_state(root.clone());
    assert!(state.rebasing && !state.merging);
    assert_eq!(
        (state.branch.as_str(), state.source.as_str()),
        ("feat", "origin/feat")
    );

    // A rebase's own commits are "theirs".
    git_take_conflict_side(root.clone(), "a.txt".into(), "theirs".into()).unwrap();
    assert!(git_merge_state(root.clone()).rebasing);
    git_continue_merge(root.clone()).unwrap();
    assert_eq!(git_status(root.clone()).halfway, None);
    assert_eq!(head(&root), "HEAD -> feat More on feat");
    let text = std::fs::read_to_string(Path::new(&root).join("a.txt")).unwrap();
    assert_eq!(text, "one\nours\nmore\n");
}
