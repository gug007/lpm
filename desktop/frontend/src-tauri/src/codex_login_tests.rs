use super::*;
use serde_json::json;

fn jwt(claims: Value) -> String {
    let part = |v: &Value| {
        base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(serde_json::to_vec(v).unwrap())
    };
    format!("{}.{}.sig", part(&json!({ "alg": "none" })), part(&claims))
}

fn home_with(auth: &str) -> tempfile::TempDir {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(dir.path().join("auth.json"), auth).unwrap();
    dir
}

#[test]
fn a_chatgpt_login_names_its_email_plan_and_account() {
    let token = jwt(json!({
        "email": "me@example.com",
        AUTH_CLAIM: {
            "chatgpt_plan_type": "plus",
            "chatgpt_user_id": "user-1",
            "chatgpt_account_id": "ws-claim",
        },
    }));
    let auth = json!({
        "auth_mode": "chatgpt",
        "OPENAI_API_KEY": null,
        "tokens": { "id_token": token, "access_token": "a", "account_id": "ws-1" },
    });
    let home = home_with(&auth.to_string());
    assert_eq!(
        login_at(home.path()),
        Login {
            signed_in: true,
            email: "me@example.com".into(),
            plan: "Plus".into(),
            identity: Some("user-1:ws-1".into()),
        }
    );
}

#[test]
fn an_email_only_in_the_profile_is_found() {
    let token = jwt(json!({ PROFILE_CLAIM: { "email": "me@example.com" } }));
    let login = login_of(&json!({ "tokens": { "id_token": token } }));
    assert_eq!(login.email, "me@example.com");
    assert_eq!(login.identity, None);
    assert!(login.signed_in);
}

#[test]
fn an_api_key_counts_as_signed_in_without_an_account() {
    let login = login_of(&json!({ "OPENAI_API_KEY": "sk-test" }));
    assert!(login.signed_in);
    assert_eq!(login.plan, "API key");
    assert!(login.email.is_empty() && login.identity.is_none());
}

#[test]
fn nothing_signed_in_reads_as_signed_out() {
    let empty = tempfile::tempdir().unwrap();
    assert_eq!(login_at(empty.path()), Login::default());
    for auth in ["", "not json", "{}", r#"{"OPENAI_API_KEY":""}"#] {
        let home = home_with(auth);
        assert!(!login_at(home.path()).signed_in, "{auth:?}");
    }
}

#[test]
fn only_a_keychain_setting_asks_codex_itself() {
    let dir = tempfile::tempdir().unwrap();
    let config = dir.path().join("config.toml");
    assert!(!keeps_logins_in_keychain(dir.path()));
    for (store, expected) in [("keyring", true), ("auto", true), ("file", false)] {
        std::fs::write(
            &config,
            format!("cli_auth_credentials_store = \"{store}\"\n"),
        )
        .unwrap();
        assert_eq!(keeps_logins_in_keychain(dir.path()), expected, "{store}");
    }
}

#[test]
fn plans_read_the_way_codex_names_them() {
    for (raw, label) in [
        ("plus", "Plus"),
        ("prolite", "Pro"),
        ("pro", "Pro (More)"),
        ("self_serve_business_usage_based", "Business"),
        ("enterprise_cbp_automation", "Enterprise"),
        ("edu_plus", "Edu Plus"),
        ("something_new", "Something New"),
    ] {
        assert_eq!(plan_label(raw), label);
    }
}
