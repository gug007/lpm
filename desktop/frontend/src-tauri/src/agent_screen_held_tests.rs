use super::*;
use serde_json::json;

const RULE: &str = "────────────────────────────────────────";

fn screen(above: &[&str], below: &[&str]) -> Vec<String> {
    let boxed = [RULE, "❯ ", RULE];
    let rows = above.iter().chain(&boxed).chain(below);
    rows.map(|row| row.to_string()).collect()
}

fn reads(above: &[&str], below: &[&str]) -> serde_json::Value {
    json!(read(&screen(above, below)))
}

const MODE: &str = "  ⏵⏵ accept edits on (shift+tab to cycle) · esc to interrupt";

#[test]
fn a_request_tried_again_says_why_and_when() {
    let server = "✻ 500 Internal server error · retrying in 9s · attempt 5/10      ";
    assert_eq!(
        reads(&["❯ Explain the checkout", "", server, ""], &[MODE]),
        json!({"kind": "retry", "reason": "500 Internal server error", "secs": 9, "attempt": 5, "of": 10})
    );
    let refused =
        "✽ Connection refused — a firewall or proxy ma… · retrying in 1m 4s · attempt 4/10";
    assert_eq!(
        reads(&[refused], &[MODE]),
        json!({"kind": "retry", "reason": "Connection refused — a firewall or proxy ma…", "secs": 64, "attempt": 4, "of": 10})
    );
    let wrapped = [
        "✻ 500 Internal server error · retrying in",
        "  9s · attempt 5/10",
    ];
    assert_eq!(reads(&wrapped, &[MODE])["attempt"], 5);
}

#[test]
fn words_about_a_retry_are_not_one() {
    let said = "⏺ The client logs retrying in 9s and stops.";
    assert!(reads(&[said], &[MODE]).is_null());
    let mut rows = vec!["✻ 500 Server error · retrying in 9s · attempt 5/10"];
    rows.extend(["⏺ Done.", "a", "b", "c"]);
    assert!(reads(&rows, &[MODE]).is_null());
    assert!(read(&["✻ 500 Server error · retrying in 9s · attempt 5/10".to_string()]).is_none());
}

#[test]
fn a_conversation_summed_up_is_said() {
    let line = "✻ Compacting conversation… (25m 4s · ↓ 18.4k tokens)";
    let compact = json!({"kind": "compact"});
    assert_eq!(
        reads(&["⏺ 26 of 41 are done.", "", line, ""], &[MODE]),
        compact
    );
    let todos = [
        line,
        "  ⎿  ☒ a",
        "     ☐ b",
        "     ☐ c",
        "     ☐ d",
        "     ☐ e",
    ];
    assert_eq!(reads(&todos, &[MODE]), compact);
    for said in [
        "⏺ Compacting conversation… is what it says.",
        "❯ Compacting conversation… why?",
        "  ⎿  ✻ Compacting conversation…",
    ] {
        assert!(reads(&[said], &[MODE]).is_null(), "{said}");
    }
    assert!(read(&[line.to_string()]).is_none());
}

#[test]
fn a_limit_claude_waits_out_says_when_it_goes_on() {
    let reached = "  ⚠ Usage limit reached · limit resets 4am";
    let below = |line: &str| reads(&["∷ Usage limit reached"], &[reached, line, MODE]);
    assert_eq!(
        below("    Continuing automatically at 4am · esc to cancel"),
        json!({"kind": "limit", "when": "at 4am"})
    );
    assert_eq!(
        below("    Continuing shortly · esc to cancel"),
        json!({"kind": "limit", "when": "shortly"})
    );
    // Reopened: the conversation still says it waits, and Claude doesn't.
    let was = "∷ Usage limit reached · set to continue automatically at 4am";
    assert!(reads(&[was], &[MODE]).is_null());
}

#[test]
fn a_try_stays_the_same_as_its_seconds_run_down() {
    let at = |secs: u32, attempt: u32| {
        let line = format!("✻ 500 Server error · retrying in {secs}s · attempt {attempt}/10");
        read(&screen(&[&line], &[MODE])).unwrap()
    };
    assert_eq!(at(9, 5), at(2, 5));
    assert_ne!(at(9, 5), at(9, 6));
}
