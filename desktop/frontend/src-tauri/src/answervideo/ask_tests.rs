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
            undone_files: Vec::new(),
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
    let prompt = |cli, depth| prompt(cli, &talk, depth, Quality::Normal, "/app", Path::new("/v"));
    let claude = prompt("claude", Depth::Idea);
    assert!(claude.starts_with("/explaincast "));
    assert!(claude.contains("about 1 minute"));
    assert!(claude.contains("A code that takes money off."));
    assert!(!claude.contains("<earlier>"));
    let codex = prompt("codex", Depth::Code);
    assert!(codex.starts_with("$explaincast "));
    assert!(codex.contains("Walk through the code"));
}

#[test]
fn codex_may_read_files_the_only_way_it_can() {
    let folder = Path::new("/v/coupon");
    let asked = |cli| remake_prompt(cli, folder, Quality::High);
    assert!(asked("codex").contains("Read files in the shell"));
    assert!(asked("claude").contains("In the shell, run only the skill's own"));
}

/// Codex's own review turns a command down when it could write in the project.
#[test]
fn says_that_nothing_is_written_in_the_project() {
    let talk = talk(&chat(), "a1").unwrap();
    let videos = Path::new("/v");
    let asked = |cli| prompt(cli, &talk, Depth::Idea, Quality::Normal, "/app", videos);
    let place = "The skill makes the video, its page.html included, in a new folder in /v.";
    assert!(asked("claude").contains(&format!("{place} Write only there.")));
    let codex = asked("codex");
    assert!(codex.contains(&format!(
        "{place} Run its scripts from there and write only there."
    )));
    assert!(codex.contains("The project is in /app."));
}

#[test]
fn asks_for_a_quality_only_when_it_is_not_the_normal_one() {
    let talk = talk(&chat(), "a1").unwrap();
    let first = |quality| {
        let asked = prompt(
            "claude",
            &talk,
            Depth::Idea,
            quality,
            "/app",
            Path::new("/v"),
        );
        asked.lines().next().unwrap().to_string()
    };
    assert!(first(Quality::Low).ends_with("--for me --quality low"));
    assert!(first(Quality::Normal).ends_with("--for me"));
}

#[test]
fn a_video_is_made_again_in_its_own_folder() {
    let asked = remake_prompt("codex", Path::new("/v/coupon"), Quality::High);
    assert!(asked.starts_with("$explaincast Make the finished video in /v/coupon again"));
    assert!(asked.contains(r#"Set "quality" to "high" in its video.json"#));
    assert!(asked.contains("Don't start a new video."));
    assert!(asked.contains(&format!("Run {TAKE} in the foreground")));
}

fn permissions(root: &str) -> serde_json::Value {
    let args = claude_args(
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
    let take = if cfg!(windows) {
        r#"Bash(node "/s/scripts/take.js" *)"#
    } else {
        "Bash(/s/scripts/take.sh *)"
    };
    assert!(allow.contains(&take.into()));
    assert_eq!(allowed["deny"], json!(["Edit(//Users/me/app/**)"]));
}

#[test]
fn a_project_holding_the_videos_folder_still_gets_its_video() {
    assert_eq!(permissions("/Users/me")["deny"], json!([]));
}

#[cfg(windows)]
#[test]
fn claude_may_run_the_scripts_in_either_of_its_windows_shells() {
    let rules = script_rules(r"C:\s");
    for shell in ["Bash", "PowerShell"] {
        assert!(rules.contains(&format!(r#"{shell}(node "C:/s/scripts/new.js" *)"#)));
    }
}

#[cfg(windows)]
#[test]
fn a_windows_folder_is_allowed_the_way_claude_spells_it() {
    assert_eq!(
        rule_path(Path::new(r"C:\Users\ada\Videos\explaincast")),
        "//c/Users/ada/Videos/explaincast"
    );
}
