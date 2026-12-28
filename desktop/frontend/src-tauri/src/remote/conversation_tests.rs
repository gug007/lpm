use super::*;
use crate::agent_conversation_feed::{DEFAULT_LIMIT, MAX_LIMIT};

#[test]
fn asked_limits_are_kept_in_range() {
    assert_eq!(limit(&json!({})), DEFAULT_LIMIT);
    assert_eq!(limit(&json!({"limit": 0})), 1);
    assert_eq!(limit(&json!({"limit": 9999})), MAX_LIMIT);
}

#[test]
fn an_image_is_asked_for_by_its_place() {
    assert_eq!(index(&json!({})), 0);
    assert_eq!(index(&json!({"index": 2})), 2);
    assert_eq!(index(&json!({"index": "2"})), 0);
}

#[test]
fn what_the_phone_holds_goes_to_the_watch_it_is_about() {
    let (keep_tab, tab) = mpsc::channel();
    let (keep_agent, agent) = mpsc::channel();
    let watch = |kept| RemoteWatch {
        kept: Some(kept),
        ..Default::default()
    };
    let watches = HashMap::from([
        (key("t1", ""), watch(keep_tab)),
        (key("t1", "call"), watch(keep_agent)),
    ]);
    let said = |agent: Option<&str>, from: &str| {
        let mut said = json!({"t": "conversationKept", "id": "t1", "from": from, "before": "c", "marks": ["x", "y"]});
        if let Some(agent) = agent {
            said["agent"] = json!(agent);
        }
        said
    };
    keep(&watches, &said(None, "a"));
    keep(&watches, &said(Some("call"), "b"));
    keep(&watches, &said(Some("other"), "a"));
    keep(&watches, &json!({"t": "conversationKept", "id": "t1"}));
    let kept: Vec<Kept> = tab.try_iter().collect();
    assert_eq!(kept.len(), 1);
    assert_eq!((kept[0].from.as_str(), kept[0].before.as_str()), ("a", "c"));
    assert_eq!(kept[0].marks, ["x", "y"]);
    assert_eq!(
        agent.try_iter().map(|kept| kept.from).collect::<Vec<_>>(),
        ["b"]
    );
}
