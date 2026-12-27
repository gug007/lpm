use super::*;
use crate::agent_sessions::AgentSessionSummary;

fn hit(id: &str, said_by: &'static str, found: &str) -> ConversationHit {
    ConversationHit {
        session: AgentSessionSummary {
            provider: "claude",
            session_id: id.to_string(),
            title: Some(format!("{id} title")),
            preview: None,
            updated_at: 5,
            git_branch: None,
            account: None,
        },
        said_by,
        before: "please ".into(),
        found: found.into(),
        after: " it".into(),
        item: "u1".into(),
    }
}

#[test]
fn a_conversations_places_come_under_its_row_and_hidden_rows_stay_out() {
    let saved = SavedTabs {
        history: vec![
            json!({ "resumeCmd": "claude --resume a", "sessionTitle": "Queue fix", "sessionTitleSource": "manual" }),
        ],
        hidden: vec!["claude:gone".into()],
    };
    let open = HashMap::from([("b".to_string(), "term-7".to_string())]);
    let found = chats(
        &[
            hit("a", "prompt", "retry"),
            hit("gone", "reply", "retry"),
            hit("b", "reply", "Retry"),
            hit("a", "reply", "retry"),
        ],
        &saved,
        &open,
        &HashMap::new(),
    );
    assert_eq!(found.len(), 2);
    assert_eq!(found[0]["session"]["title"], "Queue fix");
    assert_eq!(found[0]["session"]["key"], "claude:a");
    assert_eq!(found[0]["found"].as_array().unwrap().len(), 2);
    assert_eq!(
        found[0]["found"][1],
        json!({ "saidBy": "reply", "before": "please ", "found": "retry", "after": " it" })
    );
    assert_eq!(found[1]["session"]["openIn"], "term-7");
}
