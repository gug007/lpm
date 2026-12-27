use super::*;
use crate::agent_conversation_search::SESSION_CAP;

fn codex_found(project: &str, id: &str, at: i64) -> (String, Found) {
    (
        project.to_string(),
        Found::Codex(
            PathBuf::new(),
            AgentSessionSummary {
                provider: "codex",
                session_id: id.to_string(),
                title: None,
                preview: Some(format!("{id} prompt")),
                updated_at: at,
                git_branch: None,
                account: None,
            },
        ),
    )
}

fn ids(found: &[(String, Found)]) -> Vec<(String, String)> {
    found
        .iter()
        .map(|(project, f)| (project.clone(), f.session_id().to_string()))
        .collect()
}

#[test]
fn orders_every_project_together_newest_first() {
    let found = newest_first(vec![
        codex_found("api", "a1", 10),
        codex_found("web", "w1", 30),
        codex_found("api", "a2", 20),
    ]);
    assert_eq!(
        ids(&found),
        vec![
            ("web".into(), "w1".into()),
            ("api".into(), "a2".into()),
            ("api".into(), "a1".into()),
        ]
    );
}

#[test]
fn a_conversation_under_two_projects_counts_once() {
    let found = newest_first(vec![
        codex_found("web", "same", 5),
        codex_found("web-copy", "same", 5),
    ]);
    assert_eq!(found.len(), 1);
}

#[test]
fn opens_no_more_conversations_than_one_project_would() {
    let many = (0..SESSION_CAP as i64 + 50)
        .map(|i| codex_found(if i % 2 == 0 { "a" } else { "b" }, &format!("s{i}"), i))
        .collect();
    let found = newest_first(many);
    assert_eq!(found.len(), SESSION_CAP);
    assert_eq!(found[0].1.updated_at(), SESSION_CAP as i64 + 49);
}

#[test]
fn hits_name_their_project_and_unknown_ones_are_dropped() {
    let hit = |id: &str| ConversationHit {
        session: AgentSessionSummary {
            provider: "claude",
            session_id: id.to_string(),
            title: None,
            preview: None,
            updated_at: 1,
            git_branch: None,
            account: None,
        },
        said_by: "prompt",
        before: String::new(),
        found: "port".into(),
        after: String::new(),
        item: "u1".into(),
    };
    let owners = HashMap::from([("s1".to_string(), "saas-app".to_string())]);
    let hits = owned(vec![hit("s1"), hit("gone")], &owners);
    assert_eq!(hits.len(), 1);
    assert_eq!(hits[0].project_name, "saas-app");
    let json = serde_json::to_value(&hits[0]).unwrap();
    assert_eq!(json["projectName"], "saas-app");
    assert_eq!(json["sessionId"], "s1");
    assert_eq!(json["saidBy"], "prompt");
}

#[test]
fn too_few_letters_search_nothing() {
    let found = palette_chat_search(vec!["anything".into()], "a".into()).unwrap();
    assert!(found.hits.is_empty());
    assert_eq!(found.searched, 0);
}
