// The cases of src/agentDialogPlace.test.ts: which of several prompts waiting
// this is, and what a command is for where the screen wrapped it.
use super::*;

fn fetch(place: &str, prompt: &str) -> Vec<String> {
    let solid = "─".repeat(110);
    let dashed = "╌".repeat(110);
    vec![
        "⏺ Fetch(https://c.example.net/z)".into(),
        solid,
        format!(" Fetch{place:>103}"),
        " Claude wants to fetch content from a.example.com".into(),
        dashed.clone(),
        " url: https://a.example.com/x".into(),
        format!(" prompt: {prompt}"),
        dashed,
        " Do you want to allow Claude to fetch this content?".into(),
        " ❯ 1. Yes".into(),
        "   2. Yes, and don't ask again for a.example.com".into(),
        "   3. No, and tell Claude what to do differently".into(),
        " enter to confirm · esc to cancel".into(),
    ]
}

#[test]
fn reads_a_prompts_place_off_its_top_row_only() {
    let first = parse(&fetch("1 of 3", "Read it"), 110).unwrap();
    assert_eq!(first.place.as_deref(), Some("1 of 3"));
    assert_eq!(first.details[0], "Fetch");
    let other = parse(&fetch("", "Read page    2 of 9"), 110).unwrap();
    assert_eq!(other.place, None);
}

#[test]
fn joins_what_a_command_is_for_where_the_screen_wrapped_it() {
    let solid = "─".repeat(44);
    let dashed = "╌".repeat(44);
    let lines = [
        solid.as_str(),
        " Bash command",
        " Clear the build cache and then build the",
        " site for production",
        dashed.as_str(),
        " npm run build",
        dashed.as_str(),
        " Do you want to proceed?",
        " ❯ 1. Yes",
        "   2. No",
        " esc to cancel",
    ];
    assert_eq!(
        parse(&lines, 44).unwrap().details,
        [
            "Bash command",
            "Clear the build cache and then build the site for production",
            "npm run build"
        ]
    );
}
