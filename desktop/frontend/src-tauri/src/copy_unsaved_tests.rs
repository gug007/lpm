use super::*;
use crate::git::git_out;
use std::path::Path;

fn git(root: &Path, args: &[&str]) {
    let set = "-c user.name=t -c user.email=t@t -c commit.gpgsign=false";
    let set: Vec<&str> = set.split(' ').collect();
    git_out(&root.to_string_lossy(), &[&set[..], args].concat()).unwrap();
}

fn repository() -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    git(dir.path(), &["init", "-q", "-b", "main"]);
    std::fs::write(dir.path().join("a.txt"), "one").unwrap();
    git(dir.path(), &["add", "."]);
    git(dir.path(), &["commit", "-qm", "one"]);
    dir
}

fn only(commits: u64, off_head: u64, stashes: u64) -> Option<OnlyHere> {
    Some(OnlyHere {
        commits,
        off_head,
        stashes,
        head: "a".into(),
        ..OnlyHere::default()
    })
}

fn lost(dir: &Path, only: Option<OnlyHere>, merged: bool) -> Option<Vec<String>> {
    lost_with(&dir.to_string_lossy(), || only, || merged)
}

#[test]
fn a_copy_with_everything_elsewhere_loses_nothing() {
    let dir = repository();
    let asked = lost_with(
        &dir.path().to_string_lossy(),
        || only(0, 0, 0),
        || unreachable!("no commit to look a pull request up for"),
    );
    assert_eq!(asked, Some(vec![]));
}

#[test]
fn files_commits_and_stashes_are_counted() {
    let dir = repository();
    std::fs::write(dir.path().join("a.txt"), "two").unwrap();
    std::fs::create_dir(dir.path().join("new")).unwrap();
    std::fs::write(dir.path().join("new/b.txt"), "b").unwrap();
    std::fs::write(dir.path().join("new/c.txt"), "c").unwrap();
    assert_eq!(
        lost(dir.path(), only(3, 0, 1), false).unwrap(),
        [
            "1 uncommitted file",
            "2 untracked files",
            "1 stash",
            "3 commits found nowhere else"
        ]
    );
}

#[test]
fn an_ignored_file_of_its_own_is_work_too() {
    let dir = repository();
    let only = OnlyHere {
        ignored: Some(vec![".env.local".into()]),
        ..OnlyHere::default()
    };
    assert_eq!(
        lost(dir.path(), Some(only), true).unwrap(),
        ["1 ignored file that differs from the original's"]
    );
}

#[test]
fn a_merged_pull_request_has_the_commits_checked_out() {
    let dir = repository();
    assert_eq!(lost(dir.path(), only(2, 0, 0), true), Some(vec![]));
    assert_eq!(
        lost(dir.path(), only(3, 1, 0), true).unwrap(),
        ["1 commit found nowhere else"],
        "one on another branch is in no pull request"
    );
}

#[test]
fn a_folder_without_a_repository_goes_and_an_unreadable_one_stays() {
    let dir = tempfile::tempdir().unwrap();
    assert_eq!(lost(dir.path(), None, false), Some(vec![]));
    assert_eq!(lost(&dir.path().join("gone"), None, false), Some(vec![]));

    std::fs::write(dir.path().join(".git"), "gitdir: /nowhere/.git/worktrees/a").unwrap();
    assert_eq!(lost(dir.path(), only(0, 0, 0), false), None);
    assert_eq!(lost(repository().path(), None, false), None);
}

#[test]
fn the_reply_says_what_and_how_on_one_line() {
    let lost = |list: &[&str]| Some(list.iter().map(|s| s.to_string()).collect());
    assert_eq!(said("shop-2", "/shop-2", lost(&[])), None);
    assert_eq!(
        said("shop-2", "/shop-2", lost(&["1 stash"])).unwrap(),
        "shop-2 wasn't removed: it has 1 stash. Save that work first, or use --force to delete it for good."
    );
    let several = said("shop-2", "/shop-2", lost(&["1 a", "2 b", "3 c"])).unwrap();
    assert!(several.contains("it has 1 a, 2 b and 3 c."), "{several}");
    let unknown = said("shop-2", "/shop-2", None).unwrap();
    assert!(unknown.contains("couldn't read /shop-2") && unknown.contains("--force"));
    assert!(!several.contains('\n') && !unknown.contains('\n'));
}

#[test]
fn among_several_copies_each_says_what_it_has() {
    let lost = vec!["1 uncommitted file".to_string(), "2 stashes".to_string()];
    assert_eq!(
        held("web-a1", "/w", Some(lost)).unwrap(),
        "web-a1 has 1 uncommitted file and 2 stashes"
    );
    assert_eq!(held("web-a1", "/w", Some(vec![])), None);
    assert!(held("web-a1", "/w", None).unwrap().contains("couldn't read /w"));
}
