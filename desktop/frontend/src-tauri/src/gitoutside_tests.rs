use super::*;

fn folder(path: &Path) -> String {
    std::fs::create_dir_all(path).unwrap();
    canonical(path.to_path_buf())
}

#[test]
fn a_project_with_its_own_git_folder_has_nothing_outside() {
    let dir = tempfile::tempdir().unwrap();
    folder(&dir.path().join(".git"));
    assert!(OutsideGit::of(&folder(dir.path())).is_none());
    let loose = tempfile::tempdir().unwrap();
    assert!(OutsideGit::of(&folder(loose.path())).is_none());
}

#[test]
fn a_project_in_a_subfolder_follows_its_repository() {
    let dir = tempfile::tempdir().unwrap();
    let git = folder(&dir.path().join(".git"));
    let outside = OutsideGit::of(&folder(&dir.path().join("docs"))).unwrap();
    for moved in ["HEAD", "index", "packed-refs", "refs/heads/main"] {
        assert!(outside.moved(&format!("{git}/{moved}")), "{moved}");
    }
    for noise in ["objects/ab/cd", "index.lock", "logs/HEAD", "refs/tags/v1"] {
        assert!(!outside.moved(&format!("{git}/{noise}")), "{noise}");
    }
}

#[test]
fn a_worktree_follows_its_own_head_and_the_shared_branches() {
    let dir = tempfile::tempdir().unwrap();
    let shared = folder(&dir.path().join("main/.git"));
    let own = folder(&dir.path().join("main/.git/worktrees/copy"));
    std::fs::write(format!("{own}/commondir"), "../..\n").unwrap();
    let copy = folder(&dir.path().join("copy"));
    std::fs::write(format!("{copy}/.git"), format!("gitdir: {own}\n")).unwrap();

    let outside = OutsideGit::of(&copy).unwrap();
    assert!(outside.moved(&format!("{own}/HEAD")));
    assert!(outside.moved(&format!("{own}/index")));
    assert!(outside.moved(&format!("{shared}/refs/heads/main")));
    assert!(outside.moved(&format!("{shared}/packed-refs")));
    // The main checkout switching branches says nothing about this one.
    assert!(!outside.moved(&format!("{shared}/HEAD")));
    assert!(!outside.moved(&format!("{shared}/worktrees/other/HEAD")));
}
