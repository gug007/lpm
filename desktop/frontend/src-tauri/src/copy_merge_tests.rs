use super::*;
use std::path::Path;

fn git(root: &str, args: &[&str]) -> String {
    git_out(root, args).unwrap()
}

fn commit(root: &str, file: &str, text: &str) {
    std::fs::write(Path::new(root).join(file), text).unwrap();
    git(root, &["add", "-A"]);
    git(root, &["commit", "-q", "-m", &format!("{file}: {text}")]);
}

fn read(root: &str, file: &str) -> String {
    std::fs::read_to_string(Path::new(root).join(file)).unwrap_or_default()
}

/// An original on `feat/billing`, and a copy made from it as `copy` says.
fn made(copy: impl Fn(&str, &str)) -> (tempfile::TempDir, Pair) {
    let dir = tempfile::tempdir().unwrap();
    let at = |name: &str| dir.path().join(name).to_string_lossy().into_owned();
    let (original, folder) = (at("shop"), at("shop-a1"));
    std::fs::create_dir_all(&original).unwrap();
    git(&original, &["init", "-q", "-b", "feat/billing"]);
    for (key, value) in [("user.name", "t"), ("user.email", "t@t")] {
        git(&original, &["config", key, value]);
    }
    commit(&original, "a.txt", "one\n");
    copy(&original, &folder);
    let pair = Pair {
        copy: folder,
        copy_name: "Invoices".into(),
        original,
        original_name: "shop".into(),
    };
    (dir, pair)
}

fn duplicate(original: &str, copy: &str) {
    git(original, &["clone", "-q", original, copy]);
    for (key, value) in [("user.name", "t"), ("user.email", "t@t")] {
        git(copy, &["config", key, value]);
    }
}

fn worktree(original: &str, copy: &str) {
    git(original, &["worktree", "add", "-q", "-b", "lpm/a1", copy]);
}

#[test]
fn a_duplicates_commits_come_over_without_a_push() {
    let (_dir, pair) = made(duplicate);
    commit(&pair.copy, "b.txt", "new\n");
    commit(&pair.copy, "b.txt", "newer\n");
    commit(&pair.original, "c.txt", "meanwhile\n");
    std::fs::write(Path::new(&pair.copy).join("draft.txt"), "wip").unwrap();
    std::fs::write(Path::new(&pair.copy).join("a.txt"), "edited").unwrap();

    let look = pair.look().unwrap();
    assert_eq!((look.commits, look.uncommitted, look.open), (2, 2, false));
    assert_eq!(look.into, "feat/billing");

    pair.merge().unwrap();
    assert_eq!(read(&pair.original, "b.txt"), "newer\n");
    assert_eq!(
        read(&pair.original, "a.txt"),
        "one\n",
        "what isn't committed stays"
    );
    assert!(!Path::new(&pair.original).join("draft.txt").exists());
    assert_eq!(read(&pair.copy, "draft.txt"), "wip");
    let said = git(&pair.original, &["log", "-1", "--format=%s"]);
    assert_eq!(
        said,
        "Merge branch 'feat/billing' of Invoices into feat/billing"
    );
    assert_eq!(pair.look().unwrap().commits, 0);
}

#[test]
fn a_worktrees_branch_is_merged_where_it_already_is() {
    let (_dir, pair) = made(worktree);
    assert_eq!(pair.look().unwrap().commits, 0);
    commit(&pair.copy, "b.txt", "new\n");
    commit(&pair.original, "c.txt", "meanwhile\n");
    pair.merge().unwrap();
    assert_eq!(read(&pair.original, "b.txt"), "new\n");
    let said = git(&pair.original, &["log", "-1", "--format=%s"]);
    assert_eq!(said, "Merge branch 'lpm/a1' into feat/billing");
}

#[test]
fn a_conflict_waits_in_the_original_and_keeps_a_second_merge_out() {
    let (_dir, pair) = made(duplicate);
    commit(&pair.copy, "a.txt", "theirs\n");
    commit(&pair.original, "a.txt", "ours\n");
    assert_eq!(pair.merge().unwrap(), Merged::Conflicts);
    let state = crate::gitresolve::git_merge_state(pair.original.clone());
    assert!(state.merging);
    assert_eq!(state.source, "feat/billing");
    assert!(pair.look().unwrap().open);
    assert!(pair
        .merge()
        .unwrap_err()
        .starts_with("shop is in the middle of another merge."));
    assert_eq!(
        git(&pair.copy, &["status", "--porcelain"]),
        "",
        "the copy is left alone"
    );
}

#[test]
fn a_copy_on_no_branch_is_merged_by_its_commit() {
    let (_dir, pair) = made(duplicate);
    git(&pair.copy, &["checkout", "-q", "--detach"]);
    commit(&pair.copy, "b.txt", "new\n");
    commit(&pair.original, "c.txt", "meanwhile\n");
    let head = git(&pair.copy, &["rev-parse", "HEAD"]);
    pair.merge().unwrap();
    let said = git(&pair.original, &["log", "-1", "--format=%s"]);
    assert_eq!(
        said,
        format!(
            "Merge commit '{}' of Invoices into feat/billing",
            &head[..7]
        )
    );
}
