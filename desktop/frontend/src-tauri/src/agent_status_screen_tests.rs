use super::*;

const COLS: usize = 56;
const TABS_ROW: &str = "  Settings  Status   Config   Usage   Stats";
const CLOSE_ROW: &str = "  ←/→ to switch · Esc to close";

/// Claude Code 2.1's Status tab 56 columns wide, as statusScreen.fixtures.ts has it.
const ROWS: [&str; 25] = [
    "  Version:           2.1.337",
    "  Session name:      /rename to add a name",
    "  Session ID:        1f2e3d4c-5b6a-4789-8a7b-6c5d4e3f2",
    "                     a1b",
    "  Session kind:      interactive",
    "  Peer address:      uds:/tmp/cc-socks/43217.sock",
    "  cwd:               /Users/dev/Projects/storefront/pa",
    "                     ckages/web-app/src/components/che",
    "                     ckout",
    "  Login method:      Claude Max account",
    "  Organization:      dev.person@example.com's",
    "                     Organization",
    "  Email:             dev.person@example.com",
    "  Cloud sessions:    Not set up · /web-setup to",
    "                     connect GitHub",
    "",
    "  Model:             opus (claude-opus-5-5)",
    "  MCP servers:       5 connected, 5 need auth, 1",
    "                     disabled, 1 failed · /mcp",
    "  Setting sources:   User settings",
    "  Auto mode server:  Enabled",
    "",
    "  System diagnostics",
    "  ⚠ User settings: defaultMode is ignored outside",
    "    permissions",
];

fn rows(lines: &[&str]) -> Vec<String> {
    lines.iter().map(|l| l.to_string()).collect()
}

fn row(label: &str, value: &str) -> StatusRow {
    StatusRow {
        label: label.into(),
        value: value.into(),
    }
}

fn edge(line: &str, mark: char) -> String {
    format!("{line:<width$}{mark}", width = COLS - 1)
}

#[test]
fn the_window_is_under_the_tabs_up_to_the_closing_line() {
    let screen: Vec<String> = ["⏺ Done.", &"▔".repeat(COLS), TABS_ROW, ""]
        .into_iter()
        .chain(ROWS)
        .chain(["", CLOSE_ROW])
        .map(String::from)
        .collect();
    let shown = window(&screen).unwrap();
    assert!(shown.end);
    assert!(shows_status(&shown));
    assert_eq!(
        shown.body,
        rows(&ROWS)
            .into_iter()
            .chain([String::new()])
            .collect::<Vec<_>>()
    );
}

#[test]
fn the_closing_line_ends_it_however_claude_capitalizes_it() {
    let screen: Vec<String> = [TABS_ROW, ""]
        .into_iter()
        .chain(ROWS)
        .chain(["", "  ←/→ to switch · esc to close"])
        .map(String::from)
        .collect();
    let shown = window(&screen).unwrap();
    assert!(shown.end);
    assert_eq!(shown.body.len(), ROWS.len() + 1);
}

#[test]
fn a_window_cut_short_loses_its_scroll_marks() {
    let screen = vec![
        TABS_ROW.to_string(),
        String::new(),
        edge(ROWS[1], '↑'),
        ROWS[2].to_string(),
        edge(ROWS[3], '↓'),
    ];
    assert_eq!(
        window(&screen),
        Some(StatusWindow {
            body: rows(&ROWS[1..4]),
            end: false
        })
    );
}

#[test]
fn no_window_without_the_panel_or_before_its_rows() {
    assert_eq!(window(&rows(&["❯ /status", &"─".repeat(20)])), None);
    assert!(!shows_status(
        &window(&rows(&[TABS_ROW, "", "  · Loading…"])).unwrap()
    ));
}

#[test]
fn a_scroll_brings_in_the_rows_after_what_both_windows_show() {
    let s = |l: &[&str]| rows(l);
    assert_eq!(
        scrolled_in(&s(&["a", "b", "c", "d"]), &s(&["c", "d", "e", "f"])),
        s(&["e", "f"])
    );
    assert_eq!(
        scrolled_in(&s(&["a", "b", "", ""]), &s(&["", "", "c"])),
        s(&["c"])
    );
    assert_eq!(scrolled_in(&s(&["a", "b"]), &s(&["a", "b"])), s(&[]));
    assert_eq!(
        scrolled_in(&s(&["a", "b"]), &s(&["c", "d"])),
        s(&["c", "d"])
    );
}

#[test]
fn labels_and_values_read_whole_again() {
    let read = groups(&rows(&ROWS), COLS);
    assert_eq!(read.len(), 3);
    assert_eq!(read[0].title, None);
    assert_eq!(
        read[0].rows[2],
        row("Session ID", "1f2e3d4c-5b6a-4789-8a7b-6c5d4e3f2a1b")
    );
    assert_eq!(
        read[0].rows[5],
        row(
            "cwd",
            "/Users/dev/Projects/storefront/packages/web-app/src/components/checkout"
        )
    );
    assert_eq!(
        read[0].rows[7],
        row("Organization", "dev.person@example.com's Organization")
    );
    assert_eq!(
        read[0].rows[9],
        row(
            "Cloud sessions",
            "Not set up · /web-setup to connect GitHub"
        )
    );
    assert_eq!(
        read[1].rows[1],
        row(
            "MCP servers",
            "5 connected, 5 need auth, 1 disabled, 1 failed · /mcp"
        )
    );
    assert_eq!(read[2].title.as_deref(), Some("System diagnostics"));
    assert_eq!(
        read[2].rows,
        vec![row(
            "",
            "⚠ User settings: defaultMode is ignored outside permissions"
        )]
    );
}

#[test]
fn words_that_end_at_the_edge_and_fit_keep_their_space() {
    let lines = [
        "  Notes:             a value that reaches the edge, ok",
        "                     done",
    ];
    assert_eq!(lines[0].chars().count(), COLS - 2);
    assert_eq!(
        groups(&rows(&lines), COLS)[0].rows[0].value,
        "a value that reaches the edge, ok done"
    );
}
