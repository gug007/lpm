use super::*;

fn entry(value: &str) -> StatusEntry {
    StatusEntry {
        key: "pane".into(),
        value: value.into(),
        ..Default::default()
    }
}

#[test]
fn counts_statuses_by_value() {
    let entries = [entry("Running"), entry("Waiting"), entry("Running")];
    let counts = count_by_value(&entries);
    assert_eq!(counts.get("Running"), Some(&2));
    assert_eq!(counts.get("Waiting"), Some(&1));
    assert_eq!(counts.get("Done"), None);
}

#[test]
fn agent_summary_is_compact_and_sorted() {
    let counts = count_by_value(&[entry("Waiting"), entry("Running"), entry("Running")]);
    assert_eq!(agent_summary(&counts, 0), "2 running, 1 waiting");
    assert_eq!(agent_summary(&counts, 1), "1 paused, 1 running, 1 waiting");
    assert_eq!(agent_summary(&counts, 2), "2 paused, 1 waiting");
}

#[test]
fn remote_project_row_shows_its_ssh_dir_like_the_app() {
    let dir = tempfile::tempdir().unwrap();
    let ctx = Ctx {
        lpm_dir: dir.path().to_path_buf(),
        socket_override: Some(dir.path().join("none.sock")),
    };
    std::fs::create_dir_all(ctx.projects_dir()).unwrap();
    std::fs::write(
        ctx.project_path("api"),
        "root: /local/stray\nssh:\n  host: h\n  user: u\n  dir: ~/code/api\nservices:\n  api: run-api\n",
    )
    .unwrap();
    std::fs::write(
        ctx.project_path("web"),
        "root: /srv/web\nservices:\n  web: run-web\n",
    )
    .unwrap();

    std::fs::write(ctx.settings_path(), r#"{"archivedProjects":{"web":1}}"#).unwrap();

    let rows = collect_rows(&ctx, &HashSet::new());
    let json = render_json(&rows);

    assert_eq!(json["projects"][0]["archived"], false);
    assert_eq!(json["projects"][1]["archived"], true);
    assert_eq!(json["projects"][0]["name"], "api");
    assert_eq!(json["projects"][0]["root"], "~/code/api");
    assert_eq!(json["projects"][1]["root"], "/srv/web");
    assert!(render_human(&Style { on: false }, &rows).contains("~/code/api"));
}

const PLAIN: Style = Style { on: false };

fn row(name: &str) -> Row {
    Row {
        name: name.into(),
        label: String::new(),
        root: format!("/code/{name}"),
        is_remote: false,
        parent_name: String::new(),
        worktree: false,
        archived: false,
        running: false,
        work_status: None,
        services_running: 0,
        services_total: 0,
        exited: Vec::new(),
        agents: None,
        paused: 0,
        error: None,
        problem: None,
    }
}

#[test]
fn a_crashed_service_is_named_with_its_exit_code() {
    let crashed = |codes: &[(&str, i32)]| Row {
        running: true,
        services_running: 1,
        services_total: 5,
        exited: codes
            .iter()
            .map(|(name, code)| (name.to_string(), *code))
            .collect(),
        ..row("shop")
    };
    let shown = |codes| render_human(&PLAIN, &[crashed(codes)]);
    assert_eq!(shown(&[]), "●  shop  1/5 services  /code/shop\n");
    assert_eq!(
        shown(&[("worker", 1)]),
        "●  shop  1/5 services  worker exited (1)  /code/shop\n"
    );
    assert_eq!(
        shown(&[("a", 1), ("b", 137), ("c", 2), ("d", 0)]),
        "●  shop  1/5 services  a exited (1), b exited (137), 2 more exited  /code/shop\n"
    );
    let json = render_json(&[crashed(&[("worker", 1)])]);
    assert_eq!(
        json["projects"][0]["exited"],
        json!([{"service": "worker", "exitCode": 1}])
    );
    assert_eq!(json["projects"][0]["servicesRunning"], 1);
}

#[test]
fn a_work_status_shows_after_the_name_with_its_note_below() {
    let status = |yaml: &str| WorkStatus::read(Some(serde_norway::from_str(yaml).unwrap()));
    let rows = [
        Row {
            label: "Invoice emails".into(),
            work_status: status("state: blocked\nnote: needs the Stripe test key"),
            ..row("shop-invoices")
        },
        Row {
            work_status: status("state: custom\nlabel: Review"),
            ..row("shop-search")
        },
    ];
    assert_eq!(
        render_human(&PLAIN, &rows),
        "○  shop-invoices  Invoice emails  Blocked  /code/shop-invoices\n     \
         needs the Stripe test key\n○  shop-search  Review  /code/shop-search\n"
    );
    let json = render_json(&rows);
    assert_eq!(json["projects"][0]["workStatus"]["state"], "blocked");
    assert_eq!(
        json["projects"][0]["workStatus"]["note"],
        "needs the Stripe test key"
    );
    assert_eq!(json["projects"][1]["workStatus"]["label"], "Review");
}

#[test]
fn archived_projects_are_counted_and_listed_apart() {
    let archived = |name: &str| Row {
        archived: true,
        ..row(name)
    };
    let one = [row("shop"), archived("blog")];
    assert_eq!(
        render_human(&PLAIN, &one),
        "○  shop  /code/shop\n\n1 archived project not shown. lpm list --archived shows it.\n"
    );
    assert_eq!(
        render_human(&PLAIN, &[archived("a"), archived("b")]),
        "2 archived projects not shown. lpm list --archived shows them.\n"
    );
    assert_eq!(
        render_human(&PLAIN, &[row("shop")]),
        "○  shop  /code/shop\n"
    );
    assert_eq!(
        render_archived(&PLAIN, &[archived("blog")]),
        "○  blog  archived  /code/blog\n"
    );
    assert_eq!(render_archived(&PLAIN, &[]), "no archived projects\n");
    assert_eq!(render_json(&one)["projects"].as_array().unwrap().len(), 2);
}

#[test]
fn a_config_error_says_where_it_is_and_the_others_still_show() {
    let dir = tempfile::tempdir().unwrap();
    let ctx = Ctx {
        lpm_dir: dir.path().to_path_buf(),
        socket_override: Some(dir.path().join("none.sock")),
    };
    let repo = dir.path().join("code");
    std::fs::create_dir_all(ctx.projects_dir()).unwrap();
    std::fs::create_dir_all(&repo).unwrap();
    let bad = "name: x\nservices:\n  a:\n    cmd: x\n   port: 1\n";
    std::fs::write(ctx.project_path("bad"), bad).unwrap();
    std::fs::write(repo.join(".lpm.yml"), bad).unwrap();
    std::fs::write(
        ctx.project_path("good"),
        format!("root: {}\n", repo.display()),
    )
    .unwrap();

    let rows = collect_rows(&ctx, &HashSet::new());
    let text = render_human(&PLAIN, &rows);
    let lines: Vec<&str> = text.lines().collect();
    assert!(
        lines[0].starts_with("○  bad  config error on line "),
        "{text}"
    );
    assert!(
        lines[1].ends_with("bad.yml") && lines[1].starts_with("     "),
        "{text}"
    );
    assert!(lines[2].starts_with("○  good  "), "{text}");
    assert!(lines[3].starts_with("     config error on line "), "{text}");
    assert!(lines[4].ends_with(".lpm.yml"), "{text}");

    let json = render_json(&rows);
    let error = config::resolve_project(&ctx, "bad").err().unwrap();
    assert_eq!(json["projects"][0]["error"], error);
    assert!(json["projects"][0]["configError"]["line"].is_u64());
    assert_eq!(json["projects"][1]["error"], Value::Null);
}
