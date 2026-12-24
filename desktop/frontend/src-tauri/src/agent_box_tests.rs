use super::*;

fn rows(text: &[&str]) -> Vec<String> {
    text.iter().map(|row| row.to_string()).collect()
}

fn claude(row: &str) -> Option<&'static str> {
    let rule = "─".repeat(40);
    let shown = rows(&[&rule, row, &rule, "  ⏵⏵ accept edits on"]);
    BoxAgent::Claude.in_the_way(&shown, &shown)
}

fn codex(typed: &str, drawn: &str, hint: &str) -> Option<&'static str> {
    let screen = |row: &str| {
        rows(&[
            "› say hi",
            "• Hi!",
            "",
            row,
            "",
            "  GPT-6.3 medium · /shop",
            hint,
        ])
    };
    BoxAgent::Codex.in_the_way(&screen(typed), &screen(drawn))
}

#[test]
fn claudes_draft_shell_mode_and_detailed_view_are_cleared() {
    assert_eq!(claude("❯"), None);
    assert_eq!(claude("❯ Delete the old prices"), Some(SET_ASIDE));
    assert_eq!(claude("! ls -la"), Some(SET_ASIDE));
    assert_eq!(claude("!"), Some(LEAVE_SHELL));
    let rule = "─".repeat(40);
    let view = "  Showing detailed transcript · ctrl+o to toggle · ctrl+e to show all";
    let shown = rows(&["⏺ Done", &rule, view]);
    assert_eq!(
        BoxAgent::Claude.in_the_way(&shown, &shown),
        Some(LEAVE_VIEW)
    );
    let shell = rows(&["storefront %"]);
    assert_eq!(BoxAgent::Claude.in_the_way(&shell, &shell), None);
}

#[test]
fn codexs_draft_and_shell_mode_are_cleared() {
    let draft = "› Delete the old prices";
    assert_eq!(
        codex(draft, draft, "  tab to queue message"),
        Some(PUT_AWAY)
    );
    assert_eq!(codex("! ls", "! ls", "  Shell mode"), Some(PUT_AWAY));
    assert_eq!(codex("!", "!", "  Shell mode"), Some(LEAVE_SHELL));
}

#[test]
fn nothing_is_pressed_on_codexs_empty_box() {
    let hint = "› Ask Codex to do anything";
    assert_eq!(codex("›", hint, ""), None);
    // Drawn as plain text, the placeholder is told by the hint under the box.
    assert_eq!(codex(hint, hint, "  ← for agents · ? for shortcuts"), None);
}

#[test]
fn a_panel_in_the_boxs_place_is_told_from_the_box() {
    let status = rows(&["› Overview", "  Model: GPT-6.3", "  ←/→ tabs · esc close"]);
    assert!(BoxAgent::Codex.behind_panel(&status));
    assert!(!BoxAgent::Codex.behind_panel(&rows(&["› Ask Codex", "", "  ? for shortcuts"])));
    let rule = "─".repeat(40);
    let asked = rows(&["  Status  Config", "", "  Esc to cancel"]);
    assert!(BoxAgent::Claude.behind_panel(&asked));
    let tall = rows(&[&"▔".repeat(40), "  Status  Config"]);
    assert!(BoxAgent::Claude.behind_panel(&tall));
    let at_work = rows(&["✻ Brewing… (esc to interrupt)", &rule, "❯", &rule]);
    assert!(!BoxAgent::Claude.behind_panel(&at_work));
}

#[test]
fn nothing_is_pressed_on_a_panel_of_codexs() {
    let row = "› Overview";
    assert_eq!(codex(row, row, "  ←/→ tabs · esc close"), None);
}
