use super::*;
use crate::agent_checkpoint::keep;
use crate::agent_checkpoint_git::tests::{repo_dir, write};
use crate::agent_checkpoint_git::{snapshot, Repo, Snap};

const PANE: &str = "t-1";

fn note(root: &str, repo: &Repo, at: i64, start: &Snap, end: &Snap) {
    keep(Record {
        id: store::next_id(at),
        session: "claude/s-1".into(),
        key: format!("claude_code_{root}"),
        pane: PANE.into(),
        project: "proj".into(),
        dir: root.to_string(),
        top: repo.top.clone(),
        at,
        taken: at,
        start: start.clone(),
        end: Some(end.clone()),
        ended: None,
        files: None,
        theirs: Vec::new(),
        taken_back: Vec::new(),
        stopped: false,
        queued: false,
        undone: false,
        safety: false,
        undid: Vec::new(),
        undid_files: Vec::new(),
    });
}

fn paths(files: &[FileLines]) -> Vec<&str> {
    files.iter().map(|f| f.path.as_str()).collect()
}

fn run(root: &str, since: i64, until: i64) -> Option<RunFiles> {
    of_run(root, since, until, |turn| turn.pane == PANE).unwrap()
}

#[test]
fn a_run_that_changed_nothing_keeps_what_was_there_before_it_apart() {
    let (_d, root, repo) = repo_dir();
    let now = crate::status::now_millis();
    write(&root, "a.txt", "a by hand\n");
    let start = snapshot(&root, &repo, None).unwrap();
    note(&root, &repo, now, &start, &start);
    let run = run(&root, now, now + 60_000).unwrap();
    assert!(run.files.is_empty());
    assert_eq!(run.before, ["a.txt"]);
}

#[test]
fn every_turn_of_the_run_counts_and_none_from_after_it() {
    let (_d, root, repo) = repo_dir();
    let now = crate::status::now_millis();
    write(&root, "a.txt", "a by hand\n");
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "b.txt", "b by the run\n");
    let first = snapshot(&root, &repo, None).unwrap();
    write(&root, "new.txt", "one\ntwo\n");
    let second = snapshot(&root, &repo, None).unwrap();
    write(&root, "sub/c.txt", "c by a later turn\n");
    let later = snapshot(&root, &repo, None).unwrap();
    note(&root, &repo, now, &start, &first);
    note(&root, &repo, now + 20_000, &first, &second);
    note(&root, &repo, now + 90_000, &second, &later);
    let run = run(&root, now, now + 60_000).unwrap();
    assert_eq!(paths(&run.files), ["b.txt", "new.txt"]);
    assert_eq!((run.files[1].added, run.files[1].removed), (2, 0));
    assert_eq!(run.before, ["a.txt"]);
}

#[test]
fn a_run_lpm_kept_no_copy_of_says_nothing() {
    let (_d, root, repo) = repo_dir();
    let now = crate::status::now_millis();
    let start = snapshot(&root, &repo, None).unwrap();
    note(&root, &repo, now - 120_000, &start, &start);
    assert!(run(&root, now, now + 60_000).is_none());
}
