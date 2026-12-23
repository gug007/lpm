use super::*;
use crate::agent_checkpoint_git::tests::{repo_dir, write};
use crate::agent_checkpoint_git::{repo, snapshot};
use serde_json::json;

fn marks(
    cwd: &str,
    files: &[(&str, &str)],
    range: Option<(&str, &str)>,
) -> HashMap<String, FileMark> {
    let files = files
        .iter()
        .map(|(path, status)| {
            serde_json::from_value(json!({ "path": path, "status": status })).unwrap()
        })
        .collect();
    let (source, base, head) = match range {
        Some((from, to)) => ("base", from, Some(to.to_string())),
        None => ("working", "", None),
    };
    git_file_marks(cwd.to_string(), files, source.into(), base.into(), head).unwrap()
}

#[test]
fn a_file_is_called_the_same_on_disk_and_once_saved() {
    let (_d, root, repo) = repo_dir();
    let before = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a changed\n");
    write(&root, "sub/new file.txt", "new\n");
    std::fs::remove_file(std::path::Path::new(&root).join("b.txt")).unwrap();
    let after = snapshot(&root, &repo, None).unwrap();
    let files = [
        ("a.txt", "modified"),
        ("b.txt", "deleted"),
        ("sub/new file.txt", "added"),
    ];

    let on_disk = marks(&root, &files, None);
    assert_eq!(
        on_disk,
        marks(&root, &files, Some((&before.commit, &after.commit)))
    );
    assert_eq!(on_disk["b.txt"].to, "");
    assert_eq!(on_disk["sub/new file.txt"].from, "");
    assert!(on_disk["a.txt"].from != on_disk["a.txt"].to && !on_disk["a.txt"].to.is_empty());
}

#[test]
fn a_project_below_the_top_of_its_repository_names_its_own_files() {
    let (_d, root, _repo) = repo_dir();
    write(&root, "app/main.rs", "fn main() {}\n");
    write(&root, "a.txt", "a changed\n");
    let app = format!("{root}/app");
    assert!(repo(&app).is_some());
    let from_app = marks(
        &app,
        &[("main.rs", "added"), ("../a.txt", "modified")],
        None,
    );
    let from_top = marks(
        &root,
        &[("app/main.rs", "added"), ("a.txt", "modified")],
        None,
    );
    assert_eq!(from_app["main.rs"], from_top["app/main.rs"]);
    assert_eq!(from_app["../a.txt"], from_top["a.txt"]);
}

#[test]
fn a_file_that_cannot_be_read_leaves_the_others_named() {
    let (_d, root, _repo) = repo_dir();
    write(&root, "a.txt", "a changed\n");
    write(&root, "folder/x.txt", "x\n");
    let files = [
        ("gone.txt", "added"),
        ("folder", "modified"),
        ("a.txt", "modified"),
    ];
    let marks = marks(&root, &files, None);
    assert_eq!(marks["gone.txt"], FileMark::default());
    assert_eq!(marks["folder"].to, "");
    assert!(!marks["a.txt"].to.is_empty());
}
