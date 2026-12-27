use super::*;
use std::path::Path;

fn git(root: &str, args: &[&str]) {
    git_out(root, args).unwrap();
}

fn commit(root: &str, file: &str, message: &str) {
    std::fs::write(Path::new(root).join(file), message).unwrap();
    git(root, &["add", "-A"]);
    git(root, &["commit", "-q", "-m", message]);
}

fn repo(dir: &Path) -> String {
    let root = dir.to_str().unwrap().to_string();
    git(&root, &["init", "-q", "-b", "main"]);
    git(&root, &["config", "user.email", "lpm@example.com"]);
    git(&root, &["config", "user.name", "lpm"]);
    git(&root, &["config", "commit.gpgsign", "false"]);
    commit(&root, "a.txt", "Start");
    root
}

fn loss(root: &str, name: &str) -> BranchLoss {
    branch_loss(root.into(), name.into()).unwrap()
}

#[test]
fn counts_the_commits_that_are_nowhere_else() {
    let dir = tempfile::tempdir().unwrap();
    let root = repo(dir.path());
    git(&root, &["checkout", "-q", "-b", "feat/invites"]);
    commit(&root, "b.txt", "Invite people");
    commit(&root, "c.txt", "Expire invites after 7 days");
    git(&root, &["checkout", "-q", "main"]);

    let found = loss(&root, "feat/invites");
    assert_eq!(found.count, 2);
    assert_eq!(found.newest_subject, "Expire invites after 7 days");
    assert!(found.newest_date > 0);
    assert_eq!(found.also_on, "");

    git(&root, &["branch", "copy", "feat/invites~1"]);
    assert_eq!(loss(&root, "feat/invites").count, 1);
}

#[test]
fn a_merged_branch_loses_nothing_however_it_was_merged() {
    let dir = tempfile::tempdir().unwrap();
    let root = repo(dir.path());
    git(&root, &["checkout", "-q", "-b", "merged"]);
    commit(&root, "b.txt", "Merged work");
    git(&root, &["checkout", "-q", "-b", "squashed", "main"]);
    commit(&root, "c.txt", "Half of it");
    commit(&root, "c.txt", "All of it");
    git(&root, &["checkout", "-q", "main"]);
    git(&root, &["merge", "-q", "--no-ff", "-m", "Merge", "merged"]);
    git(&root, &["merge", "-q", "--squash", "squashed"]);
    git(&root, &["commit", "-q", "-m", "Squashed"]);
    commit(&root, "d.txt", "Later work");

    assert_eq!(loss(&root, "merged"), BranchLoss::nothing("main"));
    assert_eq!(loss(&root, "squashed"), BranchLoss::nothing("main"));
}

#[test]
fn a_pushed_branch_names_where_its_commits_also_are() {
    let dir = tempfile::tempdir().unwrap();
    let root = repo(dir.path());
    git(&root, &["checkout", "-q", "-b", "feat"]);
    commit(&root, "b.txt", "Pushed work");
    git(&root, &["update-ref", "refs/remotes/origin/feat", "feat"]);
    git(&root, &["checkout", "-q", "main"]);

    assert_eq!(loss(&root, "feat"), BranchLoss::nothing("origin/feat"));
    assert!(branch_loss(root, "nope".into()).is_err());
}
