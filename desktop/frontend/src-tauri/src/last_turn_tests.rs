use super::*;
use crate::agent_checkpoint::keep;
use crate::agent_checkpoint_git::tests::{repo_dir, write};
use crate::agent_checkpoint_git::{snapshot, Repo, Snap};
use crate::status::now_millis;

struct Turn {
    ago: i64,
    pane: &'static str,
    start: Snap,
    end: Option<Snap>,
    files: Option<u32>,
}

fn note(root: &str, repo: &Repo, turn: Turn) {
    let at = now_millis() - turn.ago;
    keep(Record {
        id: store::next_id(at),
        session: String::new(),
        key: format!("claude_code_{}_{root}", turn.pane),
        pane: format!("{}-{root}", turn.pane),
        project: "proj".into(),
        dir: root.to_string(),
        top: repo.top.clone(),
        at,
        taken: at,
        start: turn.start,
        end: turn.end,
        ended: None,
        files: turn.files,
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

fn names(turn: &LastTurn) -> Vec<(&str, &str)> {
    turn.files
        .iter()
        .map(|f| (f.path.as_str(), f.status.as_str()))
        .collect()
}

fn idle(_: &Record) -> bool {
    false
}

#[test]
fn the_last_turn_is_what_it_changed_and_not_what_came_before_or_after() {
    let (_d, root, repo) = repo_dir();
    write(&root, "a.txt", "a by an earlier turn\n");
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "b.txt", "b by the turn\n");
    write(&root, "new.txt", "new\n");
    let end = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a by hand, later\n");
    note(
        &root,
        &repo,
        Turn {
            ago: 60_000,
            pane: "one",
            start: start.clone(),
            end: Some(end.clone()),
            files: Some(2),
        },
    );
    note(
        &root,
        &repo,
        Turn {
            ago: 30_000,
            pane: "one",
            start: end.clone(),
            end: Some(end.clone()),
            files: Some(0),
        },
    );

    let turn = last(&root, idle).unwrap().unwrap();
    assert_eq!(names(&turn), [("b.txt", "modified"), ("new.txt", "added")]);
    assert_eq!((turn.base, turn.head), (start.commit, end.commit));
    assert!(!turn.running);
}

#[test]
fn files_another_agent_changed_during_the_turn_are_not_its_own() {
    let (_d, root, repo) = repo_dir();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a by the turn\n");
    write(&root, "sub/c.txt", "c by another agent\n");
    let end = snapshot(&root, &repo, None).unwrap();
    note(
        &root,
        &repo,
        Turn {
            ago: 60_000,
            pane: "one",
            start,
            end: Some(end),
            files: Some(1),
        },
    );
    store::change(|records| {
        let turn = records.iter_mut().find(|r| r.dir == root).unwrap();
        turn.theirs = vec!["sub/c.txt".into()];
    });

    let turn = last(&root, idle).unwrap().unwrap();
    assert_eq!(names(&turn), [("a.txt", "modified")]);
}

#[test]
fn a_turn_still_going_is_read_as_the_files_are_once_it_has_changed_one() {
    let (_d, root, repo) = repo_dir();
    let first = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a by the first\n");
    let second = snapshot(&root, &repo, None).unwrap();
    note(
        &root,
        &repo,
        Turn {
            ago: 60_000,
            pane: "one",
            start: first,
            end: Some(second.clone()),
            files: Some(1),
        },
    );
    note(
        &root,
        &repo,
        Turn {
            ago: 10_000,
            pane: "one",
            start: second.clone(),
            end: None,
            files: None,
        },
    );

    let before = last(&root, |_| true).unwrap().unwrap();
    assert_eq!(names(&before), [("a.txt", "modified")]);
    assert!(!before.running);

    write(&root, "sub/c.txt", "c\n");
    let turn = last(&root, |_| true).unwrap().unwrap();
    assert_eq!(names(&turn), [("sub/c.txt", "added")]);
    assert!(turn.running);
    assert_eq!(turn.base, second.commit);
    let diffs = crate::git::git_file_diffs(
        root.clone(),
        vec![serde_json::from_value(serde_json::json!({ "path": "sub/c.txt" })).unwrap()],
        "base".into(),
        turn.base,
        Some(turn.head),
    )
    .unwrap();
    assert_eq!(
        serde_json::to_value(&diffs["sub/c.txt"]).unwrap()["modified"],
        "c\n"
    );
}

#[test]
fn a_turn_lpm_quit_during_ends_where_the_next_one_starts() {
    let (_d, root, repo) = repo_dir();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a by the turn\n");
    let next = snapshot(&root, &repo, None).unwrap();
    note(
        &root,
        &repo,
        Turn {
            ago: 60_000,
            pane: "one",
            start,
            end: None,
            files: None,
        },
    );
    note(
        &root,
        &repo,
        Turn {
            ago: 30_000,
            pane: "two",
            start: next.clone(),
            end: Some(next.clone()),
            files: Some(0),
        },
    );
    write(&root, "b.txt", "b by hand\n");

    let turn = last(&root, idle).unwrap().unwrap();
    assert_eq!(names(&turn), [("a.txt", "modified")]);
    assert_eq!(turn.head, next.commit);
}

#[test]
fn a_folder_no_agent_worked_in_or_outside_git_has_none() {
    let (_d, root, _repo) = repo_dir();
    assert!(last(&root, idle).unwrap().is_none());
    let outside = tempfile::tempdir().unwrap();
    assert!(last(&outside.path().to_string_lossy(), idle)
        .unwrap()
        .is_none());
}
