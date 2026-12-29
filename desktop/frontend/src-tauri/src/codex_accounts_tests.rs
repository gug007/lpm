use super::*;

fn account(id: &str, label: &str) -> CodexAccount {
    CodexAccount {
        id: id.into(),
        label: label.into(),
    }
}

fn home(id: &str, dir: &Path) -> CodexHome {
    CodexHome {
        id: id.into(),
        dir: dir.to_path_buf(),
    }
}

fn main_folder(root: &Path) -> PathBuf {
    let main = root.join("main");
    for dir in [
        "skills/review",
        "sessions",
        "plugins/cache/mine/tool",
        "plugins/cache/openai-curated-remote/cloud",
    ] {
        std::fs::create_dir_all(main.join(dir)).unwrap();
    }
    for (file, text) in [
        ("config.toml", "model = \"m\"\n"),
        ("work.config.toml", "model = \"w\"\n"),
        ("hooks.json", "{}"),
        ("auth.json", "{\"OPENAI_API_KEY\":\"main\"}"),
        ("history.jsonl", "{}\n"),
    ] {
        std::fs::write(main.join(file), text).unwrap();
    }
    main
}

#[test]
fn an_account_shares_the_settings_and_keeps_its_own_login_and_conversations() {
    let root = tempfile::tempdir().unwrap();
    let (main, dir) = (main_folder(root.path()), root.path().join("work"));
    ensure_dir_at(&main, &dir).unwrap();

    for shared in ["config.toml", "work.config.toml", "hooks.json"] {
        assert_eq!(
            std::fs::read(dir.join(shared)).unwrap(),
            std::fs::read(main.join(shared)).unwrap(),
            "{shared}"
        );
    }
    assert!(dir.join("skills/review").is_dir());
    assert!(dir.join("plugins/cache/mine/tool").is_dir());
    for own in ["auth.json", "history.jsonl", "AGENTS.md"] {
        assert!(!dir.join(own).exists(), "{own}");
    }
    assert!(!dir.join("plugins/cache/openai-curated-remote").exists());
    std::fs::write(dir.join("sessions/a"), "").unwrap();
    assert!(!main.join("sessions/a").exists());

    std::fs::write(main.join("AGENTS.md"), "be brief").unwrap();
    std::fs::write(dir.join("auth.json"), "mine").unwrap();
    ensure_dir_at(&main, &dir).unwrap();
    assert_eq!(std::fs::read(dir.join("AGENTS.md")).unwrap(), b"be brief");
    assert_eq!(std::fs::read(dir.join("auth.json")).unwrap(), b"mine");
}

#[test]
fn deleting_an_account_folder_leaves_the_main_one_whole() {
    let root = tempfile::tempdir().unwrap();
    let (main, dir) = (main_folder(root.path()), root.path().join("work"));
    ensure_dir_at(&main, &dir).unwrap();
    config::remove_dir_all_retry(&dir).unwrap();
    assert!(!dir.exists());
    assert!(main.join("skills/review").is_dir());
    assert!(main.join("plugins/cache/mine/tool").is_dir());
    assert!(main.join("config.toml").is_file());
}

#[test]
fn the_list_is_checked_before_it_is_kept() {
    let kept = checked(vec![
        account("work", "  Work "),
        account("work", "Twice"),
        account("home", "Home"),
    ]);
    assert_eq!(
        kept.unwrap(),
        vec![account("work", "Work"), account("home", "Home")]
    );
    for bad in ["", "default", "../up", "a/b"] {
        assert!(checked(vec![account(bad, "X")]).is_err(), "{bad:?}");
    }
    assert!(checked(vec![account("work", " ")]).is_err());
}

#[test]
fn a_damaged_or_missing_list_holds_no_accounts() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join(REGISTRY);
    assert!(registered_at(&path).is_empty());
    std::fs::write(&path, "{ not json").unwrap();
    assert!(registered_at(&path).is_empty());
    std::fs::write(
        &path,
        r#"{"accounts":[{"id":"../x","label":"X"},{"id":"work","label":"Work"}]}"#,
    )
    .unwrap();
    assert_eq!(registered_at(&path), vec![account("work", "Work")]);
}

#[test]
fn an_imported_list_is_added_to_this_computers() {
    let ours = vec![account("work", "Work"), account("home", "Home")];
    let theirs = vec![account("work", "Office"), account("side", "Side")];
    assert_eq!(
        merged(ours, theirs),
        vec![
            account("work", "Office"),
            account("home", "Home"),
            account("side", "Side"),
        ]
    );
}

#[test]
fn only_a_folder_lpm_made_is_an_accounts() {
    assert!(is_account_dir(Path::new("/h/.lpm/codex-accounts/work")));
    assert!(!is_account_dir(Path::new("/h/.codex")));
    assert!(!is_account_dir(Path::new("/h/.lpm/codex-accounts")));
    assert!(!is_account_dir(Path::new("/")));
}

#[test]
fn a_conversation_is_found_in_the_folder_it_began_in() {
    let root = tempfile::tempdir().unwrap();
    let homes = [
        home(MAIN_LOGIN, &root.path().join("main")),
        home("work", &root.path().join("work")),
    ];
    let id = uuid::Uuid::new_v4().to_string();
    let compressed = uuid::Uuid::new_v4().to_string();
    let day = homes[1].dir.join("sessions/2026/12/21");
    std::fs::create_dir_all(&day).unwrap();
    std::fs::write(day.join(format!("rollout-2026-{id}.jsonl")), "{}\n").unwrap();
    std::fs::write(day.join(format!("rollout-2026-{compressed}.jsonl.zst")), "").unwrap();
    assert_eq!(holder(&homes, &id).unwrap().id, "work");
    assert_eq!(holder(&homes, &compressed).unwrap().id, "work");
    let later = uuid::Uuid::new_v4().to_string();
    assert!(holder(&homes, &later).is_none());
    std::fs::write(day.join(format!("rollout-2026-{later}.jsonl")), "{}\n").unwrap();
    assert_eq!(
        holder(&homes, &later).unwrap().id,
        "work",
        "its first prompt came right after a look"
    );
    assert!(holder(&homes, "../escape").is_none());
    assert!(
        holder(&homes[..1], &id).is_none(),
        "the account was removed"
    );
}

#[test]
fn two_logins_of_one_account_say_so() {
    let login = |identity: Option<&str>| Login {
        signed_in: identity.is_some(),
        identity: identity.map(str::to_string),
        ..Default::default()
    };
    let rows = statuses(
        &[
            account("work", "Work"),
            account("again", "Again"),
            account("out", "Out"),
            account("gone", "Gone"),
        ],
        "Personal",
        BTreeMap::from([
            (MAIN_LOGIN.into(), login(Some("u:1"))),
            ("work".into(), login(Some("u:2"))),
            ("again".into(), login(Some("u:1"))),
            ("out".into(), login(None)),
            ("gone".into(), login(None)),
        ]),
    );
    let names: Vec<_> = rows.iter().map(|r| r["label"].as_str()).collect();
    assert_eq!(
        names,
        vec![
            Some("Personal"),
            Some("Work"),
            Some("Again"),
            Some("Out"),
            Some("Gone")
        ]
    );
    let same: Vec<_> = rows.iter().map(|r| r["sameAs"].as_str()).collect();
    assert_eq!(same, vec![None, None, Some("default"), None, None]);
    assert_eq!(rows[1]["signedIn"], true);
    assert_eq!(rows[3]["signedIn"], false);
}

#[test]
fn a_list_from_before_the_main_login_had_a_name_still_reads() {
    let old: Registry =
        serde_json::from_str(r#"{"accounts":[{"id":"work","label":"Work"}]}"#).unwrap();
    assert_eq!(old.main_label, "");
    let named = Registry {
        main_label: "Personal".into(),
        ..old
    };
    let saved = serde_json::to_value(&named).unwrap();
    assert_eq!(saved["mainLabel"], "Personal");
    assert_eq!(saved["accounts"][0]["id"], "work");
}
