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
