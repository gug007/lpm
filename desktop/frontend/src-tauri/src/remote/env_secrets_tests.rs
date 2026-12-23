use super::*;

#[test]
fn a_look_tells_where_secrets_can_be_kept_and_what_is_known() {
    let ask = json!({
        "project": "shop", "ask": false,
        "values": ["op://Phone/a/b", "op://Phone/a", "3000"],
    });
    let reply = reply("envSecrets", &ask);
    assert_eq!(reply["ok"], true);
    assert_eq!(reply["stores"]["keychain"], std::env::consts::OS);
    assert_eq!(reply["states"]["op://Phone/a/b"]["state"], "unknown");
    assert_eq!(reply["states"]["op://Phone/a"]["state"], "failed");
    assert!(reply["states"].get("3000").is_none());
}

#[test]
fn a_secret_that_is_refused_is_never_sent_back() {
    let save = json!({ "project": "shop", "reference": "op://Dev/x/y", "secret": "sk_live_1" });
    let reply = reply("envSecretSave", &save);
    assert_eq!(reply["ok"], false);
    assert_eq!(reply["error"], "Give the secret a name.");
    assert!(!reply.to_string().contains("sk_live_1"));
}
