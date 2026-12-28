use super::*;

fn kept(head: &str, tips: &[&str], kept: &[&str]) -> Kept {
    Kept {
        head: Some(head.into()),
        tips: tips.iter().map(|id| id.to_string()).collect(),
        kept: kept.iter().map(|id| id.to_string()).collect(),
        branch: None,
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

#[test]
fn a_worktree_says_which_commits_its_branch_would_keep() {
    let dir = tempfile::tempdir().unwrap();
    let at = |name: &str| dir.path().join(name).to_string_lossy().into_owned();
    let (original, copy) = (at("shop"), at("shop-2"));
    let git = |root: &str, args: &[&str]| {
        let who = ["-c", "user.name=t", "-c", "user.email=t@t"];
        git_out(root, &[&who, args].concat()).unwrap()
    };
    let commit = |root: &str| git(root, &["commit", "-qm", "more", "--allow-empty"]);
    let only = |branch: &str| of_worktree(&copy, Some(branch.into())).unwrap();
    std::fs::create_dir(&original).unwrap();
    git(&original, &["init", "-q", "-b", "main"]);
    commit(&original);
    git(
        &original,
        &["worktree", "add", "-q", "-b", "lpm/shop-2", &copy],
    );
    let clean = only("lpm/shop-2");
    assert_eq!(
        (clean.branch.as_deref(), clean.commits),
        (Some("lpm/shop-2"), 0)
    );
    commit(&copy);
    commit(&copy);
    let made = only("lpm/shop-2");
    assert_eq!((made.commits, made.off_branch), (2, 0));
    git(&copy, &["checkout", "-q", "--detach"]);
    commit(&copy);
    let detached = only("lpm/shop-2");
    assert_eq!((detached.commits, detached.off_branch), (3, 1));
    assert_eq!(only("lpm/gone").branch, None);
}

#[test]
fn only_a_worktrees_branch_can_keep_commits() {
    let duplicate = OnlyHere {
        commits: 3,
        off_head: 1,
        ..OnlyHere::default()
    };
    assert_eq!(duplicate.clone().without_branch(), duplicate);
    let worktree = OnlyHere {
        branch: Some("lpm/shop-2".into()),
        off_branch: 2,
        ..duplicate
    };
    let left = worktree.without_branch();
    assert_eq!((left.commits, left.off_head), (2, 0));
}

#[test]
fn ignored_files_that_werent_compared_are_left_out() {
    let said = |ignored: Option<Vec<String>>| {
        let only = OnlyHere {
            ignored,
            ..OnlyHere::default()
        };
        serde_json::to_value(only).unwrap().get("ignored").cloned()
    };
    assert_eq!(said(None), None);
    assert_eq!(said(Some(Vec::new())), Some(serde_json::json!([])));
}
