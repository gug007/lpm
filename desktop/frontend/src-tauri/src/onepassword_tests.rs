use super::*;

#[test]
fn the_items_come_by_name_with_their_vault() {
    let json = r#"[
        {"id":"i2","title":"stripe","vault":{"id":"v1","name":"Dev"},"category":"API_CREDENTIAL"},
        {"id":"i1","title":"AWS","vault":{"id":"v1","name":"Dev"}}
    ]"#;
    let items = items_in(json).unwrap();
    assert_eq!(
        items.iter().map(|i| i.title.as_str()).collect::<Vec<_>>(),
        ["AWS", "stripe"]
    );
    assert_eq!(items[0].vault, "Dev");
    assert_eq!(items[0].vault_id, "v1");
}

#[test]
fn a_field_is_a_reference_and_never_its_value() {
    let json = r#"{
        "id":"i1","title":"Stripe","vault":{"id":"v1","name":"Dev"},
        "fields":[
            {"id":"username","type":"STRING","label":"username","value":"me@example.com"},
            {"id":"f9","type":"CONCEALED","label":"secret key","value":"sk_live_9"},
            {"id":"f8","type":"CONCEALED","label":"key (old)","value":"sk_live_8",
             "section":{"id":"s1","label":"Archive"}},
            {"id":"notesPlain","type":"STRING","label":"notesPlain"}
        ]}"#;
    let fields = fields_in(json).unwrap();
    assert_eq!(
        fields
            .iter()
            .map(|f| f.reference.as_str())
            .collect::<Vec<_>>(),
        [
            "op://Dev/Stripe/username",
            "op://Dev/Stripe/secret key",
            "op://Dev/Stripe/Archive/f8",
        ]
    );
    assert_eq!(
        fields.iter().map(|f| f.secret).collect::<Vec<_>>(),
        [false, true, true]
    );
    assert!(!serde_json::to_string(&fields).unwrap().contains("sk_live"));
}

#[test]
fn a_name_1password_cannot_take_is_left_to_its_id() {
    let json = r#"{"id":"i1","title":"A/B","vault":{"id":"v1","name":"Équipe"},
        "fields":[{"id":"password","type":"CONCEALED","label":"password","value":"x"}]}"#;
    assert_eq!(fields_in(json).unwrap()[0].reference, "op://v1/i1/password");
}

#[test]
fn a_failure_is_told_apart_by_what_the_tool_says() {
    assert_eq!(
        why("[ERROR] 2026/12/23 10:00:00 could not read secret 'op://Dev/x/y': \"x\" isn't an item in the \"Dev\" vault."),
        Miss::NotFound
    );
    assert_eq!(
        why("[ERROR] 2026/12/23 10:00:00 You are not currently signed in. Please run `op signin --help`"),
        Miss::SignedOut
    );
    assert_eq!(
        why("[ERROR] 2026/12/23 10:00:00 authorization prompt dismissed, please try again"),
        Miss::SignedOut
    );
    assert_eq!(
        why("[ERROR] 2026/12/23 10:00:00 the server is down"),
        Miss::Failed("the server is down".into())
    );
    assert_eq!(why(""), Miss::Failed("1Password's tool failed.".into()));
}

#[cfg(unix)]
#[test]
fn the_tool_is_run_with_what_it_is_asked_for() {
    let dir = tempfile::tempdir().unwrap();
    let tool = dir.path().join("op");
    let script = r#"#!/bin/sh
case "$3" in
  "op://Dev/Stripe/secret key") printf 'sk_live_1' ;;
  op://Dev/slow/key) exec sleep 20 ;;
  *) echo "[ERROR] 2026/12/23 10:00:00 \"$3\" isn't an item in the \"Dev\" vault" >&2; exit 1 ;;
esac
"#;
    std::fs::write(&tool, script).unwrap();
    crate::fsperm::set_mode(&tool, 0o755).unwrap();
    let read =
        |reference: &str, patience| run(&tool, &["read", "--no-newline", reference], patience);
    let long = Duration::from_secs(10);
    assert_eq!(
        read("op://Dev/Stripe/secret key", long),
        Ok("sk_live_1".into())
    );
    assert_eq!(read("op://Dev/none/key", long), Err(Miss::NotFound));
    assert_eq!(
        read("op://Dev/slow/key", Duration::from_millis(200)),
        Err(Miss::SignedOut)
    );
}
