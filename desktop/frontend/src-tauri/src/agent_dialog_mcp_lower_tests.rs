// The phone's reading of an MCP server's form in Claude Code 2.1.341, which
// writes its key hints in lower case, on the screens agentDialogMcpForm.test.ts
// reads (96 columns, 2026-12-10).
use super::mcp::{read, McpButton, McpFieldKind, McpForm, McpFormAction};
use super::mcp_keys::writes;
use super::*;

const LOWER: &str = "  ↑/↓ to navigate · backspace to unset";

fn screen(head: &[&str], rows: &[&str], hint: &str) -> Vec<String> {
    let rule = "─".repeat(96);
    std::iter::once(rule.as_str())
        .chain(head.iter().copied())
        .chain(rows.iter().copied())
        .chain(["", "    Accept    Decline", ""])
        .chain([hint])
        .map(String::from)
        .collect()
}

fn profile(fields: &[&str], hint: &str) -> Vec<String> {
    let head = [
        "  MCP server “qa-forms” requests your input",
        "  Tell us about your project",
        "",
    ];
    screen(&head, fields, hint)
}

fn form(lines: &[String]) -> McpForm {
    read(lines, &|_| false, 80, &|_, _| None, false).expect("an MCP form")
}

#[test]
fn reads_a_form_whose_hints_are_in_lower_case() {
    let fresh = profile(
        &[
            "  ❯ Project name*:      Type something…",
            "                        What it is called",
            "    Language*:          not set",
            "    Public repository:  not set",
            "    Stars:              not set",
        ],
        &format!("{LOWER} · esc to cancel"),
    );
    let read = form(&fresh);
    let labels: Vec<&str> = read.fields.iter().map(|f| f.label.as_str()).collect();
    assert_eq!(
        labels,
        ["Project name", "Language", "Public repository", "Stars"]
    );
    assert_eq!(read.fields[0].kind, Some(McpFieldKind::Text));
    let drawn = read_screen(&fresh.join("\r\n"), 96, fresh.len() as u16 + 1);
    assert_eq!(
        drawn.and_then(|d| d.mcp_form).map(|f| f.server),
        Some("qa-forms".to_string())
    );

    let on_language = profile(
        &[
            "    Project name*:      not set",
            "  ❯ Language*:          ▸ not set",
            "    Public repository:  not set",
            "    Stars:              not set",
        ],
        &format!("{LOWER} · → to expand · esc to cancel"),
    );
    assert_eq!(form(&on_language).fields[1].kind, Some(McpFieldKind::List));

    let on_public = profile(
        &[
            "    Project name*:      not set",
            "    Language*:          not set",
            "  ❯ Public repository:  not set",
            "    Stars:              not set",
        ],
        &format!("{LOWER} · space to toggle · esc to cancel"),
    );
    let read = form(&on_public);
    assert_eq!(read.fields[2].kind, Some(McpFieldKind::Toggle));
    let to_no = McpFormAction::Toggle { to: "No".into() };
    assert_eq!(writes(&read, &to_no).expect("keys"), [" ", " "]);
}

#[test]
fn asks_a_question_with_no_fields_or_to_open_a_link_in_lower_case() {
    let rule = "─".repeat(96);
    let confirm: Vec<String> = [
        rule.as_str(),
        "  MCP server “qa-forms” requests your input",
        "  Delete the cache folder?",
        "",
        "    Accept  ❯ Decline",
        "",
        "  ↑/↓ to navigate · esc to cancel",
    ]
    .map(String::from)
    .into();
    assert_eq!(form(&confirm).button, Some(McpButton::Decline));

    let link: Vec<String> = [
        rule.as_str(),
        "  MCP server “qa-forms” wants to open a URL",
        "",
        "  Sign in to the test service",
        "",
        "  https://example.com/qa-login",
        "",
        "  ❯ Accept    Decline",
        "",
        "  ←/→ to switch · esc to cancel",
    ]
    .map(String::from)
    .into();
    assert_eq!(
        form(&link).url,
        Some(vec!["https://example.com/qa-login".to_string()])
    );
}
