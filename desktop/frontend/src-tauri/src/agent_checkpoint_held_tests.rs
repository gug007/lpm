use super::*;
use crate::agent_checkpoint_git::tests::{repo_dir, write};
use crate::agent_checkpoint_git::{changed_files, snapshot, working_tree};
#[cfg(unix)]
use std::path::Path;

fn kept(root: &str, repo: &Repo, files: &[&str]) -> Vec<String> {
    let start = snapshot(root, repo, None).unwrap();
    let files: Vec<String> = files.iter().map(|file| file.to_string()).collect();
    let (scratch, now) = working_tree(root, repo).unwrap();
    let now = with_held(&scratch, repo, now, &files).unwrap();
    changed_files(root, &start.tree, &now).unwrap()
}

#[test]
fn only_the_files_asked_for_are_taken_in() {
    let (_d, root, repo) = repo_dir();
    write(&root, "app.log", "log\n");
    write(&root, "other.log", "log\n");
    write(&root, "node_modules/x.js", "x\n");
    write(&root, "node_modules/y.js", "y\n");
    let asked = ["app.log", "node_modules/x.js", "gone.log", "a.txt"];
    assert_eq!(kept(&root, &repo, &asked), ["app.log", "node_modules/x.js"]);
    assert!(kept(&root, &repo, &["node_modules", "gone.log"]).is_empty());
}

#[test]
fn a_whole_folder_is_taken_in() {
    let (_d, root, repo) = repo_dir();
    let files: Vec<String> = (0..LOOKED_FOR + 1)
        .map(|n| format!("node_modules/{n}.js"))
        .collect();
    for file in &files {
        write(&root, file, "x\n");
    }
    write(&root, "node_modules/since.js", "x\n");
    let asked: Vec<&str> = files.iter().map(String::as_str).collect();
    assert_eq!(kept(&root, &repo, &asked).len(), files.len());
}

#[test]
fn an_ignored_file_that_was_saved_is_covered() {
    let (_d, root, repo) = repo_dir();
    write(&root, ".env", "KEY=1\n");
    let saved = snapshot(&root, &repo, None).unwrap();
    write(&root, ".gitignore", ".env\n*.log\n");
    let paths = [".env".to_string(), "app.log".to_string()];
    assert_eq!(uncovered(&root, &repo, &saved.tree, &paths), ["app.log"]);
}

#[test]
fn ignored_or_outside_paths_are_not_covered() {
    let (_d, root, repo) = repo_dir();
    let saved = snapshot(&root, &repo, None).unwrap();
    let of = |paths: &[&str]| {
        let paths: Vec<String> = paths.iter().map(|p| p.to_string()).collect();
        uncovered(&root, &repo, &saved.tree, &paths)
    };
    let at = |p: &str| format!("{root}/{p}");
    assert!(of(&[&at("a.txt"), "src/new.rs"]).is_empty());
    assert_eq!(
        of(&[
            &at("node_modules/x é.js"),
            "a.txt",
            &at("debug.log"),
            "debug.log",
            "/somewhere/else.txt",
            "~/.zshrc",
        ]),
        ["else.txt", ".zshrc", "node_modules/x é.js", "debug.log"]
    );
}

#[cfg(unix)]
#[test]
fn a_path_through_a_link_is_covered_where_the_link_leads() {
    use std::os::unix::fs::symlink;
    let (dir, root, repo) = repo_dir();
    let elsewhere = dir.path().join("elsewhere");
    std::fs::create_dir(&elsewhere).unwrap();
    std::fs::write(elsewhere.join("shared.md"), "s\n").unwrap();
    write(&root, "docs/a.md", "a\n");
    symlink("docs", Path::new(&root).join("linked")).unwrap();
    symlink(elsewhere.join("shared.md"), Path::new(&root).join("out.md")).unwrap();
    let saved = snapshot(&root, &repo, None).unwrap();
    let of = |path: &str| uncovered(&root, &repo, &saved.tree, &[format!("{root}/{path}")]);
    assert!(of("linked/a.md").is_empty());
    assert!(of("linked/new.md").is_empty());
    assert_eq!(of("out.md"), ["out.md"]);
}

#[cfg(unix)]
#[test]
fn a_file_in_a_folder_that_is_gone_is_covered_from_a_linked_repo() {
    let (dir, root, repo) = repo_dir();
    let linked = dir.path().join("linked");
    std::os::unix::fs::symlink(&root, &linked).unwrap();
    let linked = linked.to_string_lossy().to_string();
    let saved = snapshot(&root, &repo, None).unwrap();
    let of = |path: &str| uncovered(&linked, &repo, &saved.tree, &[path.to_string()]);
    assert!(of("a.txt").is_empty());
    assert!(of("src/new.rs").is_empty());
    assert!(of("src/deep/new.rs").is_empty());
    assert_eq!(of("/somewhere/else.txt"), ["else.txt"]);
}
