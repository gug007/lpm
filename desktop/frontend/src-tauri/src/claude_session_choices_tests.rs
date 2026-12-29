use super::*;
use serde_json::json;

fn user(content: Value) -> Value {
    json!({"type": "user", "isSidechain": false, "message": {"role": "user", "content": content}})
}

fn typed(command: &str, args: &str) -> Value {
    user(json!(format!(
        "<command-name>{command}</command-name>\n            <command-message>x</command-message>\n            <command-args>{args}</command-args>"
    )))
}

fn printed(text: &str) -> Value {
    user(json!(format!(
        "<local-command-stdout>{text}</local-command-stdout>"
    )))
}

fn chosen(lines: &[Value]) -> ClaudeSessionChoices {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("s1.jsonl");
    let body: String = lines.iter().map(|line| format!("{line}\n")).collect();
    std::fs::write(&path, body).unwrap();
    choices_in(&path).unwrap()
}

fn model_after(args: &str, text: &str) -> Option<String> {
    chosen(&[typed("/model", args), printed(text)]).model
}

#[test]
fn a_session_nobody_changed_answers_nothing() {
    let reply = json!({"type": "assistant", "effort": "high", "message": {"model": "claude-sonnet-5-6", "content": []}});
    assert_eq!(
        chosen(&[user(json!("hi")), reply]),
        ClaudeSessionChoices::default()
    );
    assert_eq!(
        choices_in(Path::new("/nowhere/s1.jsonl")).unwrap(),
        ClaudeSessionChoices::default()
    );
}

#[test]
fn keeps_the_last_of_each_apart_from_the_others() {
    let choices = chosen(&[
        printed("Set effort level to low (saved as your default for new sessions): Quick"),
        printed(
            "Ultracode on (this session only): dynamic workflows on every task. Effort stays low.",
        ),
        typed("/model", "sonnet"),
        printed("Set model to `Sonnet 5.6` and saved as your default for new sessions"),
        printed("Set effort level to max (this session only): Maximum capability"),
        printed("Unknown option: banana. Options: low, medium, high"),
        printed("Cancelled"),
    ]);
    assert_eq!(choices.model.as_deref(), Some("sonnet"));
    assert_eq!(choices.effort.as_deref(), Some("max"));
    assert_eq!(choices.ultracode, Some(true));
    assert_eq!(
        chosen(&[printed("Ultracode off. Effort stays high.")]).ultracode,
        Some(false)
    );
    assert_eq!(
        chosen(&[printed("Effort level set to auto")])
            .effort
            .as_deref(),
        Some("auto")
    );
}

#[test]
fn asks_for_a_model_by_the_name_it_was_typed_by() {
    let set = "Set model to `Opus 5.5` and saved as your default for new sessions";
    for name in [
        "claude-opus-5-5",
        "opus[1m]",
        "us.anthropic.claude-opus-5-5-v1:0",
        "corp/opus-prod",
    ] {
        assert_eq!(model_after(name, set).as_deref(), Some(name));
    }
}

#[test]
fn asks_for_a_model_picked_from_the_menu_by_its_row() {
    let picked = |name: &str| {
        model_after(
            "",
            &format!("Set model to {name} and saved as your default for new sessions"),
        )
    };
    assert_eq!(picked("`Sonnet 5.6`").as_deref(), Some("sonnet"));
    assert_eq!(picked("Haiku 5.5").as_deref(), Some("haiku"));
    assert_eq!(picked("`Opus 5.6 (default)`").as_deref(), Some("default"));
    assert_eq!(
        picked("`Opus in plan mode, else Sonnet`").as_deref(),
        Some("opusplan")
    );
    assert_eq!(picked("`Qwen 3`"), None);
}

#[test]
fn a_model_it_cannot_name_leaves_no_earlier_one_standing() {
    let choices = chosen(&[
        typed("/model", "sonnet"),
        printed("Set model to `Sonnet 5.6`"),
        typed("/model", ""),
        printed("Set model to `Qwen 3`"),
    ]);
    assert_eq!(choices.model, None);
}

#[test]
fn reads_the_level_set_along_with_a_model() {
    let choices = chosen(&[
        typed("/model", ""),
        printed(
            "Set model to `Sonnet 5.6` and saved as your default for new sessions with low effort",
        ),
    ]);
    assert_eq!(
        (choices.model.as_deref(), choices.effort.as_deref()),
        (Some("sonnet"), Some("low"))
    );
}

#[test]
fn a_command_that_set_nothing_names_no_model_for_the_next() {
    let choices = chosen(&[
        typed("/model", "corp/gone"),
        printed("Model 'corp/gone' not found"),
        printed("Set model to `Haiku 5.5` and saved as your default for new sessions"),
    ]);
    assert_eq!(choices.model.as_deref(), Some("haiku"));
}

#[test]
fn takes_no_one_else_s_words_for_it() {
    let line = "<local-command-stdout>Set effort level to low";
    let mut spawned = printed("Set effort level to low (this session only)");
    spawned["isSidechain"] = json!(true);
    let quoted = user(json!(format!("why does it say {line}")));
    let listed = user(json!([{"type": "text", "text": line}]));
    assert_eq!(
        chosen(&[spawned, quoted, listed]),
        ClaudeSessionChoices::default()
    );
}

fn reply(model: &str, effort: &str) -> Value {
    json!({"type": "assistant", "isSidechain": false, "effort": effort, "message": {"model": model, "content": []}})
}

#[test]
fn a_reply_on_something_else_since_ends_what_was_set() {
    let set = || {
        vec![
            printed("Set model to `Sonnet 5.6`"),
            printed("Set effort level to low (saved as your default for new sessions): Quick"),
        ]
    };
    let after = |model: &str, effort: &str| {
        let choices = chosen(&[set(), vec![reply(model, effort)]].concat());
        (choices.model, choices.effort)
    };
    let some = |s: &str| Some(s.to_string());
    assert_eq!(
        after("claude-sonnet-5-6", "low"),
        (some("sonnet"), some("low"))
    );
    assert_eq!(after("claude-opus-5-6", "high"), (None, None));
    assert_eq!(after("claude-sonnet-5-6", "high"), (some("sonnet"), None));
    let before = chosen(&[vec![reply("claude-opus-5-6", "high")], set()].concat());
    assert_eq!((before.model, before.effort), (some("sonnet"), some("low")));
}

#[test]
fn a_reply_that_may_differ_ends_nothing() {
    let model = |asked: &str, ran: &str| {
        chosen(&[
            typed("/model", asked),
            printed("Set model to `X`"),
            reply(ran, ""),
        ])
        .model
    };
    assert_eq!(
        model("haiku", "claude-sonnet-5-6").as_deref(),
        Some("haiku")
    );
    assert_eq!(
        model("opusplan", "claude-sonnet-5-6").as_deref(),
        Some("opusplan")
    );
    assert_eq!(
        model("corp/opus-prod", "claude-opus-5-6").as_deref(),
        Some("corp/opus-prod")
    );
    let auto = chosen(&[
        printed("Effort level set to auto"),
        reply("claude-opus-5-6", "medium"),
    ]);
    assert_eq!(auto.effort.as_deref(), Some("auto"));
}

#[test]
fn a_reply_on_a_model_the_chosen_one_never_answers_with_ends_it() {
    let model = |asked: &str, ran: &str| {
        let lines = [
            typed("/model", asked),
            printed("Set model to `X`"),
            reply(ran, ""),
        ];
        chosen(&lines).model
    };
    for (asked, ran) in [
        ("haiku", "claude-opus-5-6"),
        ("opusplan", "claude-fable-5-2"),
        ("opus[1m]", "claude-sonnet-5-6"),
        ("claude-opus-5-5", "claude-fable-5-2"),
        ("claude-sonnet-5-6[1m]", "claude-opus-5-6"),
    ] {
        assert_eq!(model(asked, ran), None, "{asked} after {ran}");
    }
    for (asked, ran) in [
        ("opus[1m]", "claude-opus-5-6"),
        ("claude-opus-5-5", "claude-opus-5-5"),
        ("claude-haiku-5-5", "claude-sonnet-5-6"),
        ("opusplan", "claude-opus-5-6"),
        ("default", "claude-opus-5-6"),
    ] {
        assert_eq!(
            model(asked, ran).as_deref(),
            Some(asked),
            "{asked} after {ran}"
        );
    }
}

#[test]
fn an_error_after_the_last_reply_hides_nothing_and_ends_nothing() {
    let error = || json!({"type": "assistant", "isSidechain": false, "isApiErrorMessage": true, "message": {"model": "<synthetic>", "content": []}});
    let set = || {
        vec![
            printed("Set model to `Sonnet 5.6`"),
            printed("Set effort level to low (this session only): Quick"),
        ]
    };
    let since = chosen(&[set(), vec![reply("claude-opus-5-6", "high"), error()]].concat());
    assert_eq!((since.model, since.effort), (None, None));
    let before = chosen(&[vec![reply("claude-opus-5-6", "high")], set(), vec![error()]].concat());
    assert_eq!(
        (before.model.as_deref(), before.effort.as_deref()),
        (Some("sonnet"), Some("low"))
    );
}

#[test]
fn only_the_last_reply_counts() {
    let lines = [
        typed("/model", "opus"),
        printed("Set model to `Opus 5.6`"),
        reply("claude-sonnet-5-6", "high"),
        reply("claude-opus-5-6", "high"),
    ];
    assert_eq!(chosen(&lines).model.as_deref(), Some("opus"));
}
