use super::*;
use std::fs;

/// `web-copy` and a worktree made from it, laid out the way Git does it.
fn copy_and_worktree(dir: &Path, link: &str) -> (PathBuf, PathBuf) {
    let (copy, worktree) = (dir.join("web-copy"), dir.join("web-tree"));
    let data = copy.join(".git/worktrees/web-tree");
    fs::create_dir_all(&data).unwrap();
    fs::create_dir_all(&worktree).unwrap();
    fs::write(data.join("commondir"), "../..\n").unwrap();
    let link = match link {
        "relative" => "../web-copy/.git/worktrees/web-tree".to_string(),
        _ => data.to_string_lossy().into_owned(),
    };
    fs::write(worktree.join(".git"), format!("gitdir: {link}\n")).unwrap();
    (copy, worktree)
}

#[test]
fn a_worktree_leads_to_the_copy_it_was_made_from() {
    for link in ["absolute", "relative"] {
        let dir = tempfile::tempdir().unwrap();
        let (copy, worktree) = copy_and_worktree(dir.path(), link);
        let original = dir.path().join("web");
        fs::create_dir_all(original.join(".git")).unwrap();

        assert_eq!(
            repository(&worktree),
            dunce::canonicalize(copy.join(".git")).ok()
        );
        assert!(keeps_git_in(&copy, &worktree), "{link}");
        assert!(!keeps_git_in(&original, &worktree), "{link}");
        assert!(!is_orphan(&worktree), "{link}");
    }
}

#[test]
fn a_worktree_is_an_orphan_once_its_repository_is_gone() {
    let dir = tempfile::tempdir().unwrap();
    let (copy, worktree) = copy_and_worktree(dir.path(), "absolute");
    fs::remove_dir_all(&copy).unwrap();

    assert!(is_orphan(&worktree));
    assert_eq!(repository(&worktree), None);
}

#[test]
fn a_plain_project_is_neither_a_worktree_nor_an_orphan() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir_all(dir.path().join("web/.git")).unwrap();
    for root in [dir.path().join("web"), dir.path().join("missing")] {
        assert!(!is_orphan(&root));
        assert_eq!(repository(&root), None);
    }
}

#[test]
fn the_refusal_names_the_worktrees() {
    assert_eq!(refusal(&[]), None);
    let one = refusal(&["Checkout idea".into()]).unwrap();
    assert!(one.starts_with("Checkout idea is a worktree"), "{one}");
    let two = refusal(&["Checkout idea".into(), "web-b2".into()]).unwrap();
    assert!(
        two.starts_with("Checkout idea, web-b2 are worktrees"),
        "{two}"
    );
}
