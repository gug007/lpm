use super::*;
use crate::agent_checkpoint_git::snapshot;
use crate::agent_checkpoint_restore::plan as turn_plan;
use crate::agent_checkpoint_restore::tests::{read, setup, turn, undone, write};
use crate::agent_checkpoint_undo as whole;

const LINES: &str = "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12\n";

fn taken(id: &str) -> Vec<String> {
    let turn = store::find(id).unwrap();
    let paths = turn.taken_back.into_iter().map(|t| t.path);
    paths.filter(|path| !path.is_empty()).collect()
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
    let plan = turn_plan(&id, &[]).unwrap();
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

#[test]
fn a_file_already_back_says_so() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    write(&root, "b.txt", "by the turn\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));
    write(&root, "a.txt", "a\n");
    assert_eq!(plan(&id, "a.txt").unwrap_err(), ALREADY);
    assert_eq!(undo("pane", &id, "a.txt").unwrap_err(), ALREADY);
    whole::undo("pane", &id, false).unwrap();
    assert_eq!(plan(&id, "b.txt").unwrap_err(), ALREADY);
}

#[test]
fn a_renamed_file_gets_its_old_name_back() {
    let (_d, root, repo) = setup();
    write(&root, "cart.py", LINES);
    let start = snapshot(&root, &repo, None).unwrap();
    std::fs::remove_file(std::path::Path::new(&root).join("cart.py")).unwrap();
    write(&root, "basket.py", &LINES.replace("2\n3", "two\n3"));
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));

    let asked = plan(&id, "basket.py").unwrap();
    assert_eq!(asked.files, 1);
    assert_eq!(asked.list[0].path, "basket.py");
    assert_eq!(asked.list[0].from.as_deref(), Some("cart.py"));
    let done = undo("pane", &id, "basket.py").unwrap();
    assert_eq!(read(&root, "basket.py"), None);
    assert_eq!(read(&root, "cart.py").as_deref(), Some(LINES));
    assert!(undone(&id));
    assert_eq!(taken(&id), ["basket.py"]);

    whole::undo("pane", &done.undo.unwrap(), true).unwrap();
    assert_eq!(read(&root, "cart.py"), None);
    assert!(read(&root, "basket.py").unwrap().contains("two\n"));
    assert!(!undone(&id) && taken(&id).is_empty());
}

#[test]
fn a_file_the_turn_moved_away_comes_back_alone() {
    let (_d, root, repo) = setup();
    write(&root, "cart.py", LINES);
    let start = snapshot(&root, &repo, None).unwrap();
    std::fs::remove_file(std::path::Path::new(&root).join("cart.py")).unwrap();
    write(&root, "basket.py", LINES);
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));

    let asked = plan(&id, "cart.py").unwrap();
    assert_eq!(
        (asked.list[0].path.as_str(), &asked.list[0].from),
        ("cart.py", &None)
    );
    undo("pane", &id, "cart.py").unwrap();
    assert_eq!(read(&root, "cart.py").as_deref(), Some(LINES));
    assert_eq!(read(&root, "basket.py").as_deref(), Some(LINES));
    undo("pane", &id, "basket.py").unwrap();
    assert_eq!(read(&root, "basket.py"), None);
    assert_eq!(read(&root, "cart.py").as_deref(), Some(LINES));
    assert!(undone(&id));
}

#[cfg(unix)]
#[test]
fn a_file_edited_through_a_link_goes_back_where_the_link_leads() {
    let (_d, root, repo) = setup();
    write(&root, "AGENTS.md", "rules\n");
    write(&root, "docs/guide.md", "guide\n");
    let link = |to: &str, name: &str| {
        std::os::unix::fs::symlink(to, std::path::Path::new(&root).join(name)).unwrap()
    };
    link("AGENTS.md", "CLAUDE.md");
    link("docs", "linked");
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "CLAUDE.md", "new rules\n");
    write(&root, "linked/guide.md", "new guide\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));

    let claude = format!("{root}/CLAUDE.md");
    assert_eq!(plan(&id, &claude).unwrap().list[0].path, "AGENTS.md");
    undo("pane", &id, &claude).unwrap();
    assert_eq!(read(&root, "AGENTS.md").as_deref(), Some("rules\n"));
    assert_eq!(taken(&id), [claude.clone()]);
    assert_eq!(plan(&id, &claude).unwrap_err(), ALREADY);
    undo("pane", &id, "linked/guide.md").unwrap();
    assert_eq!(read(&root, "docs/guide.md").as_deref(), Some("guide\n"));
    assert!(undone(&id));
}
