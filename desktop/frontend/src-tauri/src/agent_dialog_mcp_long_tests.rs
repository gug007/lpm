// The cases of src/agentDialogMcpLong.test.ts: a form that doesn't fit the screen,
// by its list, its text, its link or the screen's width, and what is drawn red.
use super::mcp::{read, McpForm, McpFormAction};
use super::mcp_keys::writes;
use super::*;

const UP: &str = "\x1b[A";
const DOWN: &str = "\x1b[B";
const SHOWN: usize = 30;
const COUNTRIES: usize = 63;

fn form(lines: &[String]) -> McpForm {
    let wrong = |i: usize| lines[i].trim().starts_with("Must be");
    read(lines, &wrong, 80, &|_, _| None, false).expect("an MCP form")
}

fn screen(rows: &[&str]) -> Vec<String> {
    let rule = "─".repeat(80);
    std::iter::once(rule.as_str())
        .chain(rows.iter().copied())
        .map(String::from)
        .collect()
}

/// The list of countries with `at` highlighted: 30 of them show, around it.
fn list(at: usize) -> Vec<String> {
    let top = at.saturating_sub(15).min(COUNTRIES - SHOWN);
    let below = COUNTRIES - top - SHOWN;
    let mut lines = screen(&[
        "  MCP server “asker” requests your input",
        "  Choose a country",
        "",
        "  ❯ Country*:  ▾",
    ]);
    if top > 0 {
        lines.push(format!("                   ↑ {top} more"));
    }
    for i in top..top + SHOWN {
        let mark = if i == at { "❯" } else { " " };
        lines.push(format!("               {mark} ◯ Country {}", i + 1));
    }
    if below > 0 {
        lines.push(format!("                   ↓ {below} more"));
    }
    lines.extend(
        [
            "",
            "    Accept    Decline",
            "",
            "  ↑/↓ to navigate · backspace to unset · space to select · esc to cancel",
        ]
        .map(String::from),
    );
    lines
}

fn turned(at: usize, by: i64) -> Option<usize> {
    let keys = writes(&form(&list(at)), &McpFormAction::More { by })?.concat();
    Some(if keys.starts_with(DOWN) {
        at + keys.len() / DOWN.len()
    } else {
        at - keys.len() / UP.len()
    })
}

fn shown(at: usize) -> (String, String) {
    let form = form(&list(at));
    let choices = form.fields[0].choices.as_ref().unwrap();
    (
        choices[0].label.clone(),
        choices[choices.len() - 1].label.clone(),
    )
}

#[test]
fn counts_a_lists_choices_out_of_sight_apart_from_the_fields() {
    let first = form(&list(0));
    assert_eq!((first.above, first.below), (0, 0));
    let hidden = |at| {
        let field = form(&list(at)).fields.remove(0);
        (field.choices_above, field.choices_below)
    };
    assert_eq!(hidden(0), (0, 33));
    assert_eq!(hidden(40), (25, 8));
    let json = serde_json::to_value(&first).unwrap();
    assert_eq!(json["fields"][0]["choicesBelow"], 33);
    assert_eq!(json["fields"][0].get("choicesAbove"), None);
}

#[test]
fn turns_a_list_a_page_at_a_time_to_its_last_choice_and_back() {
    let pair = |a: &str, b: &str| (a.to_string(), b.to_string());
    assert_eq!(shown(0), pair("Country 1", "Country 30"));
    let second = turned(0, 1).unwrap();
    assert_eq!(shown(second), pair("Country 31", "Country 60"));
    assert_eq!(turned(second, 1), Some(62));
    assert_eq!(turned(62, 1), None);
    let back = turned(62, -1).unwrap();
    assert_eq!(shown(back).0, "Country 4");
    assert_eq!(turned(back, -1), Some(0));
    assert_eq!(turned(0, -1), None);
    assert_eq!(
        writes(&form(&list(0)), &McpFormAction::More { by: i64::MIN }),
        None
    );
}

#[test]
fn reads_a_value_drawn_under_its_field_on_a_narrow_screen() {
    let narrow = form(&screen(&[
        "  MCP server “asker” requests your input",
        "  Where do you want the server?",
        "",
        "  ❯   Region*:",
        "        eu-west",
        "      Size*:",
        "        not set",
        "    ↓ 4 more",
        "",
        "    Accept    Decline",
        "",
        "  ↑/↓ to navigate · backspace to unset · esc to",
        "  cancel",
    ]));
    let fields: Vec<_> = narrow
        .fields
        .iter()
        .map(|f| (f.label.as_str(), f.value.as_str(), f.description.as_deref()))
        .collect();
    assert_eq!(fields, [("Region", "eu-west", None), ("Size", "", None)]);
    assert_eq!(narrow.below, 4);
}

#[test]
fn puts_a_link_back_together_from_the_rows_it_is_drawn_over() {
    let link = form(&screen(&[
        "  MCP server “asker” wants to open a URL",
        "",
        "  Sign in to continue",
        "",
        "  │ https://example.com/oauth/authorize?client_id=abc&redirect_uri=https%3A%2F",
        "  │ %2Fexample.com%2Fcallback&scope=read+write&state=0123456789abcdef",
        "",
        "  ❯ Accept    Decline",
        "",
        "  ←/→ to switch · esc to cancel",
    ]));
    assert_eq!(link.url, Some(vec!["https://example.com/oauth/authorize?client_id=abc&redirect_uri=https%3A%2F%2Fexample.com%2Fcallback&scope=read+write&state=0123456789abcdef".to_string()]));
}

#[test]
fn reads_what_is_wrong_from_the_rows_drawn_red() {
    let rows = |red: &str| {
        let wrong = format!("                  {red}Must be a valid email address\x1b[39m");
        screen(&[
            "  MCP server “asker” requests your input",
            "  Write the welcome note",
            "",
            "  ❯ Contact email:  not an email",
            "                    \x1b[38;2;153;153;153mWhere replies go\x1b[39m",
            &format!("  {wrong}"),
            "",
            "    Accept    Decline",
            "",
            "  ↑/↓ to navigate · backspace to unset · esc to cancel",
        ])
        .join("\r\n")
    };
    for red in [
        "\x1b[38;2;255;107;128m",
        "\x1b[31m",
        "\x1b[91m",
        "\x1b[38;5;203m",
    ] {
        let read = read_screen(&rows(red), 80, 20)
            .and_then(|d| d.mcp_form)
            .unwrap();
        let email = &read.fields[0];
        assert_eq!(
            email.description.as_deref(),
            Some("Where replies go"),
            "{red:?}"
        );
        assert_eq!(
            email.error.as_deref(),
            Some("Must be a valid email address"),
            "{red:?}"
        );
    }
    let plain = read_screen(&rows("\x1b[38;2;153;153;153m"), 80, 20).and_then(|d| d.mcp_form);
    assert_eq!(plain.unwrap().fields[0].error, None);
}

/// Captured from Claude Code 2.1.358 at 131 columns: a name written in the terminal.
fn release(name: &str, on_name: bool) -> McpForm {
    let mark = |on: bool| if on { "❯" } else { " " };
    let name = format!("  {} Release name*:   {name}", mark(on_name));
    let email = format!("  {} Owner email*:    not set", mark(!on_name));
    let lines = screen(&[
        "  MCP server “releases” requests your input",
        "  A few details before I tag the release.",
        "",
        &name,
        &email,
        "",
        "    Accept    Decline",
        "",
        "  ↑/↓ to navigate · backspace to unset · esc to cancel",
    ]);
    read(&lines, &|_| false, 131, &|_, _| None, false).expect("an MCP form")
}

#[test]
fn a_text_the_row_has_no_room_for_is_cut() {
    let start = "The big spring release with the new checkout page and saved carts and gift cards and the faster search …";
    assert!(release(start, false).fields[0].cut);
    assert!(!release(start, true).fields[0].cut);
    assert!(!release("Spring and…", false).fields[0].cut);
}

#[test]
fn words_added_to_a_text_leave_what_the_row_does_not_show() {
    let text = |text: &str| McpFormAction::Text { text: text.into() };
    let shown = release("and the old discount codes", true);
    assert_eq!(
        writes(&shown, &text("and the old discount codes now")),
        Some(vec![" now".into()])
    );
    let mut cut = shown;
    cut.fields[0].cut = true;
    assert_eq!(
        writes(&cut, &text("Spring")),
        Some(vec!["\x7f".repeat(1000), "Spring".into()])
    );
}
