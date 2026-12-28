use super::*;
use crate::agent_checkpoint::keep;
use crate::agent_checkpoint_git::{repo as repo_at, snapshot, Snap};
use crate::git::{git_out, git_out_env};
use crate::gitworkstate::LPM_IDENTITY;
use crate::status::now_millis;
use std::path::Path;

pub(crate) fn setup() -> (tempfile::TempDir, String, Repo) {
    let dir = tempfile::tempdir().unwrap();
    let root = std::fs::canonicalize(dir.path()).unwrap().join("work");
    let root = root.to_string_lossy().replace('\\', "/");
    std::fs::create_dir(&root).unwrap();
    git_out(&root, &["init", "-q", "-b", "main"]).unwrap();
    git_out(&root, &["config", "core.autocrlf", "false"]).unwrap();
    write(&root, "a.txt", "a\n");
    write(&root, "b.txt", "b\n");
    git_out(&root, &["add", "-A"]).unwrap();
    git_out_env(&root, &["commit", "-q", "-m", "init"], &LPM_IDENTITY).unwrap();
    let repo = repo_at(&root).unwrap();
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

pub(crate) fn turn(root: &str, repo: &Repo, ago: i64, start: Snap, end: Option<Snap>) -> String {
    let at = now_millis() - ago;
    let id = store::next_id(at);
    keep(Record {
        id: id.clone(),
        session: "codex/restore-tests".into(),
        key: format!("codex_{root}"),
        pane: format!("pane-{root}"),
        project: "proj".into(),
        dir: root.to_string(),
        top: repo.top.clone(),
        at,
        taken: at,
        start,
        end,
        ended: None,
        files: Some(1),
        theirs: Vec::new(),
        taken_back: Vec::new(),
        stopped: false,
        queued: false,
        undone: false,
        safety: false,
        undid: Vec::new(),
        undid_files: Vec::new(),
    });
    id
}

pub(crate) fn undone(id: &str) -> bool {
    store::find(id).unwrap().undone
}

pub(crate) fn change_turn(id: &str, f: impl FnOnce(&mut Record)) {
    store::change(|records| f(records.iter_mut().find(|r| r.id == id).unwrap()));
}

fn named(plan: &UndoPlan) -> Vec<&str> {
    plan.list.iter().map(|file| file.path.as_str()).collect()
}

#[test]
fn undoing_a_turn_takes_back_its_changes_alone_and_undo_brings_them_back() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "a by the turn\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));
    write(&root, "b.txt", "b by someone else\n");

    let plan = plan(&id, &[]).unwrap();
    assert_eq!(
        plan,
        UndoPlan {
            files: 1,
            list: vec![Changed {
                path: "a.txt".into(),
                added: 1,
                removed: 1,
                ..Changed::default()
            }],
            applies: true,
            covered: true,
            ..UndoPlan::default()
        }
    );
    let done = undo("pane", &id, false).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b by someone else\n"));
    assert!(undone(&id));

    assert_eq!(undo("pane", &done.undo.unwrap(), true).unwrap().undo, None);
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a by the turn\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b by someone else\n"));
    assert!(!undone(&id));
}

#[test]
fn a_turn_changed_again_since_only_rewinds_whole() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "first turn\n");
    write(&root, "made.txt", "made\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let first = turn(&root, &repo, 60_000, start, Some(end.clone()));
    write(&root, "a.txt", "second turn\n");
    let end2 = snapshot(&root, &repo, Some(&end)).unwrap();
    let second = turn(&root, &repo, 30_000, end, Some(end2));

    let plan = plan(&first, &[]).unwrap();
    assert!(!plan.applies);
    assert_eq!(plan.later, 1);
    assert_eq!(named(&plan), vec!["a.txt", "made.txt"]);
    assert!(plan.list[1].created);
    assert_eq!(undo("pane", &first, false).unwrap_err(), CHANGED_SINCE);
    assert_eq!(read(&root, "a.txt").as_deref(), Some("second turn\n"));

    undo("pane", &first, true).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(read(&root, "made.txt"), None);
    assert!(undone(&first) && undone(&second));
}

#[test]
fn a_rewind_names_what_later_turns_changed_too() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "first turn\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let first = turn(&root, &repo, 60_000, start, Some(end.clone()));
    write(&root, "a.txt", "second turn\n");
    for n in 0..8 {
        write(&root, &format!("later-{n}.txt"), "later\n");
    }
    let end2 = snapshot(&root, &repo, Some(&end)).unwrap();
    turn(&root, &repo, 30_000, end, Some(end2));

    let plan = plan(&first, &[]).unwrap();
    assert!(!plan.applies);
    assert_eq!(plan.files, 9);
    assert_eq!(plan.list.len(), NAMED);
    assert_eq!(plan.list[1].path, "later-0.txt");
    undo("pane", &first, true).unwrap();
    assert_eq!(read(&root, "later-7.txt"), None);
}

#[test]
fn a_turn_with_no_end_saved_ends_where_the_next_one_started() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    let next = snapshot(&root, &repo, Some(&start)).unwrap();
    let first = turn(&root, &repo, 60_000, start, None);
    turn(&root, &repo, 30_000, next, None);
    write(&root, "b.txt", "by the next turn\n");

    assert!(plan(&first, &[]).unwrap().applies);
    undo("pane", &first, false).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("by the next turn\n"));
}

#[test]
fn commits_since_the_turn_and_uncovered_paths_are_said() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));
    git_out_env(
        &root,
        &["commit", "-q", "-am", "agent commit"],
        &LPM_IDENTITY,
    )
    .unwrap();
    let outside = vec!["/elsewhere/notes.md".to_string()];
    let plan = plan(&id, &outside).unwrap();
    assert!(plan.head_moved);
    assert!(!plan.covered);
    assert_eq!(plan.uncovered, ["notes.md"]);
}

#[test]
fn a_turn_already_undone_is_refused_instead_of_undone_again() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));
    undo("pane", &id, false).unwrap();
    write(&root, "a.txt", "by hand since\n");

    assert_eq!(plan(&id, &[]).unwrap_err(), ALREADY);
    assert_eq!(undo("pane", &id, false).unwrap_err(), ALREADY);
    assert_eq!(undo("pane", &id, true).unwrap_err(), ALREADY);
    assert_eq!(read(&root, "a.txt").as_deref(), Some("by hand since\n"));
}

#[test]
fn a_file_already_back_is_left_out_of_what_goes_back() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    write(&root, "b.txt", "by the turn\n");
    write(&root, "made.txt", "made\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));
    write(&root, "a.txt", "a\n");
    std::fs::remove_file(Path::new(&root).join("made.txt")).unwrap();

    let asked = plan(&id, &[]).unwrap();
    assert!(asked.applies);
    assert_eq!(named(&asked), vec!["b.txt"]);
    undo("pane", &id, false).unwrap();
    assert_eq!(read(&root, "b.txt").as_deref(), Some("b\n"));

    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the next turn\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 30_000, start, Some(end));
    write(&root, "a.txt", "a\n");
    assert_eq!(plan(&id, &[]).unwrap_err(), ALREADY);
    assert_eq!(undo("pane", &id, false).unwrap_err(), ALREADY);
}

#[test]
fn a_chat_that_goes_on_in_another_tab_is_not_another_agent() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end.clone()));
    let resumed = turn(&root, &repo, 30_000, end.clone(), Some(end.clone()));
    change_turn(&resumed, |r| r.pane = "pane-new".into());
    assert!(!plan(&id, &[]).unwrap().others);
    let beside = turn(&root, &repo, 20_000, end.clone(), Some(end));
    change_turn(&beside, |r| {
        r.pane = "pane-beside".into();
        r.session = "codex/beside".into();
    });
    assert!(plan(&id, &[]).unwrap().others);
}

#[test]
fn a_checkpoint_lpm_no_longer_keeps_says_so() {
    assert_eq!(plan("no-such-turn", &[]).unwrap_err(), GONE);
    assert_eq!(undo("pane", "no-such-turn", false).unwrap_err(), GONE);
}

#[test]
fn undoing_a_turn_leaves_what_an_agent_beside_it_edited() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    write(&root, "b.txt", "by the agent beside it\n");
    write(&root, "made [x].txt", "made beside it\n");
    let end = snapshot(&root, &repo, Some(&start)).unwrap();
    let id = turn(&root, &repo, 60_000, start, Some(end));
    change_turn(&id, |r| {
        r.theirs = vec!["b.txt".into(), "made [x].txt".into()]
    });

    let plan = plan(&id, &[]).unwrap();
    assert!(plan.applies && plan.others);
    assert_eq!(plan.files, 1);
    assert_eq!(named(&plan), vec!["a.txt"]);
    undo("pane", &id, false).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(
        read(&root, "b.txt").as_deref(),
        Some("by the agent beside it\n")
    );
    assert_eq!(
        read(&root, "made [x].txt").as_deref(),
        Some("made beside it\n")
    );
}
