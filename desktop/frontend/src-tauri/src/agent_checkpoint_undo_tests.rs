use super::*;
use crate::agent_checkpoint_file as files;
use crate::agent_checkpoint_git::snapshot;
use crate::agent_checkpoint_restore::tests::{change_turn, read, setup, turn, undone, write};
use crate::agent_checkpoint_restore::{plan, rewind_plan};
use std::path::Path;

fn taken(id: &str) -> Vec<String> {
    let turn = store::find(id).unwrap();
    turn.taken_back.into_iter().map(|t| t.file).collect()
}

/// A turn of its own that writes `changes`.
fn turn_writing(root: &str, repo: &Repo, ago: i64, changes: &[(&str, &str)]) -> String {
    let start = snapshot(root, repo, None).unwrap();
    for (file, body) in changes {
        write(root, file, body);
    }
    let end = snapshot(root, repo, Some(&start)).unwrap();
    turn(root, repo, ago, start, Some(end))
}

/// The same by an agent in another tab.
fn beside(root: &str, repo: &Repo, ago: i64, changes: &[(&str, &str)]) -> String {
    let id = turn_writing(root, repo, ago, changes);
    change_turn(&id, |r| {
        r.pane = "pane-beside".into();
        r.key = "codex_beside".into();
        r.session = "codex/beside".into();
    });
    id
}

#[test]
fn undoing_an_undo_keeps_what_was_changed_since() {
    let (_d, root, repo) = setup();
    let id = turn_writing(&root, &repo, 60_000, &[("a.txt", "by the turn\n")]);
    let undo_it = undo("pane", &id, false).unwrap().undo.unwrap();
    assert_eq!(taken(&id), ["a.txt"]);
    write(&root, "b.txt", "by hand since\n");
    write(&root, "new.txt", "new since\n");

    undo("pane", &undo_it, true).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("by the turn\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("by hand since\n"));
    assert_eq!(read(&root, "new.txt").as_deref(), Some("new since\n"));
    assert!(!undone(&id) && taken(&id).is_empty());
    assert!(plan(&id, &[]).unwrap().applies, "it can be undone again");
}

#[test]
fn undoing_a_rewind_of_every_file_keeps_what_was_changed_since() {
    let (_d, root, repo) = setup();
    let first = turn_writing(&root, &repo, 60_000, &[("a.txt", "first\n")]);
    let second = beside(
        &root,
        &repo,
        30_000,
        &[("a.txt", "second\n"), ("c.txt", "c\n")],
    );
    let undo_it = undo("pane", &first, true).unwrap().undo.unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(taken(&second), ["a.txt", "c.txt"]);
    write(&root, "b.txt", "by hand since\n");
    write(&root, "new.txt", "new since\n");

    undo("pane", &undo_it, true).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("second\n"));
    assert_eq!(read(&root, "c.txt").as_deref(), Some("c\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("by hand since\n"));
    assert_eq!(read(&root, "new.txt").as_deref(), Some("new since\n"));
    assert!(!undone(&first) && !undone(&second));
    assert!(taken(&first).is_empty() && taken(&second).is_empty());
}

#[test]
fn an_undo_that_cant_be_undone_says_so_and_changes_nothing() {
    let (_d, root, repo) = setup();
    let changes = [("a.txt", "by the turn\n"), ("b.txt", "by the turn\n")];
    let id = turn_writing(&root, &repo, 60_000, &changes);
    let undo_it = undo("pane", &id, false).unwrap().undo.unwrap();
    write(&root, "a.txt", "by hand since\n");

    assert_eq!(undo("pane", &undo_it, true).unwrap_err(), BACK_CHANGED);
    assert_eq!(read(&root, "a.txt").as_deref(), Some("by hand since\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b\n"));
    assert!(undone(&id));
}

#[test]
fn an_older_files_undo_brings_only_that_file_back_after_the_turn_went_too() {
    let (_d, root, repo) = setup();
    let changes = [("a.txt", "by the turn\n"), ("b.txt", "by the turn\n")];
    let id = turn_writing(&root, &repo, 60_000, &changes);
    let of_file = files::undo("pane", &id, "a.txt").unwrap().undo.unwrap();
    let of_turn = undo("pane", &id, false).unwrap().undo.unwrap();
    assert!(undone(&id));
    write(&root, "new.txt", "new since\n");

    undo("pane", &of_file, true).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("by the turn\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b\n"));
    assert_eq!(read(&root, "new.txt").as_deref(), Some("new since\n"));
    assert!(!undone(&id));
    assert_eq!(taken(&id), ["b.txt"]);

    undo("pane", &of_turn, true).unwrap();
    assert_eq!(read(&root, "b.txt").as_deref(), Some("by the turn\n"));
    assert!(taken(&id).is_empty());
}

#[test]
fn a_rewind_takes_back_its_own_chats_turns_and_no_one_elses() {
    let (_d, root, repo) = setup();
    let first = turn_writing(&root, &repo, 60_000, &[("a.txt", "first\n")]);
    let theirs = beside(&root, &repo, 50_000, &[("b.txt", "by another agent\n")]);
    let changes = [("a.txt", "second\n"), ("made.txt", "made\n")];
    let second = turn_writing(&root, &repo, 40_000, &changes);
    change_turn(&second, |r| r.pane = "pane-resumed".into());
    write(&root, "hand.txt", "by hand\n");

    let asked = rewind_plan(&first, &[format!("{root}/a.txt")]).unwrap();
    assert!(asked.applies && asked.others && asked.since);
    assert_eq!(asked.files, 2);
    let undo_it = rewind("pane", &first, false, &[]).unwrap().undo.unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(read(&root, "made.txt"), None);
    assert_eq!(read(&root, "b.txt").as_deref(), Some("by another agent\n"));
    assert_eq!(read(&root, "hand.txt").as_deref(), Some("by hand\n"));
    assert!(undone(&first) && undone(&second) && !undone(&theirs));

    undo("pane", &undo_it, true).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("second\n"));
    assert_eq!(read(&root, "made.txt").as_deref(), Some("made\n"));
    assert!(!undone(&first) && !undone(&second));
}

#[test]
fn a_rewind_over_a_file_someone_else_changed_too_counts_every_file() {
    let (_d, root, repo) = setup();
    let first = turn_writing(&root, &repo, 60_000, &[("a.txt", "first\n")]);
    let changes = [("a.txt", "another agent\n"), ("b.txt", "another agent\n")];
    beside(&root, &repo, 50_000, &changes);

    let asked = rewind_plan(&first, &["a.txt".into()]).unwrap();
    assert!(!asked.applies && asked.others);
    assert_eq!(asked.files, 2);
    assert_eq!(
        rewind("pane", &first, false, &[]).unwrap_err(),
        CHANGED_SINCE
    );
    assert_eq!(read(&root, "a.txt").as_deref(), Some("another agent\n"));
    rewind("pane", &first, true, &[]).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b\n"));
}

#[test]
fn a_rewind_over_a_turn_lpm_saved_nothing_of_puts_every_file_back() {
    let (_d, root, repo) = setup();
    let first = turn_writing(&root, &repo, 60_000, &[("a.txt", "first\n")]);
    write(&root, "b.txt", "by a turn with no copy\n");
    let edited = ["a.txt".to_string(), format!("{root}/b.txt")];
    assert!(!rewind_plan(&first, &edited).unwrap().applies);
    assert!(rewind_plan(&first, &edited[..1]).unwrap().applies);
    write(&root, "b.txt", "b\n");
    assert!(rewind_plan(&first, &edited).unwrap().applies);
}

#[test]
fn a_rewind_with_nothing_left_to_put_back_is_no_error() {
    let (_d, root, repo) = setup();
    let first = turn_writing(&root, &repo, 60_000, &[("a.txt", "first\n")]);
    undo("pane", &first, false).unwrap();
    let asked = rewind_plan(&first, &["a.txt".into()]).unwrap();
    assert_eq!((asked.applies, asked.files), (true, 0));
    assert_eq!(rewind("pane", &first, false, &[]).unwrap().undo, None);
    assert_eq!(rewind("pane", &first, true, &[]).unwrap().undo, None);
}

#[test]
fn a_file_the_turn_made_git_ignore_stays() {
    let (_d, root, repo) = setup();
    write(&root, ".env", "KEY=1\n");
    let id = turn_writing(&root, &repo, 60_000, &[(".gitignore", ".env\n")]);

    let asked = plan(&id, &[".gitignore".into()]).unwrap();
    assert_eq!((asked.applies, asked.files), (true, 1));
    assert_eq!(asked.list[0].path, ".gitignore");
    let undo_it = undo("pane", &id, false).unwrap().undo.unwrap();
    assert_eq!(read(&root, ".gitignore"), None);
    assert_eq!(read(&root, ".env").as_deref(), Some("KEY=1\n"));

    undo("pane", &undo_it, true).unwrap();
    assert_eq!(read(&root, ".gitignore").as_deref(), Some(".env\n"));
    assert_eq!(read(&root, ".env").as_deref(), Some("KEY=1\n"));

    rewind("pane", &id, false, &[".gitignore".into()]).unwrap();
    assert_eq!(read(&root, ".gitignore"), None);
    assert_eq!(read(&root, ".env").as_deref(), Some("KEY=1\n"));
}

#[test]
fn a_file_changed_after_git_came_to_ignore_it_goes_back_with_every_file() {
    let (_d, root, repo) = setup();
    write(&root, ".env", "KEY=1\n");
    let id = turn_writing(&root, &repo, 60_000, &[(".gitignore", ".env\n")]);
    write(&root, ".env", "KEY=2\n");

    assert!(!plan(&id, &[]).unwrap().applies);
    assert_eq!(undo("pane", &id, false).unwrap_err(), CHANGED_SINCE);
    assert_eq!(read(&root, ".env").as_deref(), Some("KEY=2\n"));
    let undo_it = undo("pane", &id, true).unwrap().undo.unwrap();
    assert_eq!(read(&root, ".env").as_deref(), Some("KEY=1\n"));
    assert_eq!(read(&root, ".gitignore"), None);
    undo("pane", &undo_it, true).unwrap();
    assert_eq!(read(&root, ".env").as_deref(), Some("KEY=2\n"));
}

#[test]
fn a_saved_file_that_grew_too_big_is_kept_in_the_copy() {
    let (_d, root, repo) = setup();
    write(&root, "app.db", "small\n");
    let id = turn_writing(&root, &repo, 60_000, &[("a.txt", "a by the turn\n")]);
    write(&root, ".gitignore", "*.db\n");
    write(&root, "a.txt", "a since\n");
    let big = "x".repeat(6 << 20);
    write(&root, "app.db", &big);

    let asked = plan(&id, &[]).unwrap();
    let app = asked
        .list
        .iter()
        .find(|file| file.path == "app.db")
        .unwrap();
    assert_eq!((asked.applies, app.deleted), (false, false));
    let undo_it = undo("pane", &id, true).unwrap().undo.unwrap();
    assert_eq!(read(&root, "app.db").as_deref(), Some("small\n"));
    undo("pane", &undo_it, true).unwrap();
    assert!(read(&root, "app.db").unwrap() == big);
}

#[test]
fn a_turn_that_made_a_saved_file_too_big_goes_back_with_every_file() {
    let (_d, root, repo) = setup();
    write(&root, "data.csv", "small\n");
    let big = "x".repeat(6 << 20);
    let id = turn_writing(
        &root,
        &repo,
        60_000,
        &[("data.csv", &big), ("a.txt", "new\n")],
    );
    assert!(!plan(&id, &[]).unwrap().applies);
    undo("pane", &id, true).unwrap();
    assert_eq!(read(&root, "data.csv").as_deref(), Some("small\n"));
}

#[test]
fn a_file_ignored_since_and_left_alone_isnt_named() {
    let (_d, root, repo) = setup();
    write(&root, ".env", "KEY=1\n");
    let id = turn_writing(&root, &repo, 60_000, &[("a.txt", "a by the turn\n")]);
    write(&root, "a.txt", "a since\n");
    write(&root, ".gitignore", ".env\n");

    let asked = plan(&id, &["a.txt".into(), ".env".into()]).unwrap();
    let paths: Vec<&str> = asked.list.iter().map(|file| file.path.as_str()).collect();
    assert_eq!((asked.applies, paths), (false, vec![".gitignore", "a.txt"]));
    assert!(asked.covered);
}

#[test]
fn a_file_whose_name_starts_with_a_space_goes_back() {
    let (_d, root, repo) = setup();
    let id = turn_writing(
        &root,
        &repo,
        60_000,
        &[(" notes.txt", "n\n"), ("a.txt", "new\n")],
    );
    undo("pane", &id, false).unwrap();
    assert_eq!(read(&root, " notes.txt"), None);
}

/// A turn that turned the file `cache` into a folder git ignores, so the file can't be
/// written again, and changed or deleted others beside it.
fn turn_in_the_way(root: &str, repo: &Repo) -> String {
    write(root, ".gitignore", "cache/\n");
    write(root, "cache", "a file\n");
    write(root, "src/gone.txt", "gone\n");
    let start = snapshot(root, repo, None).unwrap();
    for file in ["cache", "src/gone.txt"] {
        std::fs::remove_file(Path::new(root).join(file)).unwrap();
    }
    write(root, "cache/kept.bin", "kept\n");
    write(root, "a.txt", "a by the turn\n");
    write(root, "src/app.txt", "app by the turn\n");
    let end = snapshot(root, repo, Some(&start)).unwrap();
    let id = turn(root, repo, 60_000, start, Some(end));
    write(root, "b.txt", "by hand since\n");
    id
}

#[test]
fn a_write_that_fails_partway_leaves_every_file_as_it_was() {
    let (_d, root, repo) = setup();
    let id = turn_in_the_way(&root, &repo);
    let tries: [&dyn Fn() -> Result<Undone, String>; 3] = [
        &|| undo("pane", &id, false),
        &|| rewind("pane", &id, false, &[]),
        &|| files::undo("pane", &id, "cache"),
    ];
    for attempt in tries {
        let said = attempt().unwrap_err();
        assert!(
            said.starts_with("Some files couldn't be written. "),
            "{said}"
        );
        for (file, body) in [
            ("a.txt", Some("a by the turn\n")),
            ("src/app.txt", Some("app by the turn\n")),
            ("src/gone.txt", None),
            ("b.txt", Some("by hand since\n")),
            ("cache/kept.bin", Some("kept\n")),
        ] {
            assert_eq!(read(&root, file).as_deref(), body, "{file}");
        }
        assert!(!undone(&id) && taken(&id).is_empty());
    }
}

#[test]
fn a_write_that_fails_in_a_folder_of_the_repo_brings_that_folder_back() {
    let (_d, root, repo) = setup();
    let id = turn_in_the_way(&root, &repo);
    change_turn(&id, |r| r.dir = format!("{root}/src"));
    undo("pane", &id, false).unwrap_err();
    assert_eq!(
        read(&root, "src/app.txt").as_deref(),
        Some("app by the turn\n")
    );
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a by the turn\n"));
}

#[cfg(unix)]
#[test]
fn putting_every_file_back_changes_none_when_one_cant_be_written() {
    use std::os::unix::fs::PermissionsExt;
    let (_d, root, repo) = setup();
    write(&root, "locked/c.txt", "c\n");
    let changes = [
        ("a.txt", "a by the turn\n"),
        ("locked/c.txt", "c by the turn\n"),
    ];
    let id = turn_writing(&root, &repo, 60_000, &changes);
    let locked = Path::new(&root).join("locked");
    let mode = |bits| std::fs::set_permissions(&locked, PermissionsExt::from_mode(bits)).unwrap();
    mode(0o555);
    let as_root = std::fs::write(locked.join("probe"), "").is_ok();
    let tried = [
        undo("pane", &id, true).is_err(),
        undo("pane", &id, false).is_err(),
    ];
    mode(0o755);
    if as_root {
        return;
    }
    assert_eq!(tried, [true, true]);
    for (file, body) in changes {
        assert_eq!(read(&root, file).as_deref(), Some(body));
    }
    assert!(!undone(&id));
}
