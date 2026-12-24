use super::*;

fn prompt_item(id: &str, text: &str) -> Item {
    item(
        id,
        Body::Prompt {
            text: text.into(),
            images: 0,
            turn: None,
            origin: None,
            checkpoint: None,
            cut: false,
        },
    )
}

fn said(id: &str, text: &str) -> Item {
    item(
        id,
        Body::Text {
            text: text.into(),
            media: Vec::new(),
        },
    )
}

fn item(id: &str, body: Body) -> Item {
    Item {
        id: id.into(),
        at: None,
        body,
    }
}

fn chat() -> Vec<Item> {
    vec![
        prompt_item("p1", "What is a coupon?"),
        said("a1", "A code that takes money off."),
        prompt_item("p2", "How does checkout apply it?"),
        said("a2", "It gets checked twice."),
        said("a3", "Then it's taken off."),
        prompt_item("p3", "Thanks"),
        said("a4", "Any time."),
    ]
}

#[test]
fn takes_the_whole_answer_its_question_and_what_came_before() {
    let talk = talk(&chat(), "a3").unwrap();
    assert_eq!(talk.question, "How does checkout apply it?");
    assert_eq!(
        talk.answer,
        "It gets checked twice.\n\nThen it's taken off."
    );
    assert_eq!(
        talk.earlier,
        [(
            "What is a coupon?".into(),
            "A code that takes money off.".into()
        )]
    );
}

#[test]
fn only_an_answer_can_be_explained() {
    assert_eq!(talk(&chat(), "p2"), None);
    assert_eq!(talk(&chat(), "gone"), None);
}

#[test]
fn asks_each_agent_for_the_skill_its_own_way() {
    let talk = talk(&chat(), "a1").unwrap();
    let claude = prompt("claude", &talk, Depth::Idea, "/app");
    assert!(claude.starts_with("/explaincast "));
    assert!(claude.contains("about 1 minute"));
    assert!(claude.contains("A code that takes money off."));
    assert!(!claude.contains("<earlier>"));
    let codex = prompt("codex", &talk, Depth::Code, "/app");
    assert!(codex.starts_with("$explaincast "));
    assert!(codex.contains("Walk through the code"));
}

fn permissions(root: &str) -> serde_json::Value {
    let args = claude_args(
        "go",
        root,
        Path::new("/Users/me/Movies/explaincast"),
        &["/s".into()],
    );
    let at = args.iter().position(|a| a == "--settings").unwrap();
    let settings: serde_json::Value = serde_json::from_str(&args[at + 1]).unwrap();
    settings["permissions"].clone()
}

#[test]
fn claude_can_write_the_video_and_not_the_project() {
    let allowed = permissions("/Users/me/app");
    let allow = allowed["allow"].as_array().unwrap();
    assert!(allow.contains(&"Edit(//Users/me/Movies/explaincast/**)".into()));
    assert!(allow.contains(&"Bash(/s/scripts/take.sh *)".into()));
    assert_eq!(allowed["deny"], json!(["Edit(//Users/me/app/**)"]));
}

#[test]
fn a_project_holding_the_videos_folder_still_gets_its_video() {
    assert_eq!(permissions("/Users/me")["deny"], json!([]));
}
