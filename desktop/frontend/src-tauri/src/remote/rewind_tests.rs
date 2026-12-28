use super::*;
use std::cell::RefCell;

fn went(undo: &str) -> Result<Undone, String> {
    Ok(Undone {
        undo: Some(undo.into()),
    })
}

fn asked(whole: Option<bool>, back: impl Fn(bool) -> Result<Undone, String>) -> (Value, Vec<bool>) {
    let ways = RefCell::new(Vec::new());
    let reply = files_back(whole, |whole| {
        ways.borrow_mut().push(whole);
        back(whole)
    });
    (reply, ways.into_inner())
}

fn only_whole(whole: bool) -> Result<Undone, String> {
    if whole {
        went("c1")
    } else {
        Err(checkpoints::CHANGED_SINCE.into())
    }
}

/// The phones wait 90s, 110s with a turn to stop (AppModel+Rewind.swift,
/// ConversationStore.kt), and the files go back after this.
#[test]
fn a_rewind_is_over_while_the_phone_still_waits() {
    let last_row = MOVES + SHOWS;
    let slowest = EMPTIES + SHOWS + WALKS + last_row + RESTORES;
    assert!(slowest <= Duration::from_secs(70));
    assert!(STOPS <= Duration::from_secs(20));
    assert!(
        MOVES >= Duration::from_secs(3),
        "a busy computer draws late"
    );
    assert!(WALKS >= (POLL + Duration::from_millis(10)) * MAX_ROWS as u32);
}

#[test]
fn the_files_go_back_the_way_the_phones_question_said() {
    let (reply, ways) = asked(Some(false), |_| went("c1"));
    assert_eq!(reply, json!({ "ok": true, "undo": "c1" }));
    assert_eq!(ways, vec![false]);
    let (reply, ways) = asked(Some(true), |_| went("c1"));
    assert_eq!(reply, json!({ "ok": true, "undo": "c1" }));
    assert_eq!(ways, vec![true]);
}

#[test]
fn files_that_stay_put_are_told_apart_from_a_rewind_that_failed() {
    let (reply, ways) = asked(Some(false), only_whole);
    assert_eq!(reply["ok"], true);
    assert_eq!(
        reply["filesError"],
        format!(
            "Claude went back, but lpm couldn't put the files back. {}",
            checkpoints::CHANGED_SINCE
        )
    );
    assert_eq!(ways, vec![false], "never every file unasked");
}

#[test]
fn an_older_phone_gets_every_file_back_only_when_it_has_to() {
    assert_eq!(asked(None, |_| went("c1")).1, vec![false]);
    let (reply, ways) = asked(None, only_whole);
    assert_eq!(reply, json!({ "ok": true, "undo": "c1" }));
    assert_eq!(ways, vec![false, true]);
    let (reply, _) = asked(None, |_| Err("No.".into()));
    assert_eq!(reply["ok"], false);
    assert_eq!(
        reply["error"],
        "Claude went back, but lpm couldn't put the files back. No."
    );
}
