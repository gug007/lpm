use super::*;

fn said(asks: Value) -> Option<String> {
    words(&serde_json::from_value(asks).unwrap())
}

#[test]
fn a_command_is_what_it_wants_to_run() {
    assert_eq!(
        said(json!({
            "question": "Would you like to run the following command?",
            "details": ["Environment: local", "Reason: Allow it?", "$ echo test > out.txt"],
        }))
        .as_deref(),
        Some("Wants to run echo test > out.txt")
    );
    assert_eq!(
        said(json!({
            "question": "Do you want to proceed?",
            "details": ["Bash command", "Clean and build", "rm -rf .next &&"],
            "more": ["  npm run build"],
        }))
        .as_deref(),
        Some("Wants to run rm -rf .next && npm run build")
    );
}

#[test]
fn a_question_that_asks_more_than_a_yes_stays_over_its_command() {
    let asks = json!({
        "question": "Allow this command to use the network?",
        "details": ["Bash command", "curl example.com"],
    });
    assert_eq!(
        said(asks).as_deref(),
        Some("Allow this command to use the network?\ncurl example.com")
    );
}

#[test]
fn a_file_is_what_it_wants_to_edit_or_write() {
    let write = json!({
        "question": "Do you want to create notes.md?",
        "details": ["Create file", "notes.md", "1 hello"],
    });
    assert_eq!(said(write).as_deref(), Some("Wants to write notes.md"));
    let edit = |details: Value| {
        said(json!({ "question": "Do you want to make this edit to cart.js?", "details": details }))
    };
    assert_eq!(
        edit(json!(["Edit file", "src/cart.js", "1 - a"])).as_deref(),
        Some("Wants to edit src/cart.js")
    );
    assert_eq!(edit(json!([])).as_deref(), Some("Wants to edit cart.js"));
}

#[test]
fn a_question_has_its_choices_under_it() {
    let asks = json!({
        "question": "Which sections can go?",
        "details": [],
        "options": [
            { "label": "Migration from v1" },
            { "label": "Old CLI reference" },
            { "label": "Community plugins" },
            { "label": "Type something.", "typed": true },
        ],
    });
    assert_eq!(
        said(asks).as_deref(),
        Some("Which sections can go?\nMigration from v1 · Old CLI reference · Community plugins")
    );
    let long = json!({ "question": "Which?", "options": [{ "label": "a".repeat(200) }] });
    assert_eq!(
        said(long).unwrap().lines().nth(1).unwrap().chars().count(),
        MAX_CHARS
    );
}

#[test]
fn a_yes_or_no_is_asked_without_listing_it() {
    let asks = json!({
        "question": "Would you like to start on this plan?",
        "options": [{ "label": "Yes" }, { "label": "Yes, and don't ask again" }, { "label": "No" }],
    });
    assert_eq!(
        said(asks).as_deref(),
        Some("Would you like to start on this plan?")
    );
}

#[test]
fn a_tool_or_page_is_named_in_place_of_a_question_that_names_none() {
    let asks =
        |details: Value| said(json!({ "question": "Do you want to proceed?", "details": details }));
    assert_eq!(
        asks(json!([
            "Fetch",
            "Claude wants to fetch content from example.com"
        ]))
        .as_deref(),
        Some("Wants to fetch content from example.com")
    );
    assert_eq!(
        asks(json!(["Tool use", "asker — Ask Color Tool: (MCP)"])).as_deref(),
        Some("Wants to use asker — Ask Color Tool")
    );
    assert_eq!(asks(json!([])), None);
    assert_eq!(said(json!({})), None);
}
