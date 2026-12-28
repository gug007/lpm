use super::*;

fn session(id: &str) -> AgentSession {
    AgentSession {
        provider: "claude".into(),
        session_id: id.into(),
    }
}

fn prompt(id: &str, at: i64) -> Item {
    Item {
        id: id.into(),
        at: Some(at),
        body: Body::asked(id, 0),
    }
}

fn text(id: &str) -> Item {
    Item {
        id: id.into(),
        at: None,
        body: Body::Text {
            text: id.into(),
            media: Vec::new(),
        },
    }
}

fn ids(items: &[Item]) -> Vec<&str> {
    items.iter().map(|item| item.id.as_str()).collect()
}

#[test]
fn a_prompt_taken_back_stays_out_once_lpm_starts_again() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("chat-rewinds.json");
    let mut before = Sessions::read(&file);
    before.note(&session("a"), "alpha", 10);
    before.write(&file).unwrap();

    let after = Sessions::read(&file);
    assert_eq!(after, before);
    let items = [prompt("alpha", 5), prompt("beta", 20), text("done")];
    assert_eq!(ids(&after.kept(&session("a"), &items)), ["beta", "done"]);
    assert_eq!(after.kept(&session("b"), &items).len(), 3);
}

#[test]
fn every_turn_gone_back_over_goes() {
    let mut sessions = Sessions::default();
    let s = session("a");
    let items = [
        prompt("a", 1),
        text("a1"),
        prompt("b", 2),
        text("b1"),
        prompt("c", 3),
        prompt("d", 30),
        prompt("e", 40),
    ];
    assert_eq!(sessions.kept(&s, &items).len(), 7);
    sessions.note(&s, "c", 10);
    sessions.note(&s, "b", 20);
    assert_eq!(ids(&sessions.kept(&s, &items[..5])), ["a", "a1"]);
    assert_eq!(ids(&sessions.kept(&s, &items)), ["a", "a1", "d", "e"]);
    sessions.note(&s, "e", 50);
    assert_eq!(ids(&sessions.kept(&s, &items)), ["a", "a1", "d"]);
    sessions.note(&s, "gone", 60);
    assert_eq!(ids(&sessions.kept(&s, &items)), ["a", "a1", "d"]);
}

fn said(id: &str, at: i64) -> Item {
    Item {
        at: Some(at),
        ..text(id)
    }
}

#[test]
fn an_end_can_start_inside_a_turn_gone_back_over_until_its_whole_says_where_that_ended() {
    let mut sessions = Sessions::default();
    let s = session("a");
    let whole = [
        prompt("b", 10),
        said("b1", 11),
        prompt("c", 30),
        said("c1", 31),
        said("c2", 32),
    ];
    assert!(!sessions.may_start_inside(&s, &whole[1..]));
    sessions.note(&s, "b", 20);
    assert!(!sessions.may_start_inside(&s, &whole));
    assert!(sessions.may_start_inside(&s, &whole[1..]));
    assert!(sessions.may_start_inside(&s, &whole[3..]));
    assert!(!sessions.settle(&s, &whole[..2]));
    assert!(sessions.settle(&s, &whole));
    assert!(!sessions.settle(&s, &whole));
    assert!(sessions.may_start_inside(&s, &whole[1..]));
    assert!(!sessions.may_start_inside(&s, &whole[3..]));
    sessions.note(&s, "c", 40);
    assert!(sessions.may_start_inside(&s, &whole[3..]));
}

#[test]
fn an_end_can_start_inside_a_turn_gone_back_over_before_the_last_one() {
    let mut sessions = Sessions::default();
    let s = session("a");
    let end = [said("b1", 11), prompt("c", 30), said("c1", 31)];
    sessions.note(&s, "b", 20);
    sessions.note(&s, "c", 40);
    assert!(sessions.may_start_inside(&s, &end));
}

#[test]
fn the_oldest_marks_and_sessions_make_room() {
    let mut sessions = Sessions::default();
    let s = session("a");
    for n in 0..=KEEP_MARKS as i64 {
        sessions.note(&s, &format!("p{n}"), n);
    }
    sessions.note(&s, "p5", 1_000);
    assert_eq!(sessions.0[0].marks.len(), KEEP_MARKS);
    assert_eq!(sessions.0[0].marks[0].item, "p1");
    assert_eq!(sessions.0[0].marks.last().unwrap().at, 1_000);
    for n in 0..KEEP_SESSIONS {
        sessions.note(&session(&format!("s{n}")), "p", 1);
    }
    assert_eq!(sessions.0.len(), KEEP_SESSIONS);
    assert!(sessions.0.iter().all(|kept| kept.session != s.key()));
}

#[test]
fn a_file_that_does_not_read_starts_over() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("chat-rewinds.json");
    std::fs::write(&file, "{").unwrap();
    assert_eq!(Sessions::read(&file), Sessions::default());
}
