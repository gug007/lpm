use super::*;

fn dir_size(root: &Path) -> u64 {
    sum(root, |_, meta| meta.len())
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
fn a_repository_that_cannot_answer_keeps_its_folders() {
    let dir = tempfile::tempdir().unwrap();
    write(dir.path(), ".git", 12);
    let build = [PathBuf::from("build")];
    assert_eq!(known_to_git(dir.path(), &build), build);
}

fn free_each(
    folders: Vec<(PathBuf, u64)>,
    still_idle: &dyn Fn() -> Result<(), String>,
    remove: impl Fn(&Path) -> Result<(), String>,
) -> Result<u64, String> {
    let (freed, problem) = remove_each(folders, still_idle, remove);
    outcome(freed, problem)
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
