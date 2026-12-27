use super::*;
use crate::git::git_out_env;
use std::path::Path;

fn commit(root: &str, file: &str, message: &str, author: &str, day: u32) -> String {
    let path = Path::new(root).join(file);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, message).unwrap();
    git_out(root, &["add", "-A"]).unwrap();
    let date = format!("2026-01-{day:02}T10:00:00Z");
    let envs = [
        ("GIT_AUTHOR_NAME", author),
        ("GIT_AUTHOR_EMAIL", "someone@example.com"),
        ("GIT_AUTHOR_DATE", date.as_str()),
        ("GIT_COMMITTER_NAME", "lpm"),
        ("GIT_COMMITTER_EMAIL", "lpm@example.com"),
        ("GIT_COMMITTER_DATE", date.as_str()),
    ];
    git_out_env(root, &["commit", "-q", "-m", message], &envs).unwrap();
    git_out(root, &["rev-parse", "HEAD"]).unwrap()
}

fn found(root: &str, query: &str) -> Vec<String> {
    git_history_search(root.into(), query.into())
        .unwrap()
        .commits
        .into_iter()
        .map(|c| c.subject)
        .collect()
}

#[test]
fn finds_commits_by_message_author_hash_and_file_name() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_string_lossy().to_string();
    git_out(&root, &["init", "-q", "-b", "main"]).unwrap();
    assert!(found(&root, "anything").is_empty());

    let first = commit(
        &root,
        "src/auth/Redirect.ts",
        "Fix the login page",
        "Priya Nair",
        1,
    );
    commit(
        &root,
        "README.md",
        "Update the docs\n\nSays how login works.",
        "Dana Reyes",
        2,
    );
    commit(&root, "src/a[1].ts", "Add plans", "Dana Reyes", 3);
    git_out(&root, &["checkout", "-q", "-b", "other"]).unwrap();
    let elsewhere = commit(&root, "x.ts", "Another login", "Sam", 4);
    git_out(&root, &["checkout", "-q", "main"]).unwrap();

    assert_eq!(
        found(&root, "LOGIN"),
        ["Update the docs", "Fix the login page"]
    );
    assert_eq!(found(&root, "page fix"), ["Fix the login page"]);
    assert_eq!(found(&root, "dana reyes"), ["Add plans", "Update the docs"]);
    assert_eq!(found(&root, "auth/redirect"), ["Fix the login page"]);
    assert_eq!(found(&root, "a[1]"), ["Add plans"]);
    assert_eq!(found(&root, &first[..7]), ["Fix the login page"]);
    assert!(found(&root, &elsewhere[..12]).is_empty());
    assert!(found(&root, "--all").is_empty());
    assert!(found(&root, "  ").is_empty());
}
