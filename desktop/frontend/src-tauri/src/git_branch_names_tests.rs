use super::*;

fn repo() -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    git_out(dir.path().to_str().unwrap(), &["init", "-q", "-b", "main"]).unwrap();
    dir
}

fn header(line: &str) -> GitStatus {
    let mut st = GitStatus::default();
    parse_status_header(line, &mut st, ".");
    st
}

#[test]
fn a_clone_of_an_empty_repository_is_on_a_plain_branch() {
    let st = header("No commits yet on main...origin/main [gone]");
    assert_eq!((st.branch.as_str(), st.has_upstream), ("main", false));
    assert_eq!(
        header("No commits yet on release/1.0").branch,
        "release/1.0"
    );
}

#[test]
fn a_branch_deleted_on_the_remote_has_no_upstream() {
    let st = header("feat...origin/feat [gone]");
    assert_eq!((st.branch.as_str(), st.has_upstream), ("feat", false));
    assert!(header("feat...origin/feat").has_upstream);
    assert!(header("feat...origin/feat [ahead 1]").has_upstream);
}

#[test]
fn a_default_branch_keeps_its_slashes() {
    let dir = repo();
    let cwd = dir.path().to_str().unwrap();
    git_out(
        cwd,
        &[
            "symbolic-ref",
            "refs/remotes/origin/HEAD",
            "refs/remotes/origin/release/16.x",
        ],
    )
    .unwrap();
    assert_eq!(compute_default_branch(cwd), "release/16.x");
}

#[test]
fn a_branch_named_like_a_tag_keeps_its_name() {
    let dir = repo();
    let cwd = dir.path().to_str().unwrap();
    std::fs::write(dir.path().join("a.txt"), "a\n").unwrap();
    let object = git_out(cwd, &["hash-object", "-w", "a.txt"]).unwrap();
    for name in ["heads/v2", "tags/v2", "heads/plain"] {
        std::fs::write(dir.path().join(".git/refs").join(name), &object).unwrap();
    }

    let mut names: Vec<String> = for_each_ref_branches(cwd, "refs/heads", 0)
        .into_iter()
        .map(|(name, _)| name)
        .collect();
    names.sort();
    assert_eq!(names, ["plain", "v2"]);
    // As a revision, `v2` alone would be the tag.
    assert_eq!(branch_rev(cwd, "v2"), "heads/v2");
    assert_eq!(resolve_branch_ref(cwd, "v2"), "heads/v2");
    assert_eq!(branch_rev(cwd, "plain"), "plain");
}
