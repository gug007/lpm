use super::*;
use serde_json::json;

fn said(text: &str, by_claude: bool) -> Passed {
    Passed {
        text: text.to_string(),
        by_claude,
    }
}

#[test]
fn a_named_agent_hears_from_claude_and_the_person() {
    let ask = json!("<teammate-message teammate_id=\"team-lead\" summary=\"Beta check\">\nRun the checks.\n</teammate-message>");
    assert_eq!(passed(&ask), Some(vec![said("Run the checks.", true)]));
    let mine = json!("<teammate-message teammate_id=\"user\">\nAlso lint.\n</teammate-message>");
    assert_eq!(passed(&mine), Some(vec![said("Also lint.", false)]));
}

#[test]
fn another_agents_message_stays_a_teammate_message() {
    let other = json!("<teammate-message teammate_id=\"alpha-check\">\nDone.\n</teammate-message>");
    assert_eq!(passed(&other), None);
}

#[test]
fn a_message_mid_turn_leaves_the_note_to_the_model_out() {
    let mine = json!("The user sent a new message while you were working:\nAlso lint.\n\nThis is how Claude Code surfaces messages the user sends mid-turn.");
    assert_eq!(passed(&mine), Some(vec![said("Also lint.", false)]));
    let claude = json!("The coordinator sent a message while you were working:\nStop after tests.\n\nAddress this before completing your current task.");
    assert_eq!(passed(&claude), Some(vec![said("Stop after tests.", true)]));
}

#[test]
fn an_ordinary_prompt_is_not_passed_on() {
    assert_eq!(passed(&json!("Run the checks.")), None);
}
