use super::*;
use crate::agent_checkpoint_git::snapshot;
use crate::agent_checkpoint_restore::plan;
use crate::agent_checkpoint_restore::tests::{read, setup, turn, write};
use crate::agent_checkpoint_store::tests::turn as record;
use crate::agent_checkpoint_undo::undo;

#[test]
fn only_an_open_turn_whose_terminal_is_gone_is_lost() {
    let mut kept = record("t1", "claude/a", 10_000);
    kept.pane = "pane-kept".into();
    let mut ended = record("t2", "claude/b", 20_000);
    ended.end = Some(ended.start.clone());
    let mut copy = record("t3", "claude/b", 30_000);
    copy.safety = true;
    let cut = record("t4", "claude/b", 40_000);
    let still_there = HashSet::from(["pane-kept".to_string()]);
    let lost = open_without(&[kept, ended, copy, cut.clone()], &still_there);
    assert_eq!(lost, vec![cut]);
}

#[test]
fn a_turn_cut_off_by_a_restart_doesnt_take_in_what_was_changed_since() {
    let (_d, root, repo) = setup();
    let start = snapshot(&root, &repo, None).unwrap();
    write(&root, "a.txt", "by the turn\n");
    let id = turn(&root, &repo, 60_000, start, None);
    end(&store::find(&id).unwrap(), &mut HashMap::new()).unwrap();
    write(&root, "b.txt", "by hand since\n");

    let ended = store::find(&id).unwrap();
    assert!(ended.stopped && ended.ended.is_some());
    assert_eq!(ended.files, Some(1));
    let asked = plan(&id, &[]).unwrap();
    assert_eq!((asked.files, asked.applies), (1, true));
    undo("pane", &id, false).unwrap();
    assert_eq!(read(&root, "a.txt").as_deref(), Some("a\n"));
    assert_eq!(read(&root, "b.txt").as_deref(), Some("by hand since\n"));
}
