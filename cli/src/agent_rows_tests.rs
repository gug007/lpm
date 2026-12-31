use super::*;

const PLAIN: Style = Style { on: false };
const MIN: i64 = 60_000;
const NOW: i64 = 1_000 * MIN;

fn agent(key: &str, value: &str, pane: &str, tab: &str, minutes: i64) -> StatusEntry {
    StatusEntry {
        key: key.into(),
        value: value.into(),
        pane_id: pane.into(),
        tab: (!tab.is_empty()).then(|| tab.to_string()),
        timestamp: NOW - minutes * MIN,
        ..Default::default()
    }
}

fn rows(entries: &[StatusEntry]) -> String {
    let columns = Columns::of(entries.iter());
    entries
        .iter()
        .map(|e| columns.row(&PLAIN, e, NOW, |_, text| text.to_string()))
        .collect()
}

#[test]
fn a_row_names_the_agent_and_its_tab_in_columns() {
    let entries = [
        agent(
            "claude_code_c08d41f7-2b6e",
            "Done",
            "auth-service-3",
            "Rotate refresh tokens",
            25,
        ),
        agent(
            "codex_saas-app-9",
            "Waiting",
            "saas-app-9",
            "Fix the invoice total",
            12,
        ),
    ];
    assert_eq!(
        rows(&entries),
        "  Done     Claude  Rotate refresh tokens  [auth-service-3]  25m ago\n  \
         Waiting  Codex   Fix the invoice total  [saas-app-9]      for 12m\n"
    );
}

#[test]
fn a_key_without_a_tab_name_or_of_your_own_is_printed_as_it_is() {
    let entries = [
        agent("codex_a-1", "Error", "a-1", "", 9),
        agent("deploy", "Shipping", "a-2", "Release", 3),
        agent("claude_code_s1", "Waiting", "a-3", "Docs", 3),
    ];
    assert_eq!(
        rows(&entries),
        "  Error     codex_a-1     [a-1]  9m ago\n  \
         Shipping  deploy        [a-2]  3m ago\n  \
         Waiting   Claude  Docs  [a-3]  for 3m\n"
    );
}

#[test]
fn the_time_covers_the_whole_turn_or_the_wait_or_what_it_took() {
    let mut e = agent("codex_a", "Running", "a", "", 1);
    assert_eq!(when(&e, NOW), "for 1m", "a start never seen");
    e.turn_start = NOW - 41 * MIN;
    assert_eq!(when(&e, NOW), "for 41m");
    e.turn_start = NOW - 125 * MIN;
    assert_eq!(when(&e, NOW), "for 2h 5m");
    (e.paused_at, e.shells) = (NOW - 3 * MIN, vec!["tests".into()]);
    assert_eq!(when(&e, NOW), "for 3m");
    e.value = "Waiting".into();
    assert_eq!(when(&e, NOW), "for 1m");
    e.value = "Done".into();
    e.ended_at = e.timestamp;
    e.turn_start = e.timestamp - 8 * MIN;
    assert_eq!(when(&e, NOW), "1m ago, took 8m");
    e.turn_start = 0;
    assert_eq!(when(&e, NOW), "1m ago");
    e.value = "Error".into();
    assert_eq!(when(&e, NOW), "1m ago");
    e.timestamp = 0;
    e.value = "Waiting".into();
    assert_eq!(when(&e, NOW), "unknown");
}

#[test]
fn who_needs_you_comes_first_and_the_longest_wait_before_the_rest() {
    let entries = [
        agent("a", "Running", "r1", "", 1),
        agent("a", "Waiting", "w1", "", 2),
        agent("a", "Done", "d1", "", 3),
        agent("a", "Error", "e1", "", 4),
        agent("a", "Waiting", "w2", "", 18),
        agent("a", "Running", "r2", "", 9),
    ];
    let panes: Vec<&str> = by_urgency(&entries)
        .iter()
        .map(|e| e.pane_id.as_str())
        .collect();
    assert_eq!(panes, ["w2", "w1", "e1", "r1", "r2", "d1"]);
    assert_eq!(
        counts(&PLAIN, entries.iter()).unwrap(),
        "2 waiting, 1 error, 2 running, 1 done"
    );
    assert_eq!(counts(&PLAIN, entries[1..2].iter()).unwrap(), "1 waiting");
    assert_eq!(
        counts(&PLAIN, [agent("a", "Building", "b", "", 1)].iter()),
        None
    );
    let on = counts(&Style { on: true }, entries[..4].iter()).unwrap();
    assert!(
        on.starts_with("\u{1b}[33m1 waiting\u{1b}[0m, \u{1b}[31m1 error\u{1b}[0m, 1 running"),
        "{on:?}"
    );
}

#[test]
fn a_wait_that_ends_on_a_question_says_so_and_how_to_answer() {
    let mut entries = vec![
        agent("claude_code_7c1f", "Done", "saas-app-3", "API tests", 1),
        agent(
            "codex_saas-app-5",
            "Waiting",
            "saas-app-5",
            "Checkout flow",
            1,
        ),
        agent("claude_code_e90b", "Done", "saas-app-1", "Billing page", 1),
    ];
    let (asks, text) = settled(&PLAIN, &entries);
    assert_eq!(asks.unwrap(), "1 asks you something");
    assert_eq!(
        text,
        "  Waiting  Checkout flow  Codex        saas-app-5\n  \
         Done     API tests      Claude Code  saas-app-3\n  \
         Done     Billing page   Claude Code  saas-app-1\n\
         Answer it: lpm focus saas-app-5\n"
    );
    entries[0].value = "Waiting".into();
    entries[0].timestamp -= MIN;
    let (asks, text) = settled(&PLAIN, &entries);
    assert_eq!(asks.unwrap(), "2 ask you something");
    assert!(
        text.ends_with("Answer them: lpm focus saas-app-3, then lpm focus saas-app-5\n"),
        "{text}"
    );

    let (asks, text) = settled(&PLAIN, &entries[2..]);
    assert_eq!(
        (asks, text.as_str()),
        (None, "  Done  Billing page  Claude Code  saas-app-1\n")
    );
}
