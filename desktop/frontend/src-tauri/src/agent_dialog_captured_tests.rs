// Screens of Claude Code 2.1.358 (2026-12-28), shared with the twin of this,
// src/agentDialogCaptured.test.ts, with what they read as in both.
use super::{answer_keys, cover_key, folded_rows, read_screen, AgentDialog, AgentDialogOption};
use serde_json::{json, Value};

fn screens() -> Vec<Value> {
    let screens = include_str!("../../src/agentDialogCaptured.fixtures.json");
    serde_json::from_str(screens).expect("the captured screens")
}

fn rows(screen: &Value) -> Vec<String> {
    serde_json::from_value(screen["rows"].clone()).expect("rows")
}

fn read(screen: &Value) -> Option<AgentDialog> {
    let rows = rows(screen);
    let cols = screen["cols"].as_u64().expect("cols") as u16;
    read_screen(&rows.join("\r\n"), cols, rows.len() as u16)
}

fn shown(option: &AgentDialogOption) -> String {
    let key = if option.key == "\t" {
        "Tab"
    } else {
        &option.key
    };
    let mut out = format!("{}{key}. ", if option.selected { "❯ " } else { "" });
    out += match option.checked {
        Some(true) => "[x] ",
        Some(false) => "[ ] ",
        None => "",
    };
    out += &option.label;
    if !option.description.is_empty() {
        out += &format!(" — {}", option.description);
    }
    if option.input {
        out += &format!(" = \"{}\"", option.text.as_deref().unwrap_or_default());
    }
    out
}

fn reads(dialog: &AgentDialog) -> Value {
    let options: Vec<&AgentDialogOption> = dialog.options.iter().chain(&dialog.submit).collect();
    let fields = dialog.mcp_form.iter().flat_map(|form| &form.fields);
    let fields: Vec<String> = fields
        .map(|field| {
            let mark = if field.current { "❯ " } else { "" };
            let kind = json!(field.kind);
            let kind = kind.as_str().map(|kind| format!(" ({kind})"));
            format!(
                "{mark}{}{}: {}",
                field.label,
                kind.unwrap_or_default(),
                field.value
            )
        })
        .collect();
    let details: Vec<&String> = dialog.details.iter().chain(&dialog.more).collect();
    json!({
        "question": dialog.question,
        "details": details,
        "remarks": dialog.remarks,
        "options": options.iter().map(|o| shown(o)).collect::<Vec<_>>(),
        "keys": options.iter().map(|o| answer_keys(dialog, o)).collect::<Vec<_>>(),
        "fields": fields,
        "folded": dialog.folded,
        "unlisted": dialog.unlisted,
    })
}

#[test]
fn every_screen_reads_as_the_desktop_reads_it() {
    for screen in screens() {
        let name = &screen["name"];
        let dialog = read(&screen);
        assert_eq!(json!(dialog.as_ref().map(reads)), screen["reads"], "{name}");
        assert_eq!(
            json!(folded_rows(&rows(&screen))),
            screen["lacks"],
            "{name}"
        );
        assert_eq!(json!(cover_key(&rows(&screen))), screen["cover"], "{name}");
    }
}

#[test]
fn a_screen_that_shows_a_question_is_never_left_with_a_key_only_a_commands_own() {
    let own = |screen: &Value| screen["name"].as_str().unwrap().starts_with('/');
    let screens = screens();
    for screen in screens.iter().filter(|s| !own(s) && read(s).is_some()) {
        assert_eq!(cover_key(&rows(screen)), None, "{}", screen["name"]);
    }
}

#[test]
fn a_phone_hears_how_many_answers_are_missing() {
    let sent = |name: &str| {
        let screens = screens();
        let screen = screens.iter().find(|screen| screen["name"] == name);
        json!(read(screen.expect("a screen")).expect("a dialog"))
    };
    assert_eq!(sent("a list cut short below")["unlisted"], 3);
    let whole = sent("a helper's plan");
    assert!(whole.get("unlisted").is_none() && whole.get("stalled").is_none());
}
