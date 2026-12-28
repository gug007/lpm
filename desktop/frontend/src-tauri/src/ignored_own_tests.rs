use super::*;

fn folder(files: &[(&str, &str)]) -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    git_out(&dir.path().to_string_lossy(), &["init", "-q"]).unwrap();
    let ignored = ".env*\n*.log\n.DS_Store\nnode_modules\n";
    std::fs::write(dir.path().join(".gitignore"), ignored).unwrap();
    for (file, text) in files {
        let path = dir.path().join(file);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }
    dir
}

fn own(copy: &tempfile::TempDir, original: &tempfile::TempDir) -> Vec<String> {
    let at = |dir: &tempfile::TempDir| dir.path().to_string_lossy().into_owned();
    of_copy(&at(copy), &at(original), None).unwrap()
}

#[test]
fn a_file_that_was_renamed_counts_once_and_ignored_folders_do_not() {
    let said = "R  new.txt\0old.txt\0 M a.txt\0?? b/\0!! .env\0!! node_modules/\0";
    let status = Status {
        not_committed: 3,
        ignored: vec![".env".into()],
    };
    assert_eq!(Status::of(said), status);
    assert_eq!(Status::of(""), Status::default());
}

#[test]
fn only_the_ignored_files_that_differ_are_named() {
    let original = folder(&[
        (".env", "KEY=1"),
        (".env.local", "A=1"),
        ("api/.env", "B=1"),
    ]);
    let copy = folder(&[
        (".env", "KEY=1"),
        (".env.local", "A=2"),
        ("api/.env", "B=1 "),
        ("web/.env", "C=1"),
        ("dev.log", "x"),
        (".DS_Store", "x"),
        ("node_modules/pkg/index.js", "x"),
        ("notes.txt", "Git lists this one itself"),
    ]);
    assert_eq!(
        own(&copy, &original),
        [".env.local", "api/.env", "web/.env"]
    );
    assert_eq!(own(&original, &original), [] as [&str; 0]);
}

#[test]
fn files_longer_than_one_read_are_compared_to_the_end() {
    let long = "x".repeat(1 << 17);
    let original = folder(&[(".env", &format!("{long}1"))]);
    assert_eq!(
        own(&folder(&[(".env", &format!("{long}1"))]), &original),
        [] as [&str; 0]
    );
    assert_eq!(
        own(&folder(&[(".env", &format!("{long}2"))]), &original),
        [".env"]
    );
}

#[cfg(unix)]
#[test]
fn a_link_to_a_folder_or_to_nothing_is_no_work() {
    let (original, copy) = (folder(&[]), folder(&[]));
    let link = |to: &str, name: &str| {
        std::os::unix::fs::symlink(to, copy.path().join(name)).unwrap();
    };
    link(&original.path().to_string_lossy(), "node_modules");
    link("/nowhere/at/all", ".env");
    assert_eq!(own(&copy, &original), [] as [&str; 0]);
}

#[test]
fn a_folder_without_a_repository_has_no_answer() {
    let dir = tempfile::tempdir().unwrap();
    let at = dir.path().to_string_lossy();
    assert_eq!(of_copy(&at, &at, None), None);
}
