use super::*;
use crate::agent_checkpoint_store::tests::turn;
use crate::agent_conversation::ToolCall;

fn said(at: i64) -> Item {
    tool(What::Think, "", at)
}

fn tool(what: What, path: &str, at: i64) -> Item {
    Item {
        id: format!("t{at}"),
        at: Some(at),
        body: Body::Tool(ToolCall::file(what, "Edited", path)),
    }
}

fn owned(paths: &[&str]) -> Vec<String> {
    paths.iter().map(|p| p.to_string()).collect()
}

#[test]
fn a_turn_that_only_read_and_thought_did_nothing() {
    let items = [
        tool(What::Edit, "/repo/a.txt", 5_000),
        tool(What::Read, "/repo/b.txt", 11_000),
        said(12_000),
        tool(What::Edit, "/repo/c.txt", 30_000),
    ];
    assert_eq!(did(&items, 10_000, 20_000), Some(Did::default()));
}

#[test]
fn a_command_or_an_edit_is_something_done() {
    let ran = [tool(What::Run, "", 11_000)];
    let ran = did(&ran, 10_000, 20_000).unwrap();
    assert!(ran.acted && ran.edited.is_empty());
    let edited = [tool(What::Edit, "/repo/a.txt", 11_000)];
    let edited = did(&edited, 10_000, 20_000).unwrap();
    assert!(edited.acted);
    assert_eq!(edited.edited, owned(&["/repo/a.txt"]));
}

#[test]
fn a_transcript_with_nothing_of_the_turn_says_nothing_of_it() {
    assert_eq!(did(&[], 10_000, 20_000), None);
    assert_eq!(did(&[said(50_000)], 10_000, 20_000), None);
    let long: Vec<Item> = (15_000..).take(LOOK_BACK).map(said).collect();
    assert_eq!(did(&long, 10_000, 20_000), None);
}

#[test]
fn only_what_another_agent_alone_edited_is_not_the_turns() {
    let files = owned(&["both.txt", "mine.txt", "sub/theirs.txt", "unsaid.txt"]);
    let own = owned(&["/repo/mine.txt", "both.txt"]);
    let theirs = owned(&["/repo/both.txt", "/repo/sub/theirs.txt", "/elsewhere/x.txt"]);
    let turn = turn("t1", "claude/s", 10_000);
    assert_eq!(
        others_alone(&turn, &files, &own, theirs.into_iter()),
        owned(&["sub/theirs.txt"])
    );
}
