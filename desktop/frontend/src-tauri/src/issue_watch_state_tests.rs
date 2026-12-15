use super::*;

fn found(n: u64, at: &str) -> Found {
    Found {
        url: format!("https://github.com/o/r/issues/{n}"),
        issue: Issue {
            tracker: "github".into(),
            number: n,
            ..Issue::default()
        },
        at: Some(at.into()),
        trust: Trust::Yes,
        linear_id: String::new(),
    }
}

fn time(at: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(at)
        .unwrap()
        .with_timezone(&Utc)
}

fn label(name: &str) -> Condition {
    Condition::Label(name.into())
}

fn labeled(names: &[&str]) -> Change {
    Change::Labeled(names.iter().map(|n| n.to_string()).collect())
}

fn look(seen: &mut Seen, looked: Looked, now: &str) -> Vec<(u64, Change)> {
    fresh_news(seen, looked, time(now), |_, f| {
        Some((f.at.clone()?, f.trust == Trust::Yes))
    })
    .into_iter()
    .map(|n| (n.found.issue.number, n.change))
    .collect()
}

const T0: &str = "2026-12-15T10:00:00Z";
const T1: &str = "2026-12-15T10:02:00Z";
const T2: &str = "2026-12-15T10:04:00Z";

#[test]
fn the_first_look_only_takes_stock() {
    let mut seen = Seen::default();
    let agent = label("agent");
    let first = look(&mut seen, vec![(agent.clone(), vec![found(1, T0)])], T0);
    assert!(first.is_empty());
    let next = look(
        &mut seen,
        vec![(agent, vec![found(1, T0), found(2, "2026-12-15T10:01:00Z")])],
        T1,
    );
    assert_eq!(next, vec![(2, labeled(&["agent"]))]);
}

#[test]
fn an_issue_labelled_before_the_watch_began_is_no_news_when_it_shows_up() {
    let mut seen = Seen::default();
    let agent = label("agent");
    look(&mut seen, vec![(agent.clone(), vec![])], T1);
    let old = found(7, T0);
    assert!(look(&mut seen, vec![(agent, vec![old])], T2).is_empty());
}

#[test]
fn a_label_taken_off_and_put_back_is_news_again() {
    let mut seen = Seen::default();
    let agent = label("agent");
    look(&mut seen, vec![(agent.clone(), vec![])], T0);
    assert_eq!(
        look(&mut seen, vec![(agent.clone(), vec![found(3, T1)])], T1).len(),
        1
    );
    assert!(look(&mut seen, vec![(agent.clone(), vec![])], T1).is_empty());
    let again = look(&mut seen, vec![(agent, vec![found(3, T2)])], T2);
    assert_eq!(again.len(), 1);
}

#[test]
fn two_labels_at_once_are_one_piece_of_news_and_an_assignment_another() {
    let mut seen = Seen::default();
    let agent = label("agent");
    let bug = label("bug");
    let empty = vec![
        (agent.clone(), vec![]),
        (bug.clone(), vec![]),
        (Condition::Assigned, vec![]),
    ];
    look(&mut seen, empty, T0);
    let news = look(
        &mut seen,
        vec![
            (agent, vec![found(4, T1)]),
            (bug, vec![found(4, T1)]),
            (Condition::Assigned, vec![found(4, T1)]),
        ],
        T1,
    );
    assert_eq!(
        news,
        vec![(4, labeled(&["agent", "bug"])), (4, Change::Assigned)]
    );
}

#[test]
fn a_label_from_someone_untrusted_starts_nothing_and_an_unread_one_is_tried_again() {
    let mut seen = Seen::default();
    let agent = label("agent");
    look(&mut seen, vec![(agent.clone(), vec![])], T0);
    let mut stranger = found(5, T1);
    stranger.trust = Trust::No;
    let mut unread = found(6, T1);
    unread.at = None;
    assert!(look(
        &mut seen,
        vec![(agent.clone(), vec![stranger.clone(), unread])],
        T1
    )
    .is_empty());
    let news = look(&mut seen, vec![(agent, vec![stranger, found(6, T1)])], T2);
    assert_eq!(news, vec![(6, labeled(&["agent"]))]);
}

#[test]
fn a_condition_no_job_wants_any_more_starts_over() {
    let mut seen = Seen::default();
    let agent = label("agent");
    look(&mut seen, vec![(agent.clone(), vec![])], T0);
    look(&mut seen, vec![], T1);
    assert!(look(&mut seen, vec![(agent, vec![found(8, T2)])], T2).is_empty());
}
