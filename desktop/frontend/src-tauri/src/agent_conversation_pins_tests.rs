use super::*;

fn session(id: &str) -> AgentSession {
    AgentSession {
        provider: "claude".into(),
        session_id: id.into(),
    }
}

fn ids(pins: &[Pin]) -> Vec<&str> {
    pins.iter().map(|p| p.id.as_str()).collect()
}

#[test]
fn pins_keep_the_order_of_their_messages_and_their_session() {
    let (a, b) = (session("pins-a"), session("pins-b"));
    pin(&a, "late", Some(20), "Late").unwrap();
    pin(&a, "early", Some(10), "Early").unwrap();
    pin(&b, "other", Some(5), "Other").unwrap();
    assert_eq!(ids(&of(&a)), ["early", "late"]);
    assert_eq!(ids(&of(&b)), ["other"]);
    assert_eq!(ids(&unpin(&a, "early").unwrap()), ["late"]);
    assert!(unpin(&a, "late").unwrap().is_empty());
    assert!(of(&a).is_empty());
}

#[test]
fn pinning_again_keeps_one() {
    let s = session("pins-again");
    pin(&s, "m", Some(1), "First words").unwrap();
    let pins = pin(&s, "m", Some(1), "Other words").unwrap();
    assert_eq!(pins.len(), 1);
    assert_eq!(pins[0].label, "Other words");
}

#[test]
fn a_full_chat_says_so_and_keeps_its_pins() {
    let s = session("pins-full");
    for i in 0..KEEP_PINS {
        pin(&s, &format!("m{i}"), None, "Words").unwrap();
    }
    assert!(pin(&s, "more", None, "Words").is_err());
    assert_eq!(of(&s).len(), KEEP_PINS);
    assert!(pin(&s, "m0", None, "Words").is_ok());
}

#[test]
fn a_message_reads_as_its_first_line_and_what_follows() {
    let split = |text: &str| said(text);
    assert_eq!(
        split("## Plan for **uploads**\n\nRetry each chunk.\n- Save `finished` ones"),
        (
            "Plan for uploads".into(),
            "Retry each chunk. Save finished ones".into()
        )
    );
    assert_eq!(
        split("> what the agent said\n\nStart with 1 and 3"),
        ("Start with 1 and 3".into(), String::new())
    );
    assert_eq!(split("> only a quote").0, "only a quote");
    assert_eq!(split("---\n").0, "Message");
}

#[test]
fn a_long_first_line_is_named_by_its_first_sentence() {
    let text =
        "The handler throws after the response is sent. Fix it in v1.2 and add a test for it.";
    assert_eq!(
        said(text),
        (
            "The handler throws after the response is sent.".into(),
            "Fix it in v1.2 and add a test for it.".into()
        )
    );
    let (label, preview) = said(&"word ".repeat(80));
    assert_eq!(label.chars().count(), LABEL_CHARS);
    assert!(label.ends_with('…'));
    assert!(preview.is_empty());
}
