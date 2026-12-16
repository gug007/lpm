use super::*;

fn screen(under: &[&str]) -> Vec<String> {
    let rule = "─".repeat(44);
    let mut rows = vec!["⏺ Done.".to_string(), rule.clone(), "❯ ".into(), rule];
    rows.extend(under.iter().map(|row| row.to_string()));
    rows.push(String::new());
    rows
}

#[test]
fn claude_names_its_mode_under_the_input_box() {
    for (row, mode) in [
        ("  ⏸ manual mode on · ? for shortcuts · ← …", Mode::Ask),
        (
            "  ⏵⏵ accept edits on (shift+tab to cycle)",
            Mode::AcceptEdits,
        ),
        ("  ⏸ plan mode on (shift+tab to cycle) · ←…", Mode::Plan),
        (
            "  ⏵⏵ auto mode on (shift+tab to cycle) · esc to interrupt",
            Mode::Auto,
        ),
        ("  ▶▶ auto mode on (shift+tab to cycle)", Mode::Auto),
        ("  ⏵⏵ don't ask on (shift+tab to cycle)", Mode::DontAsk),
        (
            "  ⏵⏵ bypass permissions on (shift+tab to cycle)",
            Mode::Bypass,
        ),
    ] {
        assert_eq!(read(&screen(&[row])), Some(mode), "{row}");
    }
}

#[test]
fn a_status_line_goes_over_the_mode() {
    let rows = screen(&[
        "  storefront  main",
        "  ⏸ plan mode on (shift+tab to cycle)",
    ]);
    assert_eq!(read(&rows), Some(Mode::Plan));
}

#[test]
fn a_claude_that_names_no_mode_asks_first() {
    assert_eq!(read(&screen(&["  ? for shortcuts"])), Some(Mode::Ask));
    assert_eq!(read(&screen(&["  ! for shell mode"])), None);
}

#[test]
fn only_what_is_under_the_box_says_the_mode() {
    let mut rows = vec!["  ⏸ plan mode on (shift+tab to cycle)".to_string()];
    assert_eq!(read(&rows), None);
    rows.extend(screen(&["  ❯ /plan   Turn on plan mode or view the plan"]));
    assert_eq!(read(&rows), None);
}

#[test]
fn a_mode_that_never_asks_is_shown_and_never_offered() {
    let shown = |mode, auto| ShownMode { mode, auto }.json();
    let values = |shown: &Value| -> Vec<String> {
        shown["choices"]
            .as_array()
            .unwrap()
            .iter()
            .map(|c| c["value"].as_str().unwrap().to_string())
            .collect()
    };
    let bypass = shown(Mode::Bypass, false);
    assert_eq!(bypass["label"], "Skip Permissions");
    assert_eq!(values(&bypass), ["default", "acceptEdits", "plan"]);
    let auto = shown(Mode::Auto, true);
    assert_eq!(values(&auto), ["default", "acceptEdits", "plan", "auto"]);
    assert_eq!(Mode::wanted("bypassPermissions"), None);
    assert_eq!(Mode::wanted("dontAsk"), None);
    assert_eq!(Mode::wanted("plan"), Some(Mode::Plan));
}
