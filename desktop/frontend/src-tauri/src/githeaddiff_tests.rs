use super::*;
use crate::git::{git_diff, git_diffs};

/// A repository with no commits, `new.txt` staged and `loose.txt` not.
fn unborn() -> (tempfile::TempDir, String) {
    let dir = tempfile::tempdir().unwrap();
    let cwd = dir.path().to_str().unwrap().to_string();
    git_out(&cwd, &["init", "-q", "-b", "main"]).unwrap();
    std::fs::write(dir.path().join("new.txt"), "one\ntwo\n").unwrap();
    std::fs::write(dir.path().join("loose.txt"), "x\n").unwrap();
    git_out(&cwd, &["add", "new.txt"]).unwrap();
    (dir, cwd)
}

#[test]
fn a_staged_file_has_a_diff_before_the_first_commit() {
    let (_dir, cwd) = unborn();
    let diff = git_diff(cwd.clone(), vec!["new.txt".into()]).unwrap();
    assert!(diff.contains("+one\n+two"), "{diff}");
    let batch = git_diffs(&cwd, &["new.txt".into(), "loose.txt".into()]);
    assert!(batch[0].diff.contains("+one"), "{}", batch[0].diff);
    assert!(batch[1].diff.contains("+x"), "{}", batch[1].diff);
}

#[test]
fn a_staged_file_counts_its_lines_before_the_first_commit() {
    let (_dir, cwd) = unborn();
    let stat = crate::gitlines::git_diff_stat(cwd);
    assert_eq!(
        (stat.files, stat.lines_added, stat.lines_removed),
        (2, 3, 0)
    );
}

#[test]
fn a_broken_repository_still_reports_its_error() {
    let dir = tempfile::tempdir().unwrap();
    assert!(diff_head(dir.path().to_str().unwrap(), &[], &[]).is_err());
}

#[test]
fn the_users_own_diff_settings_leave_the_text_alone() {
    let (_dir, cwd) = unborn();
    for (key, value) in [
        ("color.ui", "always"),
        ("diff.external", "false"),
        ("diff.noprefix", "true"),
    ] {
        git_out(&cwd, &["config", key, value]).unwrap();
    }
    for name in ["new.txt", "loose.txt"] {
        let diff = git_diff(cwd.clone(), vec![name.into()]).unwrap();
        let header = format!("diff --git a/{name} b/{name}");
        assert!(diff.starts_with(&header), "{diff}");
    }
}
