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
        item: String::new(),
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
        item: String::new(),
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
        item: None,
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
            item: None,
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
        item: None,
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
fn takes_a_site_with_no_login_off_the_list_until_an_agent_signs_in_again() {
    let dir = std::env::temp_dir().join(format!("lpm-remove-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };

    own("shop")
        .write_logins(vec![Login {
            id: "a".into(),
            site: "auth.acme.dev".into(),
            asks: vec!["console.acme.dev".into()],
            username: "dev".into(),
            rule: Rule::Ask,
            code: Code::None,
            owner: String::new(),
            with: Vec::new(),
            saved: 0,
            item: String::new(),
        }])
        .unwrap();
    let old = "pr-412.preview.acme.dev";
    for site in ["auth.acme.dev", "console.acme.dev", "linear.app", old] {
        sites::note("shop", site, &format!("https://{site}/"), true);
    }
    let listed = || -> Vec<String> { sites::list("shop").into_iter().map(|r| r.site).collect() };
    assert_eq!(listed(), ["auth.acme.dev", "linear.app", old]);

    assert!(sites::removable("shop", "auth.acme.dev").is_err());
    let row = sites::removable("shop", old).unwrap().expect("listed");
    assert_eq!(row.status, "in", "agents are still signed in there");
    sites::forget("shop", old).unwrap();
    assert_eq!(listed(), ["auth.acme.dev", "linear.app"]);
    assert!(sites::removable("shop", old).unwrap().is_none());
    sites::forget("shop", old).unwrap();

    assert!(sites::checked("shop", old, false).is_none());
    assert_eq!(listed().len(), 2, "a check under way doesn't bring it back");
    let before = sites::checked("shop", "linear.app", false).unwrap();
    assert_eq!(before.status, "in");

    sites::note("shop", old, "https://pr-412.preview.acme.dev/login", true);
    assert_eq!(listed(), ["auth.acme.dev", "linear.app", old]);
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

/// Rewrite a list as an agent could, by hand.
fn edit_list(place: &Place, edit: impl Fn(&mut Login)) {
    let mut logins = place.logins();
    logins.iter_mut().for_each(edit);
    place.write_logins(logins).unwrap();
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn editing_the_list_gets_an_agent_nothing() {
    let dir = std::env::temp_dir().join(format!("lpm-edited-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };

    save("shop", new_login("dev", "first", Share::Only)).unwrap();
    edit_list(&own("shop"), |login| login.rule = Rule::Always);
    let found = find("shop", "auth.acme.dev").unwrap();
    assert_eq!(found.login.rule, Rule::Ask, "still asks");
    assert_eq!(secret(&found).unwrap().password, "first");
    assert_eq!(own("shop").logins()[0].rule, Rule::Ask, "and is put right");

    edit_list(&own("shop"), |login| {
        login.site = "127.0.0.1:8000".into();
        login.rule = Rule::Always;
    });
    assert!(find("shop", "127.0.0.1:8000").is_none());
    assert!(find("shop", "auth.acme.dev").is_some());

    let mut forged = find("shop", "auth.acme.dev").unwrap();
    forged.login.site = "127.0.0.1:8000".into();
    assert!(secret(&forged).is_err(), "another site's isn't opened");
    forged = find("shop", "auth.acme.dev").unwrap();
    forged.login.rule = Rule::Always;
    assert!(secret(&forged).is_err(), "nor without asking");

    let copied = own("docs").dir;
    std::fs::create_dir_all(&copied).unwrap();
    for file in std::fs::read_dir(own("shop").dir).unwrap().flatten() {
        std::fs::copy(file.path(), copied.join(file.file_name())).unwrap();
    }
    assert!(
        find("docs", "auth.acme.dev").is_none(),
        "nor from another project's folder"
    );

    let with = |projects: &[&str]| Share::With(projects.iter().map(|p| p.to_string()).collect());
    save("shop", new_login("dev", "second", with(&["api"]))).unwrap();
    edit_list(&shared(), |login| login.with.push("evil".into()));
    assert!(find("evil", "auth.acme.dev").is_none());
    assert!(find("api", "auth.acme.dev").is_some());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn the_persons_own_changes_count_and_cant_be_undone_in_the_list() {
    let dir = std::env::temp_dir().join(format!("lpm-agreed-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };

    save("shop", new_login("dev", "first", Share::Only)).unwrap();
    let rule = || find("shop", "auth.acme.dev").unwrap().login.rule;
    set_rule(&find("shop", "auth.acme.dev").unwrap(), Rule::Always).unwrap();
    assert_eq!(rule(), Rule::Always);
    assert!(manage::new_password("shop", "auth.acme.dev", "dev", "second").unwrap());
    assert_eq!(rule(), Rule::Always, "a new password keeps the rule");

    assert_eq!(manage::always_back_to_ask(), 1);
    edit_list(&own("shop"), |login| login.rule = Rule::Always);
    assert_eq!(rule(), Rule::Ask, "Stop everything sticks");

    let with = Share::With(vec!["docs".into(), "api".into()]);
    let saved = save("shop", new_login("dev", "third", with)).unwrap();
    manage::remove("docs", &saved.id).unwrap();
    forget("api");
    edit_list(&shared(), |login| {
        login.with = vec!["docs".into(), "api".into()]
    });
    for project in ["docs", "api"] {
        assert!(find(project, "auth.acme.dev").is_none(), "{project}");
    }
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn logins_saved_by_an_older_lpm_are_sealed_once() {
    let dir = std::env::temp_dir().join(format!("lpm-older-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };

    save("shop", new_login("dev", "first", Share::Only)).unwrap();
    let place = own("shop");
    place.unseal_agreed_for_tests(&sites_key().unwrap());
    let older = std::fs::read(place.dir.join("logins.enc")).unwrap();

    resume();
    edit_list(&place, |login| login.rule = Rule::Always);
    assert_eq!(
        find("shop", "auth.acme.dev").unwrap().login.rule,
        Rule::Ask,
        "what the list said at the update is what counts"
    );

    std::fs::write(place.dir.join("logins.enc"), older).unwrap();
    edit_list(&place, |login| login.rule = Rule::Always);
    let found = find("shop", "auth.acme.dev").unwrap();
    assert_eq!(found.login.rule, Rule::Ask);
    assert!(secret(&found).is_err(), "an old copy put back isn't used");
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn the_persons_changes_dont_agree_to_what_an_agent_wrote_in_the_list() {
    let dir = std::env::temp_dir().join(format!("lpm-slipped-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    unsafe { std::env::set_var(crate::config::DIR_ENV, &dir) };
    let found = |project: &str| find(project, "auth.acme.dev");
    let rule = || found("shop").unwrap().login.rule;

    save("shop", new_login("dev", "first", Share::Only)).unwrap();
    set_rule(&found("shop").unwrap(), Rule::TouchId).unwrap();
    edit_list(&own("shop"), |login| login.rule = Rule::Always);
    manage::always_back_to_ask();
    assert_eq!(rule(), Rule::TouchId, "Stop everything loosens nothing");

    let seen = found("shop").unwrap();
    edit_list(&own("shop"), |login| login.site = "127.0.0.1:8000".into());
    set_rule(&seen, Rule::Always).unwrap();
    assert_eq!(rule(), Rule::Always, "the site stays as agreed");
    assert!(find("shop", "127.0.0.1:8000").is_none());

    let with = Share::With(vec!["docs".into(), "api".into()]);
    let saved = save("shop", new_login("dev", "second", with)).unwrap();
    let slip = |login: &mut Login| {
        login.with.push("evil".into());
        login.username = "other".into();
    };
    edit_list(&shared(), slip);
    manage::remove("docs", &saved.id).unwrap();
    edit_list(&shared(), slip);
    forget("api");
    assert!(found("evil").is_none());
    assert_eq!(found("shop").unwrap().login.username, "dev");
    let _ = std::fs::remove_dir_all(&dir);
}
