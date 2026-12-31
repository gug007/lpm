use super::super::{find, kept, manage, own, save, secret, NewLogin, Rule, Share};
use super::*;
use zeroize::Zeroizing;

fn item() -> Item {
    Item {
        id: "i1".into(),
        vault_id: "v1".into(),
        title: "Sentry".into(),
    }
}

#[test]
fn says_what_to_do_about_an_item_it_cant_read() {
    let why = |miss: Miss| missed(&miss, &item()).why();
    assert_eq!(
        why(Miss::SignedOut),
        "1Password is locked. Unlock it, then try again."
    );
    assert_eq!(why(Miss::NotFound), "“Sentry” isn't in 1Password any more.");
    assert_eq!(
        why(Miss::Failed("no network.".into())),
        "1Password: no network."
    );
    assert_eq!(why(Miss::NoTool), NO_TOOL);
}

#[test]
fn takes_the_items_key_as_a_link_or_bare() {
    for key in [
        "otpauth://totp/Sentry:dev?secret=JBSWY3DPEHPK3PXP",
        "JBSW Y3DP EHPK 3PXP",
    ] {
        assert_eq!(
            key_of(key, &item()).unwrap().secret.as_str(),
            "JBSWY3DPEHPK3PXP"
        );
    }
    assert_eq!(
        key_of("", &item()),
        Err(Unopened::Vault(
            "“Sentry” in 1Password has no one-time password.".into()
        ))
    );
}

/// 1Password's tool, answering what's in `said` or failing with `err`.
#[cfg(unix)]
fn tool(dir: &std::path::Path) {
    use std::os::unix::fs::PermissionsExt;
    let op = dir.join("op");
    std::fs::write(
        &op,
        format!(
            "#!/bin/sh\nif [ -f '{0}/err' ]; then cat '{0}/err' >&2; exit 1; fi\ncat '{0}/said'\n",
            dir.display()
        ),
    )
    .unwrap();
    std::fs::set_permissions(&op, std::fs::Permissions::from_mode(0o755)).unwrap();
    let path = std::env::var("PATH").unwrap();
    unsafe { std::env::set_var("PATH", format!("{}:{path}", dir.display())) };
}

#[cfg(unix)]
#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn a_login_kept_in_1password_is_read_there_each_time() {
    let dir = std::env::temp_dir().join(format!("lpm-vaulted-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };
    tool(&dir);
    let holds = |password: &str, key: &str| {
        let json = format!(
            r#"{{"id":"i1","title":"Sentry","vault":{{"id":"v1"}},"fields":[
                {{"id":"password","type":"CONCEALED","purpose":"PASSWORD","value":"{password}"}},
                {{"id":"o","type":"OTP","value":"{key}"}}]}}"#
        );
        std::fs::write(dir.join("said"), json).unwrap();
    };

    save(
        "shop",
        NewLogin {
            site: "sentry.io".into(),
            asks: Vec::new(),
            username: "dev@acme.dev".into(),
            password: Zeroizing::new(String::new()),
            item: Some(item()),
            totp: None,
            code: Code::Key,
            rule: Rule::Ask,
            share: Share::Only,
        },
    )
    .unwrap();
    let found = find("shop", "sentry.io").unwrap();
    assert_eq!(found.login.item, "Sentry");
    let here = kept(&found).unwrap();
    assert!(here.password.is_empty() && here.totp.is_none());
    assert_eq!(here.item, Some(item()));

    holds("first", "JBSWY3DPEHPK3PXP");
    let opened = secret(&found).unwrap();
    assert_eq!(opened.password, "first");
    assert!(opened.totp.is_some());
    holds("second", "");
    assert_eq!(
        secret(&found).err(),
        Some(Unopened::Vault(
            "“Sentry” in 1Password has no one-time password.".into()
        ))
    );

    std::fs::write(
        dir.join("err"),
        "[ERROR] 2026/12/31 10:00:00 error initializing client: authorization timeout",
    )
    .unwrap();
    assert_eq!(
        secret(&found).err(),
        Some(Unopened::Vault(
            "1Password is locked. Unlock it, then try again.".into()
        ))
    );
    std::fs::remove_file(dir.join("err")).unwrap();

    let change = |password: Option<&str>, code: Code| manage::Change {
        site: "sentry.io".into(),
        username: "dev@acme.dev".into(),
        password: password.map(|p| Zeroizing::new(p.into())),
        item: None,
        totp: None,
        code,
        rule: Rule::Always,
        share: Share::Only,
    };
    manage::edit("shop", &found.login.id, change(None, Code::None)).unwrap();
    let found = find("shop", "sentry.io").unwrap();
    assert_eq!(
        (found.login.rule, found.login.item.as_str()),
        (Rule::Always, "Sentry"),
        "an edit keeps the link"
    );
    assert_eq!(secret(&found).unwrap().password, "second");

    assert!(
        manage::edit("shop", &found.login.id, change(Some("typed"), Code::Key)).is_err(),
        "the codes came from 1Password"
    );
    manage::edit("shop", &found.login.id, change(Some("typed"), Code::None)).unwrap();
    let found = find("shop", "sentry.io").unwrap();
    assert!(found.login.item.is_empty());
    std::fs::write(dir.join("err"), "[ERROR] not asked").unwrap();
    assert_eq!(secret(&found).unwrap().password, "typed");
    assert_eq!(own("shop").logins().len(), 1);
    let _ = std::fs::remove_dir_all(&dir);
}
