use super::*;

const COLS: usize = 100;
const HELD: &str = "  Send or clear your message to answer · ctrl+s to stash";

fn rows(asked: &str, mark: &str, below: &[&str]) -> Vec<String> {
    let rule = "─".repeat(COLS);
    let asked = asked.replace("RULE", &rule).replace("MARK", mark);
    asked
        .lines()
        .map(str::to_string)
        .chain(below.iter().map(|line| line.replace("RULE", &rule)))
        .collect()
}

const ASK: &str = "❯ ask me the color\nRULE\n  Ask · Color\n\n  Which color should the button be?\n\n  MARK 1. Red\n       Warm\n    2. Blue\n       Calm\n    3. Type something else\n";
const PERMISSION: &str =
    "RULE\n Bash command\n Make a note\n Do you want to proceed?\n MARK 1. Yes\n   2. No\n";
const BOX: [&str; 4] = ["RULE", "❯ half a thought", "RULE", "  ⏵⏵ accept edits on"];

fn held(asked: &str) -> Vec<String> {
    rows(asked, " ", &[&[HELD], &BOX[..]].concat())
}

#[test]
fn a_question_over_a_box_with_text_is_the_one_it_becomes() {
    let hints = [
        (ASK, "  ↑/↓ to navigate · enter to select · esc to cancel"),
        (PERMISSION, " Esc to cancel · Tab to amend"),
    ];
    for (asked, hint) in hints {
        let shown = parse(&held(asked), COLS).unwrap();
        let now = parse(&rows(asked, "❯", &[hint]), COLS).unwrap();
        assert_eq!(shown.question, now.question);
        assert_eq!(fingerprint(&shown), fingerprint(&now));
        assert!(still_answers(&now, &fingerprint(&shown), Some("1")));
    }
}

#[test]
fn the_text_in_the_way_is_told_by_the_hint_over_the_box() {
    assert_eq!(above_draft(&held(ASK)).unwrap().len(), ASK.lines().count());
    let wrapped = ["  Send or clear your message to", "  answer · ctrl+s to stash"];
    assert!(above_draft(&rows(ASK, " ", &[&wrapped[..], &BOX[..]].concat())).is_some());
    assert!(above_draft(&rows(ASK, "❯", &["  ↑/↓ to navigate"])).is_none());
    let quoted = [HELD, "", "✻ Worked for 2s", "RULE", "❯", "RULE"];
    assert!(above_draft(&rows("⏺ It says:", "", &quoted)).is_none());
}
