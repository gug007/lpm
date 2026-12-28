// The phone's reading of an MCP server's form and of the prompt to use its tool,
// on the screens agentDialogMcpForm.test.ts reads (Claude Code 2.1.337 and
// 2.1.340, 80 columns), and one captured at 96 columns (2026-12-09).
use super::mcp::{read, McpButton, McpFieldKind, McpForm, McpFormAction, McpFormChoice};
use super::mcp_keys::writes;
use super::*;

const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";
const RIGHT: &str = "\x1b[C";
const LEFT: &str = "\x1b[D";

fn rule() -> String {
    "─".repeat(80)
}

fn with_head(message: &str, rows: &[&str]) -> Vec<String> {
    let head = [
        rule(),
        "  MCP server “asker” requests your input".into(),
        format!("  {message}"),
        String::new(),
    ];
    head.into_iter()
        .chain(rows.iter().map(|row| row.to_string()))
        .collect()
}

const HINT: &str = "  Esc to cancel · ↑/↓ to navigate · Backspace to unset";

fn fresh() -> Vec<String> {
    with_head(
        "Tell me about your order",
        &[
            "  ❯ Colour*:    Type something…",
            "    Size*:      not set",
            "    Gift wrap:  not set",
            "",
            "    Accept    Decline",
            "",
            HINT,
        ],
    )
}

fn list_open() -> Vec<String> {
    let hint = format!("{HINT} · Space to select");
    with_head(
        "Tell me about your order",
        &[
            "    Colour*:    not set",
            "  ❯ Size*:      ▾",
            "                  ◯ S",
            "                ❯ ◉ M",
            "                  ◯ L",
            "    Gift wrap:  not set",
            "",
            "    Accept    Decline",
            "",
            &hint,
        ],
    )
}

fn required() -> Vec<String> {
    with_head(
        "Tell me about your order",
        &[
            "  ❯ Colour*:    a@b",
            "                This field is required",
            "    Size*:      M",
            "    Gift wrap:  Yes",
            "",
            "    Accept    Decline",
            "",
            HINT,
        ],
    )
}

fn toggle() -> Vec<String> {
    let hint = format!("{HINT} · Space to toggle");
    with_head(
        "Tell me about your order",
        &[
            "    Colour*:    teal",
            "    Size*:      M",
            "  ❯ Gift wrap:  Yes",
            "",
            "    Accept    Decline",
            "",
            &hint,
        ],
    )
}

fn many_open() -> Vec<String> {
    let hint = format!("{HINT} · Space to toggle");
    with_head(
        "Where should we deliver?",
        &[
            "    Email*:  a@b.co",
            "    Boxes:   3",
            "  ❯ Extras:  ▾",
            "               ☐ Card",
            "             ❯ ☒ Ribbon",
            "               ☐ Bag",
            "    ↓ 1 more ",
            "",
            "    Accept    Decline",
            "",
            &hint,
        ],
    )
}

fn on_decline() -> Vec<String> {
    with_head(
        "Where should we deliver?",
        &[
            "    ↑ 1 more",
            "    Boxes:   3",
            "    Extras:  Ribbon, Bag",
            "    Speed:   Express",
            "",
            "    Accept  ❯ Decline",
            "",
            "  Esc to cancel · ↑/↓ to navigate",
        ],
    )
}

fn form(lines: &[String]) -> McpForm {
    let wrong = |i: usize| lines[i].trim() == "This field is required";
    read(lines, &wrong, 80, &|_, _| None, false).expect("an MCP form")
}

fn keys(form: &McpForm, action: McpFormAction) -> Vec<String> {
    writes(form, &action).expect("keys for the action")
}

fn action(json: &str) -> McpFormAction {
    serde_json::from_str(json).expect("an MCP form action")
}

// Claude Code 2.1.345, at 100 and 50 columns (2026-12-11).
#[test]
fn reads_every_paragraph_of_the_message_none_of_them_as_a_field() {
    let paragraph = ["", "  Please fill in the following:", ""];
    let mut lines = fresh();
    lines.splice(3..4, paragraph.map(String::from));
    let asked = form(&lines);
    assert_eq!(
        asked.message,
        "Tell me about your order Please fill in the following:"
    );
    let labels: Vec<&str> = asked.fields.iter().map(|f| f.label.as_str()).collect();
    assert_eq!(labels, ["Colour", "Size", "Gift wrap"]);
    assert_eq!(
        keys(&asked, McpFormAction::Accept),
        [DOWN.repeat(3), "\r".into()]
    );

    let warned = form(&with_head(
        "Delete the staging database?",
        &[
            "  This can't be undone:",
            "",
            "    Accept  ❯ Decline",
            "",
            "  ↑/↓ to navigate · esc to cancel",
        ],
    ));
    assert_eq!(
        warned.message,
        "Delete the staging database? This can't be undone:"
    );
    assert!(warned.fields.is_empty());
    assert_eq!(warned.button, Some(McpButton::Decline));
}

#[test]
fn reads_a_form_whose_hint_breaks_after_a_space() {
    let mut lines = fresh();
    lines.pop();
    lines.push("  ↑/↓ to navigate · backspace to unset · esc to ".into());
    lines.push("  cancel".into());
    assert_eq!(form(&lines).fields.len(), 3);
}

#[test]
fn reads_its_fields_the_one_being_filled_in_and_what_it_takes() {
    let read = form(&fresh());
    assert_eq!(
        (read.server.as_str(), read.message.as_str()),
        ("asker", "Tell me about your order")
    );
    let labels: Vec<_> = read
        .fields
        .iter()
        .map(|f| (f.label.as_str(), f.required, f.current))
        .collect();
    assert_eq!(
        labels,
        [
            ("Colour", true, true),
            ("Size", true, false),
            ("Gift wrap", false, false)
        ]
    );
    assert_eq!(read.fields[0].kind, Some(McpFieldKind::Text));
    assert!(read.fields.iter().all(|f| f.value.is_empty()));
    assert_eq!(read.fields[1].kind, None);

    let size = &form(&list_open()).fields[1];
    assert_eq!(
        (size.kind, size.value.as_str(), size.many),
        (Some(McpFieldKind::List), "M", false)
    );
    let choice = |label: &str, picked, current| McpFormChoice {
        label: label.into(),
        picked,
        current,
    };
    assert_eq!(
        size.choices,
        Some(vec![
            choice("S", false, false),
            choice("M", true, true),
            choice("L", false, false)
        ])
    );

    let colour = &form(&required()).fields[0];
    assert_eq!(
        (colour.value.as_str(), colour.error.as_deref()),
        ("a@b", Some("This field is required"))
    );
    let gift = &form(&toggle()).fields[2];
    assert_eq!(
        (gift.kind, gift.value.as_str()),
        (Some(McpFieldKind::Toggle), "Yes")
    );
    let many = form(&many_open());
    assert_eq!(
        (
            many.below,
            many.fields[2].many,
            many.fields[2].value.as_str()
        ),
        (1, true, "Ribbon")
    );
    let declining = form(&on_decline());
    assert_eq!(
        (
            declining.above,
            declining.button,
            declining.fields[0].value.as_str()
        ),
        (1, Some(McpButton::Decline), "3")
    );
}

#[test]
fn is_a_dialog_of_its_own_the_same_as_it_is_filled_in_but_not_once_it_says_whats_wrong() {
    let dialog = |lines: &[String]| AgentDialog {
        question: form(lines).message,
        mcp_form: Some(form(lines)),
        ..Default::default()
    };
    let json = serde_json::to_value(dialog(&fresh())).unwrap();
    assert_eq!(json["question"], "Tell me about your order");
    assert_eq!(json["options"], serde_json::json!([]));
    assert_eq!(json["mcpForm"]["fields"][0]["kind"], "text");
    assert_eq!(
        fingerprint(&dialog(&fresh())),
        fingerprint(&dialog(&toggle()))
    );
    assert_ne!(
        fingerprint(&dialog(&fresh())),
        fingerprint(&dialog(&required()))
    );
}

#[test]
fn goes_to_a_field_past_an_open_list_and_off_decline() {
    assert_eq!(
        keys(&form(&fresh()), action(r#"{"kind":"field","to":2}"#)),
        [DOWN.repeat(2)]
    );
    assert_eq!(
        keys(&form(&list_open()), McpFormAction::Field { to: 0 }),
        [LEFT, UP]
    );
    assert_eq!(
        keys(&form(&on_decline()), McpFormAction::Field { to: 0 }),
        [LEFT, &UP.repeat(3)]
    );
    assert_eq!(
        keys(&form(&on_decline()), McpFormAction::Field { to: -1 }),
        [LEFT, &UP.repeat(4)]
    );
}

#[test]
fn refuses_a_field_past_the_one_beyond_either_end() {
    let shown = form(&fresh());
    let past = shown.fields.len() as i64 + 1;
    for to in [-2, past, i64::MIN, i64::MAX] {
        assert_eq!(writes(&shown, &McpFormAction::Field { to }), None);
    }
}

#[test]
fn types_over_a_text_fields_words_on_one_line() {
    let text = |text: &str| McpFormAction::Text { text: text.into() };
    assert_eq!(keys(&form(&fresh()), text("teal")), ["teal"]);
    assert_eq!(
        keys(&form(&required()), text("teal")),
        ["\x7f".repeat(1000).as_str(), "teal"]
    );
    assert_eq!(
        keys(&form(&fresh()), text("two\nlines\x1b[A")),
        ["two lines[A"]
    );
    assert_eq!(keys(&form(&fresh()), text(" hello \n")), ["hello"]);
    assert_eq!(writes(&form(&toggle()), &text("teal")), None);
}

#[test]
fn opens_a_list_picks_in_it_and_closes_it() {
    let mut closed = fresh();
    closed[4] = "    Colour*:    teal".into();
    closed[5] = "  ❯ Size*:      ▸ not set".into();
    closed[10] = format!("{HINT} · → to expand");
    assert_eq!(keys(&form(&closed), action(r#"{"kind":"open"}"#)), [RIGHT]);
    assert_eq!(
        keys(&form(&list_open()), McpFormAction::Choose { to: 2 }),
        [DOWN, " "]
    );
    assert_eq!(
        keys(&form(&list_open()), McpFormAction::Choose { to: 0 }),
        [UP, " "]
    );
    assert_eq!(
        writes(&form(&list_open()), &McpFormAction::Choose { to: 3 }),
        None
    );
    assert_eq!(
        keys(&form(&many_open()), McpFormAction::Choose { to: 2 }),
        [DOWN, " "]
    );
    assert_eq!(keys(&form(&many_open()), McpFormAction::Close), [LEFT]);
}

#[test]
fn says_yes_or_no_with_space_which_goes_unset_yes_no_yes() {
    let to = |answer: &str| McpFormAction::Toggle { to: answer.into() };
    assert_eq!(keys(&form(&toggle()), to("No")), [" "]);
    assert!(keys(&form(&toggle()), to("Yes")).is_empty());
    let unset: Vec<String> = toggle()
        .iter()
        .map(|l| l.replace("Gift wrap:  Yes", "Gift wrap:  not set"))
        .collect();
    assert_eq!(keys(&form(&unset), to("No")), [" ", " "]);
    assert_eq!(writes(&form(&toggle()), &to("Maybe")), None);
    assert_eq!(
        keys(&form(&toggle()), action(r#"{"kind":"unset"}"#)),
        ["\x7f"]
    );
}

#[test]
fn sends_the_form_or_turns_it_down_from_wherever_the_highlight_is() {
    assert_eq!(
        keys(&form(&fresh()), McpFormAction::Accept),
        [&DOWN.repeat(3), "\r"]
    );
    assert_eq!(
        keys(&form(&fresh()), action(r#"{"kind":"decline"}"#)),
        [&DOWN.repeat(3), RIGHT, "\r"]
    );
    assert_eq!(
        keys(&form(&list_open()), McpFormAction::Accept),
        [LEFT, &DOWN.repeat(2), "\r"]
    );
    assert_eq!(
        keys(&form(&many_open()), McpFormAction::Accept),
        [LEFT, &DOWN.repeat(2), "\r"]
    );
    assert_eq!(
        keys(&form(&on_decline()), McpFormAction::Accept),
        [LEFT, "\r"]
    );
    assert_eq!(keys(&form(&on_decline()), McpFormAction::Decline), ["\r"]);
}

fn order(rows: &[&str], hint: &str) -> Vec<String> {
    let mut lines = with_head("Fill in your order details", rows);
    lines.extend([
        "".into(),
        "    Accept    Decline".into(),
        "".into(),
        hint.into(),
    ]);
    lines
}

#[test]
fn tells_a_fields_description_from_whats_wrong_with_it() {
    let hint = "  ↑/↓ to navigate · Backspace to unset · Esc to cancel";
    let lines = order(
        &[
            "  ❯ Name*:      Type something…",
            "                Who the order is for",
            "                This field is required",
            "    Size*:      not set",
            "                This field is required",
            "    Quantity:   not set",
            "    Gift wrap:  not set",
            "    Extras:     not set",
        ],
        hint,
    );
    let read = form(&lines);
    let name = &read.fields[0];
    assert_eq!(
        (name.description.as_deref(), name.error.as_deref()),
        (Some("Who the order is for"), Some("This field is required"))
    );
    assert_eq!(
        (
            read.fields[1].description.as_deref(),
            read.fields[1].error.as_deref()
        ),
        (None, Some("This field is required"))
    );

    let hint = "  ↑/↓ to navigate · Backspace to unset · Space to toggle · Esc to cancel";
    let lines = order(
        &[
            "    Name*:      Ada Lovelace",
            "                Who the order is for",
            "    Size*:      L",
            "    Quantity:   2",
            "    Gift wrap:  Yes",
            "  ❯ Extras:     ▾",
            "                  ☒ Card",
            "                  ☐ Ribbon",
            "                ❯ ☒ Bow",
        ],
        hint,
    );
    let read = form(&lines);
    assert_eq!(
        (
            read.fields[0].value.as_str(),
            read.fields[0].error.as_deref()
        ),
        ("Ada Lovelace", None)
    );
    let extras = &read.fields[4];
    assert_eq!(
        (extras.kind, extras.many, extras.value.as_str()),
        (Some(McpFieldKind::List), true, "Card, Bow")
    );
    assert_eq!(keys(&read, McpFormAction::Choose { to: 1 }), [UP, " "]);
}

#[test]
fn asks_a_question_with_no_fields_or_to_open_a_link() {
    let confirm: Vec<String> = [
        rule().as_str(),
        "  MCP server “asker” requests your input",
        "  Delete the staging database?",
        "",
        "    Accept  ❯ Decline",
        "",
        "  ↑/↓ to navigate · Esc to cancel",
    ]
    .map(String::from)
    .into();
    let read = form(&confirm);
    assert_eq!(
        (read.message.as_str(), read.fields.len(), read.button),
        ("Delete the staging database?", 0, Some(McpButton::Decline))
    );
    assert_eq!(keys(&read, McpFormAction::Accept), [LEFT, "\r"]);

    let link: Vec<String> = [
        rule().as_str(),
        "  MCP server “asker” wants to open a URL",
        "",
        "  Sign in to the shop admin to continue",
        "",
        "  https://example.com/login",
        "",
        "  ❯ Accept    Decline",
        "",
        "  ←/→ to switch · Esc to cancel",
    ]
    .map(String::from)
    .into();
    let read = form(&link);
    assert_eq!(read.message, "Sign in to the shop admin to continue");
    assert_eq!(
        read.url,
        Some(vec!["https://example.com/login".to_string()])
    );
    assert_eq!(keys(&read, McpFormAction::Accept), ["\r"]);
    assert_eq!(keys(&read, McpFormAction::Decline), [RIGHT, "\r"]);
}

#[test]
fn a_prompt_to_use_an_mcp_tool_keeps_what_the_tool_does() {
    let rows = [
        "─".repeat(96),
        " Tool use".into(),
        " asker — Ask Color Tool: (MCP)".into(),
        String::new(),
        " About the asker — Ask Color Tool:".into(),
        " │ Ask the user: What is your favourite colour?".into(),
        "  ".into(),
        " Do you want to proceed?".into(),
        " ❯ 1. Yes".into(),
        "   2. Yes, and don't ask again for asker — Ask Color commands in /Users/Shared/lpm-mq/s…"
            .into(),
        "   3. No".into(),
        String::new(),
        " Tab to amend · ctrl+x r to report unwanted prompt · Esc to cancel".into(),
    ];
    let dialog = parse(&rows, 96).unwrap();
    assert_eq!(dialog.question, "Do you want to proceed?");
    assert_eq!(
        dialog.details,
        [
            "Tool use",
            "asker — Ask Color Tool: (MCP)",
            "About the asker — Ask Color Tool:"
        ]
    );
    assert_eq!(
        dialog.more,
        ["Ask the user: What is your favourite colour?"]
    );
    let without = AgentDialog {
        more: Vec::new(),
        ..dialog.clone()
    };
    assert_ne!(fingerprint(&dialog), fingerprint(&without));
}
