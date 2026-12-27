use super::*;
use crate::agent_checkpoint_git::snapshot;
use crate::agent_checkpoint_restore as whole;
use crate::agent_checkpoint_restore::tests::{read, setup, turn, undone, write};

const LINES: &str = "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12\n";

fn taken(id: &str) -> Vec<String> {
    let turn = store::find(id).unwrap();
    turn.taken_back.into_iter().map(|t| t.path).collect()
}

#[test]
fn takes_back_the_turns_lines_in_that_file_alone() {
    let (_d, root, repo) = setup();
    write(&root, "a.txt", LINES);
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", &LINES.replace("2\n3", "two\n3"));
    write(&root, "b.txt", "b by the turn\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));
    let since = LINES.replace("11\n", "eleven\n");
    write(&root, "a.txt", &since.replace("2\n3", "two\n3"));

    let path = format!("{root}/a.txt");
    let plan = plan(&id, &path).unwrap();
    assert_eq!((plan.files, plan.applies), (1, true));
    assert_eq!(plan.list[0].path, "a.txt");
    let done = undo("pane", &id, &path).unwrap();
    assert_eq!(read(&root, "a.txt").unwrap(), since);
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b by the turn\n"));
    assert_eq!(taken(&id), vec![path.clone()]);
    assert!(!undone(&id));
    assert_eq!(undo("pane", &id, "a.txt").unwrap_err(), ALREADY);

    write(&root, "b.txt", "b by hand\n");
    whole::undo("pane", &done.undo.unwrap(), true).unwrap();
    assert_eq!(
        read(&root, "a.txt").unwrap(),
        since.replace("2\n3", "two\n3")
    );
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b by hand\n"));
    assert!(taken(&id).is_empty());
}

#[test]
fn a_file_changed_again_since_is_left_with_a_reason() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));
    write(&root, "a.txt", "by hand\n");

    assert_eq!(plan(&id, "a.txt").unwrap_err(), CHANGED_SINCE);
    assert_eq!(undo("pane", &id, "a.txt").unwrap_err(), CHANGED_SINCE);
    assert_eq!(read(&root, "a.txt").as_deref(), Some("by hand\n"));
    assert!(taken(&id).is_empty());
}

#[test]
fn the_turns_own_undo_covers_the_other_files() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    write(&root, "b.txt", "by the turn\n");
    write(&root, "made.txt", "made\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));

    undo("pane", &id, "a.txt").unwrap();
    write(&root, "a.txt", "by hand since\n");
    let plan = whole::plan(&id, &[]).unwrap();
    assert_eq!((plan.applies, plan.files), (true, 2));
    whole::undo("pane", &id, false).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("by hand since\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b\n"));
    assert_eq!(read(&root, "made.txt"), None);
}

#[test]
fn undoing_its_last_file_leaves_no_turn_to_undo_until_it_is_brought_back() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    write(&root, "made.txt", "made\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));

    undo("pane", &id, "a.txt").unwrap();
    let done = undo("pane", &id, "made.txt").unwrap();
    assert_eq!(read(&root, "made.txt"), None);
    assert!(undone(&id));
    whole::undo("pane", &done.undo.unwrap(), true).unwrap();
    assert_eq!(read(&root, "made.txt").as_deref(), Some("made\n"));
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert!(!undone(&id));
    assert_eq!(taken(&id), vec!["a.txt"]);
}

#[test]
fn a_file_the_copies_dont_hold_says_so() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));
    assert_eq!(plan(&id, "/elsewhere/a.txt").unwrap_err(), NOT_HELD);
    assert_eq!(plan(&id, "b.txt").unwrap_err(), NOT_HELD);
    assert_eq!(undo("pane", &id, "b.txt").unwrap_err(), NOT_HELD);
    assert_eq!(plan("no-such-turn", "a.txt").unwrap_err(), GONE);
}
