use super::*;

fn dir_size(root: &Path) -> u64 {
    sum(root, file_len)
}

fn write(root: &Path, rel: &str, bytes: usize) {
    let path = root.join(rel);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, vec![b'x'; bytes]).unwrap();
}

#[test]
fn adds_up_nested_files() {
    let dir = tempfile::tempdir().unwrap();
    write(dir.path(), "a.txt", 5);
    write(dir.path(), "src/deep/b.txt", 3);
    assert_eq!(dir_size(dir.path()), 8);
}

#[cfg(unix)]
#[test]
fn never_follows_a_symlink() {
    let outside = tempfile::tempdir().unwrap();
    write(outside.path(), "big.bin", 4096);
    let dir = tempfile::tempdir().unwrap();
    write(dir.path(), "a.txt", 2);
    std::os::unix::fs::symlink(outside.path(), dir.path().join("link")).unwrap();
    std::os::unix::fs::symlink(dir.path(), dir.path().join("loop")).unwrap();
    assert_eq!(dir_size(dir.path()), 2);
}

#[test]
fn a_missing_folder_is_empty() {
    assert_eq!(dir_size(Path::new("/definitely/not/here")), 0);
}

#[test]
fn finds_install_folders_at_any_depth_and_counts_them_in_the_total() {
    let dir = tempfile::tempdir().unwrap();
    write(dir.path(), "src/main.ts", 10);
    write(dir.path(), "node_modules/a/index.js", 100);
    write(dir.path(), "node_modules/a/node_modules/b/x.js", 50);
    write(dir.path(), "packages/web/node_modules/c.js", 30);
    let sized = measure(dir.path());
    assert_eq!(sized.bytes, 190);
    assert_eq!(
        sized.rebuildable,
        vec![
            (PathBuf::from("node_modules"), 150),
            (PathBuf::from("packages/web/node_modules"), 30),
        ]
    );
}

#[test]
fn build_output_outside_git_is_left_alone() {
    let dir = tempfile::tempdir().unwrap();
    write(dir.path(), "dist/app.js", 40);
    write(dir.path(), "target/debug/bin", 60);
    let sized = measure(dir.path());
    assert_eq!(sized.bytes, 100);
    assert!(sized.rebuildable.is_empty());
}

#[test]
fn build_output_counts_only_when_git_tracks_nothing_inside() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_string_lossy().into_owned();
    let git = |args: &[&str]| crate::git::git_out(&root, args).unwrap();
    git(&["init", "-q"]);
    write(dir.path(), "dist/kept.js", 40);
    write(dir.path(), "build/out.js", 25);
    write(dir.path(), ".gitignore", 0);
    std::fs::write(dir.path().join(".gitignore"), "build/\n").unwrap();
    git(&["add", "dist/kept.js", ".gitignore"]);
    let sized = measure(dir.path());
    assert_eq!(sized.rebuildable, vec![(PathBuf::from("build"), 25)]);
}

fn git(dir: &Path, args: &[&str]) {
    crate::git::git_out(&dir.to_string_lossy(), args).unwrap();
}

fn repo(dir: &Path) {
    std::fs::create_dir_all(dir).unwrap();
    git(dir, &["init", "-q"]);
}

fn rebuildable(root: &Path) -> Vec<PathBuf> {
    let mut found: Vec<PathBuf> = measure(root)
        .rebuildable
        .into_iter()
        .map(|(p, _)| p)
        .collect();
    found.sort();
    found
}

#[test]
fn a_branch_named_like_build_output_is_never_rebuildable() {
    let dir = tempfile::tempdir().unwrap();
    repo(dir.path());
    write(dir.path(), ".git/refs/heads/build/ci", 41);
    write(dir.path(), ".git/logs/refs/heads/dist/web", 41);
    write(dir.path(), ".git/modules/lib/refs/heads/target/x", 41);
    write(dir.path(), "build/out.js", 25);
    assert_eq!(rebuildable(dir.path()), vec![PathBuf::from("build")]);
    assert!(measure(dir.path()).bytes >= 41 * 3 + 25);
}

#[test]
fn a_bare_repository_is_never_searched() {
    let dir = tempfile::tempdir().unwrap();
    repo(dir.path());
    for file in ["HEAD", "objects/pack/a", "refs/heads/build/ci"] {
        write(dir.path(), &format!(".bare/{file}"), 30);
    }
    assert!(rebuildable(dir.path()).is_empty());
}

#[test]
fn a_nested_repository_answers_for_its_own_folders() {
    let dir = tempfile::tempdir().unwrap();
    repo(dir.path());
    let inner = dir.path().join("tools/cli");
    repo(&inner);
    write(dir.path(), "tools/cli/dist/kept.js", 40);
    write(dir.path(), "tools/cli/build/out.js", 25);
    git(&inner, &["add", "-f", "dist/kept.js"]);
    assert_eq!(
        rebuildable(dir.path()),
        vec![PathBuf::from("tools/cli/build")]
    );
}

#[test]
fn a_checkout_named_like_build_output_is_kept() {
    let dir = tempfile::tempdir().unwrap();
    repo(dir.path());
    write(dir.path(), "dist/index.html", 25);
    assert_eq!(rebuildable(dir.path()), vec![PathBuf::from("dist")]);
    write(dir.path(), "dist/.git", 12);
    assert!(rebuildable(dir.path()).is_empty());
}

#[test]
fn a_repository_that_cannot_answer_keeps_its_folders() {
    let dir = tempfile::tempdir().unwrap();
    write(dir.path(), ".git", 12);
    let build = [PathBuf::from("build")];
    for no_git in [NoGit::Tracked, NoGit::Untracked] {
        assert_eq!(tracked(dir.path(), &build, no_git), build);
    }
}

#[test]
fn freeing_stops_once_the_project_is_used_again() {
    let folders = || {
        vec![
            (PathBuf::from("a"), 5),
            (PathBuf::from("b"), 7),
            (PathBuf::from("c"), 9),
        ]
    };
    let removed = std::cell::RefCell::new(Vec::new());
    let remove = |rel: &Path| {
        removed.borrow_mut().push(rel.to_path_buf());
        Ok(())
    };
    let used_after_one = || match removed.borrow().len() {
        0 => Ok(()),
        _ => Err("It is in use.".to_string()),
    };
    let stopped = free_each(folders(), &used_after_one, remove).unwrap_err();
    assert_eq!(stopped, "It is in use. Some of its space was freed.");
    assert_eq!(removed.borrow().len(), 1);
    assert_eq!(
        free_each(folders(), &|| Err("in use".into()), remove),
        Err("in use".into())
    );
    assert_eq!(removed.borrow().len(), 1);
}

#[test]
fn freeing_carries_on_past_a_folder_that_cannot_go() {
    let folders = vec![(PathBuf::from("a"), 5), (PathBuf::from("b"), 7)];
    let remove = |rel: &Path| match rel == Path::new("a") {
        true => Err("a: busy".to_string()),
        false => Ok(()),
    };
    let done = free_each(folders.clone(), &|| Ok(()), remove);
    assert_eq!(done, Err("a: busy. Some of its space was freed.".into()));
    assert_eq!(free_each(folders, &|| Ok(()), |_| Ok(())), Ok(12));
}
