use super::*;
use crate::git::git_out_env;
use crate::gitworkstate::LPM_IDENTITY;

pub(crate) fn repo_dir() -> (tempfile::TempDir, String, Repo) {
    let dir = tempfile::tempdir().unwrap();
    let root = std::fs::canonicalize(dir.path()).unwrap().join("main");
    let root = root.to_string_lossy().replace('\\', "/");
    std::fs::create_dir(&root).unwrap();
    git_out(&root, &["init", "-q", "-b", "main"]).unwrap();
    git_out(&root, &["config", "core.autocrlf", "false"]).unwrap();
    write(&root, "a.txt", "a\n");
    write(&root, "b.txt", "b\n");
    write(&root, ".gitignore", "node_modules/\n*.log\n");
    git_out(&root, &["add", "-A"]).unwrap();
    git_out_env(&root, &["commit", "-q", "-m", "init"], &LPM_IDENTITY).unwrap();
    let repo = repo(&root).unwrap();
    (dir, root, repo)
}

pub(crate) fn write(root: &str, file: &str, body: &str) {
    let path = Path::new(root).join(file);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, body).unwrap();
}

pub(crate) fn read(root: &str, file: &str) -> Option<String> {
    std::fs::read_to_string(Path::new(root).join(file)).ok()
}

fn files_in(root: &str, commit: &str) -> Vec<String> {
    git_out(root, &["ls-tree", "-r", "--name-only", commit])
        .unwrap()
        .lines()
        .map(String::from)
        .collect()
}

fn undo(root: &str, repo: &Repo, from: &Snap, to: &Snap, check: bool) -> Result<(), String> {
    let patch = patch(root, &from.commit, &to.commit, &[]).unwrap();
    apply(root, repo, &patch, check)
}

#[test]
fn an_untracked_file_is_kept_and_an_ignored_one_is_not() {
    let (_d, root, repo) = repo_dir();
    write(&root, "c.txt", "c\n");
    write(&root, "node_modules/x/index.js", "x\n");
    write(&root, "app.log", "log\n");
    let snap = snapshot(&root, &repo, None).unwrap();
    let files = files_in(&root, &snap.commit);
    assert!(files.contains(&"c.txt".to_string()));
    assert!(!files
        .iter()
        .any(|f| f.starts_with("node_modules") || f == "app.log"));
}

#[test]
fn saving_leaves_head_and_the_index_alone() {
    let (_d, root, repo) = repo_dir();
    write(&root, "a.txt", "staged\n");
    git_out(&root, &["add", "a.txt"]).unwrap();
    write(&root, "a.txt", "working\n");
    write(&root, "d.txt", "d\n");
    let head = git_out(&root, &["rev-parse", "HEAD"]).unwrap();
    let index = git_out(&root, &["ls-files", "-s"]).unwrap();
    let status = git_out(&root, &["status", "--porcelain"]).unwrap();
    let snap = snapshot(&root, &repo, None).unwrap();
    assert_eq!(git_out(&root, &["rev-parse", "HEAD"]).unwrap(), head);
    assert_eq!(git_out(&root, &["ls-files", "-s"]).unwrap(), index);
    assert_eq!(git_out(&root, &["status", "--porcelain"]).unwrap(), status);
    assert_eq!(snap.head, head);
    let saved = git_out(&root, &["show", &format!("{}:a.txt", snap.commit)]).unwrap();
    assert_eq!(saved, "working");
}

#[test]
fn the_same_files_reuse_the_last_save() {
    let (_d, root, repo) = repo_dir();
    let first = snapshot(&root, &repo, None).unwrap();
    let again = snapshot(&root, &repo, Some(&first)).unwrap();
    assert_eq!(again, first);
    write(&root, "a.txt", "changed\n");
    let changed = snapshot(&root, &repo, Some(&first)).unwrap();
    assert_ne!(changed.tree, first.tree);
    assert_eq!(kept_ids(&root).len(), 2);
}

#[test]
fn a_folder_outside_git_has_no_repo() {
    let dir = tempfile::tempdir().unwrap();
    assert_eq!(repo(&dir.path().to_string_lossy()), None);
}

#[test]
fn before_the_first_commit_a_save_has_no_parent() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_string_lossy().to_string();
    git_out(&root, &["init", "-q", "-b", "main"]).unwrap();
    write(&root, "new.txt", "new\n");
    let repo = repo(&root).unwrap();
    let snap = snapshot(&root, &repo, None).unwrap();
    assert_eq!(snap.head, "");
    let parents = git_out(&root, &["rev-list", "--parents", "-n", "1", &snap.commit]).unwrap();
    assert_eq!(parents, snap.commit);
    assert_eq!(files_in(&root, &snap.commit), vec!["new.txt".to_string()]);
}

#[test]
fn undoing_one_turn_keeps_a_later_turns_change_to_another_file() {
    let (_d, root, repo) = repo_dir();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a by the turn\n");
    write(&root, "made/by/turn.txt", "new\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    write(&root, "b.txt", "b later\n");
    undo(&root, &repo, &end, &start, true).unwrap();
    undo(&root, &repo, &end, &start, false).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(read(&root, "made/by/turn.txt"), None);
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b later\n"));
}

#[test]
fn an_overlapping_change_refuses_and_the_whole_rewind_goes_back() {
    let (_d, root, repo) = repo_dir();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a by the turn\n");
    write(&root, "made/by/turn.txt", "new\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    write(&root, "a.txt", "a later\n");
    write(&root, "e.txt", "later\n");
    write(&root, "node_modules/y.js", "ignored\n");
    assert!(undo(&root, &repo, &end, &start, true).is_err());
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a later\n"));

    let (scratch, now) = working_tree(&root, &repo).unwrap();
    rewind(&scratch, &now, &start.tree).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(read(&root, "made/by/turn.txt"), None);
    assert!(!Path::new(&root).join("made").exists());
    assert_eq!(read(&root, "e.txt"), None);
    assert_eq!(
        read(&root, "node_modules/y.js").as_deref(),
        Some("ignored\n")
    );
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b\n"));
}

#[test]
fn the_copy_saved_before_a_rewind_puts_everything_back() {
    let (_d, root, repo) = repo_dir();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a2\n");
    std::fs::remove_file(Path::new(&root).join("b.txt")).unwrap();
    write(&root, "c.txt", "c\n");
    let (scratch, now) = working_tree(&root, &repo).unwrap();
    let safety = save(&root, now.clone(), Some(&start)).unwrap();
    rewind(&scratch, &now, &start.tree).unwrap();
    drop(scratch);
    assert_eq!(read(&root, "c.txt"), None);

    let (scratch, now) = working_tree(&root, &repo).unwrap();
    rewind(&scratch, &now, &safety.tree).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a2\n"));
    assert_eq!(read(&root, "b.txt"), None);
    assert_eq!(read(&root, "c.txt").as_deref(), Some("c\n"));
}

#[test]
fn a_rewind_refuses_when_a_file_changed_after_the_copy() {
    let (_d, root, repo) = repo_dir();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a2\n");
    let (scratch, now) = working_tree(&root, &repo).unwrap();
    write(&root, "a.txt", "a3, longer\n");
    assert!(rewind(&scratch, &now, &start.tree).is_err());
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a3, longer\n"));
}

#[test]
fn forgetting_drops_only_the_named_copies() {
    let (_d, root, repo) = repo_dir();
    let first = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "changed\n");
    let second = snapshot(&root, &repo, Some(&first)).unwrap();
    forget(&root, std::slice::from_ref(&first.id));
    assert_eq!(kept_ids(&root), vec![second.id]);
}

#[test]
fn a_big_untracked_file_stays_out_and_stays_put() {
    let (_d, root, repo) = repo_dir();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "huge.bin", &"x".repeat((BIG_UNTRACKED + 1) as usize));
    write(&root, "small.txt", "s\n");
    let (scratch, now) = working_tree(&root, &repo).unwrap();
    assert_eq!(
        changed_files(&root, &start.tree, &now).unwrap(),
        vec!["small.txt"]
    );
    rewind(&scratch, &now, &start.tree).unwrap();
    assert!(Path::new(&root).join("huge.bin").exists());
    assert_eq!(read(&root, "small.txt"), None);
}

#[test]
fn ignored_or_outside_paths_are_not_covered() {
    let (_d, root, repo) = repo_dir();
    let at = |p: &str| vec![format!("{root}/{p}")];
    assert!(!uncovered(&root, &repo, &at("a.txt")));
    assert!(!uncovered(&root, &repo, &["src/new.rs".to_string()]));
    assert!(uncovered(&root, &repo, &at("node_modules/x.js")));
    assert!(uncovered(&root, &repo, &at("debug.log")));
    assert!(uncovered(
        &root,
        &repo,
        &["/somewhere/else.txt".to_string()]
    ));
}
