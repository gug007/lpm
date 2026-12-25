use super::*;
use crate::git::git_out_env;
use crate::gitworkstate::LPM_IDENTITY;
use std::path::Path;

const BRANCH: &str = "feat/billing";

struct Repos {
    _dir: tempfile::TempDir,
    mine: String,
    theirs: String,
}

fn commit_file(cwd: &str, file: &str) {
    std::fs::write(Path::new(cwd).join(file), "text\n").unwrap();
    git_out(cwd, &["add", "-A"]).unwrap();
    git_out_env(cwd, &["commit", "-q", "-m", file], &LPM_IDENTITY).unwrap();
}

/// A folder on the pull request's branch, one commit behind what GitHub has.
fn behind() -> Repos {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().to_string_lossy().to_string();
    let origin = format!("{root}/origin.git");
    let (mine, theirs) = (format!("{root}/mine"), format!("{root}/theirs"));
    git_out(&root, &["init", "-q", "--bare", "-b", "main", &origin]).unwrap();
    git_out(&root, &["clone", "-q", &origin, &theirs]).unwrap();
    commit_file(&theirs, "a.txt");
    git_out(&theirs, &["push", "-q", "origin", "HEAD:main"]).unwrap();
    git_out(&theirs, &["switch", "-q", "-c", BRANCH]).unwrap();
    git_out(&theirs, &["push", "-q", "-u", "origin", BRANCH]).unwrap();
    git_out(&root, &["clone", "-q", "-b", BRANCH, &origin, &mine]).unwrap();
    commit_file(&theirs, "from-main.txt");
    git_out(&theirs, &["push", "-q"]).unwrap();
    Repos {
        _dir: dir,
        mine,
        theirs,
    }
}

#[test]
fn a_clean_folder_gets_the_new_commit() {
    let r = behind();
    assert_eq!(pull_here(&r.mine, 42, BRANCH), Pulled::Here);
    assert_eq!(commit(&r.mine), commit(&r.theirs));
}

#[test]
fn uncommitted_changes_keep_it_out_and_the_footer_learns_of_it() {
    for file in ["a.txt", "new.txt"] {
        let r = behind();
        std::fs::write(Path::new(&r.mine).join(file), "mine\n").unwrap();
        let before = commit(&r.mine);
        assert_eq!(pull_here(&r.mine, 42, BRANCH), Pulled::Changes, "{file}");
        assert_eq!(commit(&r.mine), before);
        assert_eq!(git_status(r.mine.clone()).behind, 1);
    }
}

#[test]
fn unpushed_commits_and_other_branches_are_left_alone() {
    let r = behind();
    commit_file(&r.mine, "mine.txt");
    let before = commit(&r.mine);
    assert_eq!(pull_here(&r.mine, 42, BRANCH), Pulled::Unpushed);
    assert_eq!(commit(&r.mine), before);

    git_out(&r.mine, &["switch", "-q", "main"]).unwrap();
    assert_eq!(pull_here(&r.mine, 42, BRANCH), Pulled::OtherBranch);
    git_out(&r.mine, &["checkout", "-q", "--detach"]).unwrap();
    assert_eq!(pull_here(&r.mine, 42, BRANCH), Pulled::OtherBranch);
}

#[test]
fn a_branch_counts_by_the_name_it_has_on_github() {
    let r = behind();
    git_out(&r.mine, &["branch", "-m", "local-name"]).unwrap();
    assert!(on_branch(&r.mine, 42, BRANCH));
    assert!(!on_branch(&r.mine, 42, "local-name"));
    git_out(
        &r.mine,
        &["config", "branch.local-name.merge", "refs/pull/42/head"],
    )
    .unwrap();
    assert!(on_branch(&r.mine, 42, "patch-1"));
    assert!(!on_branch(&r.mine, 43, "patch-1"));
}

#[test]
fn a_refusal_reads_plainly() {
    assert_eq!(
        explain("X Cannot update PR branch due to conflicts", "main"),
        "This branch conflicts with main, so GitHub can't update it. Merge main into it and resolve the conflicts."
    );
    assert!(explain("merge conflict between base and head", "").contains("its base branch"));
    assert!(
        explain("unknown command \"update-branch\" for \"gh pr\"", "main")
            .contains("Update the GitHub CLI")
    );
    assert_eq!(explain("no network", "main"), "no network");
}
