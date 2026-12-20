use super::*;
use std::fs;

fn repo(files: &[(&str, &str)]) -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir(dir.path().join(".git")).unwrap();
    for (name, text) in files {
        let path = dir.path().join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }
    dir
}

fn names(key: &str, cwd: &Path) -> Vec<String> {
    rule_files_in(key, cwd)
        .into_iter()
        .map(|f| f.name)
        .collect()
}

fn block(key: &str, cwd: &Path) -> String {
    repo_block(key, &rule_files_in(key, cwd))
}

#[test]
fn a_projects_own_text_comes_before_the_global_one() {
    assert_eq!(users_text("commit", " Mine\n", "Global"), Some("Mine"));
    assert_eq!(users_text("commit", " \n", "Global\n"), Some("Global"));
    assert_eq!(users_text("commit", "", " "), None);
}

#[test]
fn a_global_text_left_at_the_default_counts_as_none() {
    for key in templates::INSTRUCTION_KEYS {
        let saved = format!("{}\n", default_text(key));
        assert_eq!(users_text(key, "", &saved), None, "{key}");
        assert!(users_text(key, &saved, "").is_some(), "{key}");
    }
}

#[test]
fn the_default_texts_are_the_ones_the_editors_start_from() {
    let editors = include_str!("../../src/aiInstructions.ts");
    for key in templates::INSTRUCTION_KEYS {
        let text = serde_json::to_string(default_text(key)).unwrap();
        assert!(editors.contains(&text), "{key}");
    }
}

#[test]
fn finds_the_files_that_can_hold_rules_for_each_kind() {
    let dir = repo(&[
        ("AGENTS.md", "a"),
        ("CONTRIBUTING.md", "c"),
        ("commitlint.config.js", "l"),
        (".github/pull_request_template.md", "t"),
        ("README.md", "r"),
    ]);
    assert_eq!(
        names("commit", dir.path()),
        ["commitlint.config.js", "AGENTS.md", "CONTRIBUTING.md"]
    );
    assert_eq!(
        names("pr-description", dir.path()),
        [
            ".github/pull_request_template.md",
            "AGENTS.md",
            "CONTRIBUTING.md"
        ]
    );
    assert_eq!(
        names("pr-title", dir.path()),
        ["AGENTS.md", "CONTRIBUTING.md"]
    );
    assert_eq!(
        names("branch-name", dir.path()),
        ["AGENTS.md", "CONTRIBUTING.md"]
    );
}

#[test]
fn a_project_in_a_subfolder_reads_its_own_files_and_the_repos() {
    let dir = repo(&[("AGENTS.md", "top"), ("apps/web/AGENTS.md", "web")]);
    assert_eq!(
        names("commit", &dir.path().join("apps/web")),
        ["apps/web/AGENTS.md", "AGENTS.md"]
    );
}

#[test]
fn a_folder_with_no_repo_reads_only_itself() {
    let dir = tempfile::tempdir().unwrap();
    fs::write(dir.path().join("AGENTS.md"), "up").unwrap();
    let inner = dir.path().join("inner");
    fs::create_dir(&inner).unwrap();
    assert!(names("commit", &inner).is_empty());
    assert!(names("commit", &dir.path().join("gone")).is_empty());
}

#[cfg(unix)]
#[test]
fn links_count_once_and_never_reach_outside_the_repo() {
    use std::os::unix::fs::symlink;
    let outside = tempfile::tempdir().unwrap();
    fs::write(outside.path().join("secret"), "key").unwrap();
    let dir = repo(&[("AGENTS.md", "a")]);
    symlink("AGENTS.md", dir.path().join("CLAUDE.md")).unwrap();
    symlink(
        outside.path().join("secret"),
        dir.path().join("CONTRIBUTING.md"),
    )
    .unwrap();
    assert_eq!(names("commit", dir.path()), ["AGENTS.md"]);
}

#[test]
fn the_prompt_holds_the_files_and_what_to_take_from_them() {
    let dir = repo(&[
        ("AGENTS.md", "Commits start with the ticket id.\n"),
        ("CLAUDE.md", "Commits start with the ticket id."),
    ]);
    let commit = block("commit", dir.path());
    assert!(commit.contains("how commit messages are written here"));
    assert!(commit.contains("--- AGENTS.md ---\nCommits start with the ticket id.\n"));
    assert!(!commit.contains("CLAUDE.md"), "the same text twice");
    assert!(!commit.contains("template"));
    assert!(block("pr-description", dir.path()).contains("fill it in"));
}

#[test]
fn a_repo_without_rules_leaves_the_prompt_to_lpms_defaults() {
    assert_eq!(block("commit", repo(&[]).path()), "");
    assert_eq!(block("commit", repo(&[("AGENTS.md", " \n")]).path()), "");
}

#[test]
fn long_files_are_cut_and_the_rest_is_named() {
    let long = |c: &str| c.repeat(MAX_FILE + 10);
    let (a, b, c) = (long("a"), long("b"), long("c"));
    let dir = repo(&[("AGENTS.md", &a), ("CLAUDE.md", &b), ("GEMINI.md", &c)]);
    let text = block("commit", dir.path());
    assert!(text.len() < MAX_FILES + 1_000);
    assert_eq!(text.matches("(cut here;").count(), 2);
    assert!(text.contains("--- GEMINI.md ---\n(not shown;"));
}

#[test]
fn the_switch_is_on_off_or_not_set() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("use-global.txt");
    assert_eq!(read_switch(&path), None);
    fs::write(&path, "off\n").unwrap();
    assert_eq!(read_switch(&path), Some(false));
    fs::write(&path, "on").unwrap();
    assert_eq!(read_switch(&path), Some(true));
}
