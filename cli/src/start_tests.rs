use super::*;
use crate::start_set::tests::{names, shop};

#[test]
fn says_what_is_missing_and_what_sorts_it_out() {
    let items = [
        json!({"title": "Packages aren't installed", "detail": "web needs them to run.", "command": "npm install"}),
        json!({"title": "There's no .env file", "detail": "", "command": null}),
    ];
    assert_eq!(
        warning("portal", &items).unwrap(),
        "warning: portal may not run as it is:\n  - Packages aren't installed\n    web needs them to run.\n    npm install\n  - There's no .env file"
    );
    assert_eq!(warning("portal", &[]), None);
}

#[test]
fn a_mistyped_profile_is_refused_with_the_declared_ones() {
    let declared = std::collections::BTreeMap::from([
        ("backend".to_string(), vec!["api".to_string()]),
        (
            "full".to_string(),
            vec!["api".to_string(), "web".to_string()],
        ),
    ]);
    assert_eq!(unknown_profile("shop", "backend", &declared), None);
    assert_eq!(unknown_profile("shop", "default", &declared), None);
    assert_eq!(
        unknown_profile("shop", "nope", &declared).unwrap(),
        "no profile \"nope\" in shop\nprofiles: backend, full"
    );
    assert_eq!(
        unknown_profile("shop", "nope", &Default::default()).unwrap(),
        "no profile \"nope\" in shop\nprofiles: (none)"
    );
}

#[test]
fn no_app_finds_nothing() {
    let dir = tempfile::tempdir().unwrap();
    let ctx = Ctx {
        lpm_dir: dir.path().to_path_buf(),
        socket_override: None,
    };
    assert!(missing(&ctx, "'portal'").is_empty());
}

const PLAIN: Style = Style { on: false };

#[test]
fn each_started_service_has_its_address() {
    let services = |list: &[(&str, i64)]| -> Vec<(String, i64)> {
        list.iter()
            .map(|(name, port)| (name.to_string(), *port))
            .collect()
    };
    let backend = services(&[("api", 24010), ("worker", 0)]);
    assert_eq!(
        lines(&PLAIN, false, &backend, &["web".into()]),
        "  api     http://localhost:24010\n  worker\n  not started: web\n"
    );
    assert_eq!(
        lines(
            &PLAIN,
            false,
            &services(&[("notebook", 24030), ("trainer", 0)]),
            &[]
        ),
        "  notebook  http://localhost:24030\n  trainer\n"
    );
    assert_eq!(
        lines(&PLAIN, true, &services(&[("api", 80)]), &[]),
        "  api     port 80\n"
    );
    assert_eq!(lines(&PLAIN, false, &[], &[]), "");
}

#[test]
fn the_session_says_what_was_started() {
    let (_dir, _ctx, shop) = shop();
    let panes = |v| serde_json::from_value::<Vec<Pane>>(v).unwrap();
    let on = panes(json!([{"id": "%1", "service": "worker"}, {"id": "%2", "service": "api"}]));
    assert_eq!(
        started(&shop, &on),
        (
            vec![("api".into(), 24010), ("worker".into(), 0)],
            vec!["web".into()]
        )
    );
    assert_eq!(
        started(&shop, &panes(json!([{"id": "%1"}]))),
        (vec![], vec![])
    );
}

#[test]
fn a_running_project_is_left_alone_and_named() {
    let (_dir, _ctx, shop) = shop();
    let up = |running: &[&str], ended: &[&str]| Up {
        running: names(running),
        ended: names(ended),
    };
    let text = |up: Up| already_text(&PLAIN, &shop, &Pick::Default, &up);
    assert_eq!(
        text(up(&["api", "web", "worker"], &[])),
        "shop is already running: api, web, worker. Nothing was restarted.\n\
         To restart one: lpm service web restart -p shop\n"
    );
    assert_eq!(
        text(up(&["api", "worker"], &[])),
        "shop is already running: api, worker. Nothing was restarted.\n\
         Not running: web. To start one: lpm service web start -p shop\n\
         To restart one: lpm service api restart -p shop\n"
    );
    assert_eq!(
        text(up(&["api", "web"], &["worker"])),
        "started worker again in shop. Nothing else was restarted.\n"
    );
}
