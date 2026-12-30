use super::*;

#[test]
fn the_list_says_when_everything_is_paused() {
    let on = json!({ "id": "a", "valid": true });
    assert_eq!(list_note(&[on.clone()], 0), None);
    let paused = |pause: Value| json!({ "id": "b", "valid": true, "paused": pause });
    assert_eq!(
        list_note(&[on.clone(), paused(json!({}))], 0).unwrap(),
        "all automations are paused until `lpm automations resume-all`"
    );
    assert!(list_note(&[paused(json!({ "until": 7200 }))], 0)
        .unwrap()
        .starts_with("all automations are paused and resume in 2h;"));
    assert!(list_note(&[paused(json!({ "until": 5 }))], 5)
        .unwrap()
        .contains("resume in a moment"));
}
