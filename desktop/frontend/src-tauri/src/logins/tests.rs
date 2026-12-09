use super::*;

#[test]
fn suggests_touch_id_for_mail_money_and_big_accounts() {
    for host in [
        "accounts.google.com",
        "mail.proton.me",
        "www.mybank.com",
        "billing.acme.dev",
        "github.com",
    ] {
        assert!(sensitive(host), "{host}");
    }
    for host in [
        "console.acme.dev",
        "localhost:3000",
        "display.dev",
        "linear.app",
    ] {
        assert!(!sensitive(host), "{host}");
    }
}

#[test]
fn a_login_serves_its_site_and_the_sites_it_was_asked_for_by() {
    let login = Login {
        id: "a".into(),
        site: "auth.acme.dev".into(),
        asks: vec!["console.acme.dev".into()],
        username: "dev".into(),
        rule: Rule::Ask,
        code: Code::None,
        owner: "storefront".into(),
        with: vec!["docs".into()],
        saved: 0,
    };
    assert!(login.serves("auth.acme.dev") && login.serves("console.acme.dev"));
    assert!(!login.serves("evil-acme.dev"));
    assert!(shares_with(&login, "storefront") && shares_with(&login, "docs"));
    assert!(!shares_with(&login, "api"));
}

#[test]
fn a_login_for_every_project_stays_off_a_paired_servers() {
    let login = Login {
        id: "a".into(),
        site: "github.com".into(),
        asks: Vec::new(),
        username: "dev".into(),
        rule: Rule::Always,
        code: Code::None,
        owner: "storefront".into(),
        with: vec![EVERYONE.into()],
        saved: 0,
    };
    assert!(shares_with(&login, "docs"));
    assert!(!shares_with(&login, "peer-ab12cd34-docs"));
}

fn new_login(username: &str, password: &str, share: Share) -> NewLogin {
    NewLogin {
        site: "Auth.acme.dev".into(),
        asks: vec!["console.acme.dev".into()],
        username: username.into(),
        password: Zeroizing::new(password.into()),
        totp: Some(totp::Totp::parse("JBSWY3DPEHPK3PXP").unwrap()),
        code: Code::Key,
        rule: Rule::Ask,
        share,
    }
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn saves_shares_opens_and_forgets_logins() {
    let dir = std::env::temp_dir().join(format!("lpm-logins-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };

    save("shop", new_login(" dev@acme.dev ", "first", Share::Only)).unwrap();
    let found = find("shop", "console.acme.dev").expect("found by the site the agent asked for");
    assert!(!found.shared);
    assert_eq!(found.login.username, "dev@acme.dev");
    assert_eq!(found.login.site, "auth.acme.dev");
    let secret = secret(&found).unwrap();
    assert_eq!(secret.password, "first");
    assert!(secret.totp.is_some());
    assert!(
        find("docs", "auth.acme.dev").is_none(),
        "another project's own login"
    );

    let moved = save(
        "shop",
        new_login("dev@acme.dev", "second", Share::With(vec!["docs".into()])),
    )
    .unwrap();
    assert_eq!(
        moved.id, found.login.id,
        "replaces the same site and username"
    );
    assert!(
        own("shop").logins().is_empty(),
        "moved out of the project's own logins"
    );
    let from_docs = find("docs", "auth.acme.dev").expect("shared with docs");
    assert!(from_docs.shared);
    assert_eq!(super::secret(&from_docs).unwrap().password, "second");
    assert!(
        find("api", "auth.acme.dev").is_none(),
        "not shared with api"
    );
    assert!(
        find("shop", "auth.acme.dev").is_some_and(|f| f.shared),
        "the owner still has it"
    );

    set_rule(&from_docs, Rule::Always).unwrap();
    assert_eq!(
        find("shop", "auth.acme.dev").unwrap().login.rule,
        Rule::Always
    );

    let never = save(
        "api",
        NewLogin {
            rule: Rule::Myself,
            password: Zeroizing::new(String::new()),
            ..new_login("ops", "", Share::Only)
        },
    )
    .unwrap();
    assert_eq!(never.code, Code::None);
    assert!(
        super::secret(&find("api", "auth.acme.dev").unwrap()).is_err(),
        "keeps no password"
    );

    forget("docs");
    assert!(find("docs", "auth.acme.dev").is_none());
    forget("shop");
    assert!(find("shop", "auth.acme.dev").is_none());
    assert!(
        shared().logins().is_empty(),
        "the owner's shared login went with it"
    );
    assert!(shared().sealed().unwrap().is_empty(), "and its password");

    let text = std::fs::read_to_string(dir.join("sites/api/sites.json")).unwrap();
    assert!(!text.contains("first") && !text.contains("second"));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn lists_sites_and_changes_logins_by_hand() {
    let dir = std::env::temp_dir().join(format!("lpm-sites-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };

    let saved = save("shop", new_login("dev@acme.dev", "first", Share::Only)).unwrap();
    sites::note(
        "shop",
        "console.acme.dev",
        "https://console.acme.dev/home",
        true,
    );
    activity::record(activity::Entry {
        project: "shop",
        site: "console.acme.dev",
        agent: "Codex",
        result: "signed_in",
        how: "mac",
        login: "own",
    });
    sites::note("shop", "linear.app", "https://linear.app/team", true);
    let rows = sites::list("shop");
    assert_eq!(rows.len(), 2, "{rows:?}");
    assert_eq!(rows[0].site, "auth.acme.dev");
    assert_eq!(rows[0].belongs, "own");
    assert_eq!(
        rows[0].url, "https://console.acme.dev/home",
        "found by the site asked for"
    );
    assert_eq!(rows[0].status, "in");
    assert_eq!(rows[0].last_agent, "Codex");
    assert_eq!(
        (rows[1].site.as_str(), rows[1].belongs),
        ("linear.app", "none")
    );

    sites::mark("shop", "linear.app", false);
    let since = sites::read("shop")[1].out_since;
    assert!(since > 0);
    sites::mark("shop", "linear.app", false);
    assert_eq!(
        sites::read("shop")[1].out_since,
        since,
        "signed out since the first time"
    );

    let change = |share: Share| manage::Change {
        site: "auth.acme.dev".into(),
        username: "ops@acme.dev".into(),
        password: None,
        totp: None,
        code: Code::Key,
        rule: Rule::Always,
        share,
    };
    let edited = manage::edit("shop", &saved.id, change(Share::All)).unwrap();
    assert!(own("shop").logins().is_empty(), "the old one went");
    let found = find("docs", "auth.acme.dev").expect("shared with all projects");
    let kept = secret(&found).unwrap();
    assert_eq!(kept.password, "first", "a password left out stays");
    assert!(kept.totp.is_some(), "and the key");
    let theirs = sites::list("docs");
    assert_eq!((theirs[0].belongs, theirs[0].mine), ("shared", false));
    assert!(
        manage::remove("docs", &edited.id).is_err(),
        "shared with all"
    );

    let edited =
        manage::edit("shop", &edited.id, change(Share::With(vec!["docs".into()]))).unwrap();
    manage::remove("docs", &edited.id).unwrap();
    assert!(
        find("docs", "auth.acme.dev").is_none(),
        "docs stopped using it"
    );
    assert!(find("shop", "auth.acme.dev").is_some());

    sites::all_signed_out();
    assert!(sites::read("shop").iter().all(|s| s.status == "out"));
    assert_eq!(manage::always_back_to_ask(), 1);
    assert_eq!(find("shop", "auth.acme.dev").unwrap().login.rule, Rule::Ask);

    manage::remove("shop", &edited.id).unwrap();
    assert!(find("shop", "auth.acme.dev").is_none());
    assert!(
        shared().sealed().unwrap().is_empty(),
        "its password went too"
    );
    assert_eq!(sites::activity("shop", 10).len(), 1);
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn imports_logins_from_chrome() {
    let dir = std::env::temp_dir().join(format!("lpm-import-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };

    save("shop", new_login("dev@acme.dev", "first", Share::Only)).unwrap();
    let file = "name,url,username,password\n\
        a,https://auth.acme.dev/login,dev@acme.dev,second\n\
        b,https://mail.acme.dev/,me,inbox\n\
        c,https://tools.dev/,me,pw\n";
    for entry in chrome_import::parse(file).unwrap() {
        chrome_import::save("shop", entry, Rule::Always).unwrap();
    }
    let found = find("shop", "auth.acme.dev").unwrap();
    assert_eq!(found.login.rule, Rule::Ask, "a saved login keeps its rule");
    let kept = secret(&found).unwrap();
    assert_eq!(kept.password, "second");
    assert!(kept.totp.is_some(), "and its key");
    let mail = find("shop", "mail.acme.dev").unwrap().login.rule;
    assert_ne!(mail, Rule::Always, "never Always for mail");
    assert_eq!(find("shop", "tools.dev").unwrap().login.rule, Rule::Always);
    assert_eq!(own("shop").logins().len(), 3);
    assert!(
        sites::list("shop").iter().all(|r| r.last_used == 0),
        "an import isn't a sign-in"
    );
    let _ = std::fs::remove_dir_all(&dir);
}
