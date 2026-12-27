use super::*;

fn project() -> (tempfile::TempDir, String) {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_string_lossy().into_owned();
    (dir, root)
}

#[test]
fn creates_files_and_folders_without_replacing_anything() {
    let (dir, root) = project();
    create_project_entry(root.clone(), "src".into(), true).unwrap();
    create_project_entry(root.clone(), "src/main.rs".into(), false).unwrap();
    assert!(dir.path().join("src").is_dir());
    std::fs::write(dir.path().join("src/main.rs"), "fn main() {}").unwrap();
    let again = create_project_entry(root.clone(), "src/main.rs".into(), false);
    assert_eq!(again.unwrap_err(), "main.rs already exists");
    assert_eq!(
        std::fs::read_to_string(dir.path().join("src/main.rs")).unwrap(),
        "fn main() {}"
    );
    assert!(create_project_entry(root.clone(), "src".into(), true).is_err());
}

#[test]
fn makes_the_folders_a_path_needs() {
    let (dir, root) = project();
    std::fs::write(dir.path().join("next.config.ts"), "n").unwrap();
    create_project_entry(root.clone(), "docs/api/a.md".into(), false).unwrap();
    assert!(dir.path().join("docs/api/a.md").is_file());
    rename_project_entry(
        root.clone(),
        "next.config.ts".into(),
        "src/config/next.ts".into(),
    )
    .unwrap();
    assert_eq!(
        std::fs::read_to_string(dir.path().join("src/config/next.ts")).unwrap(),
        "n"
    );
    for rel in [
        "lib/.git/x",
        "docs/api/a.md/x",
        "docs/api/a.md/x/y",
        "lib/../../x",
    ] {
        assert!(
            create_project_entry(root.clone(), rel.into(), false).is_err(),
            "{rel} was allowed"
        );
    }
    assert!(rename_project_entry(root, "src".into(), "src/a/b".into()).is_err());
    assert!(!dir.path().join("lib").exists());
    assert!(!dir.path().join("src/a").exists());
}

#[test]
fn a_move_that_fails_leaves_no_folders_behind() {
    let (dir, root) = project();
    let place = new_place(&canonical_root(&root).unwrap(), "a/b/c.txt").unwrap();
    let failed = with_folders(&place, || {
        assert!(dir.path().join("a/b").is_dir());
        Err::<(), _>(std::io::Error::other("no"))
    });
    assert!(failed.is_err());
    assert!(!dir.path().join("a").exists());
}

#[test]
fn refuses_paths_that_leave_the_project() {
    let (_dir, root) = project();
    for rel in ["", "../x", "src/../../x", "/etc/x", ".git/config", "a/.git"] {
        assert!(
            create_project_entry(root.clone(), rel.into(), false).is_err(),
            "{rel} was allowed"
        );
        assert!(trash_project_entry(root.clone(), rel.into()).is_err());
    }
    assert!(create_project_entry(String::new(), "a".into(), false).is_err());
}

#[cfg(unix)]
#[test]
fn refuses_a_symlinked_folder_that_points_outside() {
    let (dir, root) = project();
    let outside = tempfile::tempdir().unwrap();
    std::os::unix::fs::symlink(outside.path(), dir.path().join("out")).unwrap();
    let err = create_project_entry(root.clone(), "out/x.txt".into(), false).unwrap_err();
    assert!(err.contains("outside the project"), "{err}");
    assert!(!outside.path().join("x.txt").exists());
    assert!(create_project_entry(root.clone(), "out/new/x.txt".into(), false).is_err());
    assert!(!outside.path().join("new").exists());
    std::fs::write(dir.path().join("a.txt"), "").unwrap();
    assert!(rename_project_entry(root.clone(), "a.txt".into(), "out/a.txt".into()).is_err());
    assert!(trash_project_entry(root, "out/anything".into()).is_err());
}

#[test]
fn renames_and_moves_without_clobbering() {
    let (dir, root) = project();
    std::fs::create_dir(dir.path().join("src")).unwrap();
    std::fs::write(dir.path().join("a.txt"), "a").unwrap();
    std::fs::write(dir.path().join("b.txt"), "b").unwrap();
    let err = rename_project_entry(root.clone(), "a.txt".into(), "b.txt".into()).unwrap_err();
    assert_eq!(err, "b.txt already exists");
    assert_eq!(
        std::fs::read_to_string(dir.path().join("b.txt")).unwrap(),
        "b"
    );
    rename_project_entry(root.clone(), "a.txt".into(), "src/c.txt".into()).unwrap();
    assert_eq!(
        std::fs::read_to_string(dir.path().join("src/c.txt")).unwrap(),
        "a"
    );
    assert!(rename_project_entry(root.clone(), "src".into(), "src/inner".into()).is_err());
    assert!(rename_project_entry(root.clone(), "gone.txt".into(), "x.txt".into()).is_err());
    assert!(rename_project_entry(root, "b.txt".into(), "../b.txt".into()).is_err());
}

#[test]
fn a_new_spelling_of_the_same_name_is_a_rename() {
    let (dir, root) = project();
    std::fs::write(dir.path().join("readme.md"), "r").unwrap();
    rename_project_entry(root, "readme.md".into(), "README.md".into()).unwrap();
    let names: Vec<String> = std::fs::read_dir(dir.path())
        .unwrap()
        .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    assert_eq!(names, vec!["README.md".to_string()]);
}

#[test]
fn names_are_one_segment_the_disk_takes() {
    assert!(checked_name("main.rs").is_ok());
    assert!(checked_name(".env").is_ok());
    for bad in ["", "  ", ".", "..", "a\\b", "a/b", "tab\there"] {
        assert!(checked_name(bad).is_err(), "{bad:?} was allowed");
    }
    assert!(windows_name_problem("notes.md").is_none());
    assert!(windows_name_problem("COM10").is_none());
    for bad in [
        "a:b",
        "what?",
        "trailing.",
        "trailing ",
        "CON",
        "nul.txt",
        "com1",
        "LPT9.log",
    ] {
        assert!(windows_name_problem(bad).is_some(), "{bad:?} was allowed");
    }
}
