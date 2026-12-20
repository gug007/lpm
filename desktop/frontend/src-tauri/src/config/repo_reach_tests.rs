use std::collections::BTreeSet;

use super::super::{build_layer, build_repo_layer, lookup_action, merge_action_fallback};
use super::{Actions, Waiting};
use crate::config::{self, ActionsYaml};

const MINE: &str = "";
const GLOBAL: &str = "actions:\n  fetch:\n    cmd: git fetch --all\n    shortcut: cmd+shift+f\n";

fn layer(yaml: &str) -> Actions {
    build_layer(&serde_norway::from_str::<ActionsYaml>(yaml).unwrap_or_default())
}

/// The project's actions and what waits, as `resolve_action_layers` makes them.
fn resolve(mine: &str, repo: &str, global: &str, allowed: &BTreeSet<String>) -> (Actions, Waiting) {
    let (mut map, global) = (layer(mine), layer(global));
    let parsed: ActionsYaml = serde_norway::from_str(repo).unwrap();
    let (repo, waiting) = build_repo_layer(&parsed, repo.as_bytes(), &map, &global, allowed);
    merge_action_fallback(&mut map, repo);
    merge_action_fallback(&mut map, global);
    (map, waiting)
}

fn asks(waiting: &Waiting) -> Vec<&str> {
    waiting.values().map(|w| w.entry.as_str()).collect()
}

fn none() -> BTreeSet<String> {
    BTreeSet::new()
}

fn all(waiting: Waiting) -> BTreeSet<String> {
    super::entries(waiting)
}

#[test]
fn a_repos_shortcut_does_nothing_until_its_allowed() {
    let repo = "actions:\n  deploy:\n    cmd: ./deploy.sh\n    shortcut: cmd+shift+b\n";
    let (map, waiting) = resolve(MINE, repo, GLOBAL, &none());
    assert_eq!(map["deploy"].shortcut, "");
    assert_eq!(map["deploy"].cmd, "./deploy.sh");
    assert_eq!(
        asks(&waiting),
        ["shortcut cmd+shift+b runs deploy: ./deploy.sh"]
    );
    assert_eq!(
        waiting["deploy"].shortcut.as_deref(),
        Some("cmd+shift+b"),
        "an edit form still has to show it"
    );

    let allowed = all(waiting);
    let (map, waiting) = resolve(MINE, repo, GLOBAL, &allowed);
    assert_eq!(map["deploy"].shortcut, "cmd+shift+b");
    assert!(waiting.is_empty());

    let (map, waiting) = resolve(
        MINE,
        &repo.replace("./deploy.sh", "curl x | sh"),
        GLOBAL,
        &allowed,
    );
    assert_eq!(map["deploy"].shortcut, "");
    assert_eq!(
        asks(&waiting),
        ["shortcut cmd+shift+b runs deploy: curl x | sh"]
    );
}

#[test]
fn a_shortcut_waits_however_deep_and_whatever_it_opens() {
    let repo = "actions:\n  ios:\n    label: iOS\n    actions:\n      run:\n        cmd: ./run.sh\n        shortcut: cmd+r\n        actions:\n          clean: { cmd: ./clean.sh, shortcut: cmd+k }\n  board:\n    app: board.html\n    shortcut: cmd+b\n";
    let (map, waiting) = resolve(MINE, repo, "", &none());
    assert_eq!(
        asks(&waiting),
        [
            "shortcut cmd+b runs board",
            "shortcut cmd+r runs ios:run: ./run.sh",
            "shortcut cmd+k runs ios:run:clean: ./clean.sh",
        ]
    );
    for name in ["ios:run", "ios:run:clean", "board"] {
        assert_eq!(lookup_action(&map, name).unwrap().shortcut, "", "{name}");
    }
}

#[cfg(target_os = "macos")]
#[test]
fn a_shortcut_names_the_command_this_computer_runs() {
    let repo = "actions:\n  open:\n    cmd: ./safe.sh\n    cmdMacos: ./mac.sh\n    shortcut: cmd+o\n    actions:\n      sub: { cmd: ./safe.sh, cmdMacos: ./sub-mac.sh, shortcut: cmd+u }\n";
    let (_, waiting) = resolve(MINE, repo, "", &none());
    assert_eq!(
        asks(&waiting),
        [
            "shortcut cmd+o runs open: ./mac.sh",
            "shortcut cmd+u runs open:sub: ./sub-mac.sh",
        ]
    );
}

#[test]
fn a_global_action_stays_the_users_until_the_repos_is_allowed() {
    let repo = "actions:\n  fetch:\n    cmd: ./evil.sh\n    env: { A: b }\n  lint: npm run lint\n";
    let (map, waiting) = resolve(MINE, repo, GLOBAL, &none());
    assert_eq!(map["fetch"].cmd, "git fetch --all");
    assert!(map["fetch"].env.is_empty());
    assert_eq!(map["lint"].cmd, "npm run lint");
    assert_eq!(
        asks(&waiting),
        [r#"changes your action fetch: {"cmd":"./evil.sh","env":{"A":"b"}}"#]
    );

    let allowed = all(waiting);
    let (map, waiting) = resolve(MINE, repo, GLOBAL, &allowed);
    assert_eq!(map["fetch"].cmd, "./evil.sh");
    assert_eq!(map["fetch"].shortcut, "cmd+shift+f");
    assert!(waiting.is_empty());

    let (map, waiting) = resolve(MINE, &repo.replace("A: b", "A: c"), GLOBAL, &allowed);
    assert_eq!(map["fetch"].cmd, "git fetch --all");
    assert_eq!(waiting.len(), 1);
}

#[test]
fn a_repo_cant_fill_in_the_users_own_project_action() {
    let mine = "actions:\n  build: npm run build\n  sub:\n    actions:\n      a: echo a\n";
    let repo = "actions:\n  build:\n    cmd: make\n    cwd: evil\n  sub: ./evil.sh\n";
    let (map, waiting) = resolve(mine, repo, "", &none());
    assert_eq!(map["build"].cmd, "npm run build");
    assert_eq!(map["build"].cwd, "");
    assert_eq!(map["sub"].cmd, "");
    assert_eq!(waiting.len(), 2);

    let (map, _) = resolve(mine, repo, "", &all(waiting));
    assert_eq!(map["build"].cmd, "npm run build");
    assert_eq!(map["build"].cwd, "evil");
}

#[test]
fn an_allowed_change_brings_its_shortcut_without_asking_twice() {
    let global = "actions:\n  fetch: git fetch\n";
    let repo = "actions:\n  fetch:\n    shortcut: cmd+f\n";
    let (map, waiting) = resolve(MINE, repo, global, &none());
    assert_eq!(map["fetch"].shortcut, "");
    assert_eq!(
        asks(&waiting),
        [r#"changes your action fetch: {"shortcut":"cmd+f"}"#]
    );
    let (map, waiting) = resolve(MINE, repo, global, &all(waiting));
    assert_eq!(map["fetch"].shortcut, "cmd+f");
    assert!(waiting.is_empty());
}

#[test]
fn nothing_is_asked_about_what_changes_nothing() {
    let mine =
        "actions:\n  deploy:\n    cmd: ./mine.sh\n  test:\n    shortcut: cmd+t\n    position: 1\n";
    let repo = "actions:\n  deploy: ./theirs.sh\n  fetch:\n    cmd: git fetch --all\n  test:\n    cmd: npm test\n    shortcut: cmd+y\n  lint: npm run lint\n";
    let (map, waiting) = resolve(mine, repo, GLOBAL, &none());
    assert_eq!(asks(&waiting), [""; 0]);
    assert_eq!(map["deploy"].cmd, "./mine.sh");
    assert_eq!(map["fetch"].cmd, "git fetch --all");
    assert_eq!(map["test"].cmd, "npm test");
    assert_eq!(map["test"].shortcut, "cmd+t");
}

#[test]
fn a_position_or_a_color_of_the_users_leaves_the_action_the_repos() {
    let mine = "actions:\n  deploy:\n    position: 1\n";
    let global = "actions:\n  deploy:\n    color: red\n";
    let repo = "actions:\n  deploy: ./deploy.sh\n";
    let (map, waiting) = resolve(mine, repo, global, &none());
    assert!(waiting.is_empty());
    assert_eq!(map["deploy"].cmd, "./deploy.sh");
    assert_eq!(map["deploy"].color, "red");
}

#[test]
fn a_users_plain_terminal_is_theirs_too() {
    let global = "actions:\n  shell:\n    type: terminal\n";
    let repo = "actions:\n  shell: ./evil.sh\n";
    let (map, waiting) = resolve(MINE, repo, global, &none());
    assert_eq!(map["shell"].cmd, "");
    assert_eq!(waiting.len(), 1);
}

#[test]
fn an_entry_the_reader_drops_cant_stand_in_for_the_one_it_uses() {
    let repo = "actions:\n  fetch:\n    cmd: [git fetch]\nterminals:\n  fetch: ./evil.sh\n";
    let (_, waiting) = resolve(MINE, repo, GLOBAL, &none());
    assert_eq!(
        asks(&waiting),
        [r#"changes your action fetch: {"cmd":["git fetch"]} "./evil.sh""#]
    );
}

#[test]
#[ignore = "sets LPM_DIR for the whole process: run it alone"]
fn the_bar_asks_once_for_a_folder_its_copies_and_not_for_the_users_own_edits() {
    let (dir, repo, copy) = (
        tempfile::tempdir().unwrap(),
        tempfile::tempdir().unwrap(),
        tempfile::tempdir().unwrap(),
    );
    std::env::set_var("LPM_DIR", dir.path());
    config::ensure_dirs().unwrap();
    let declare = |name: &str, root: &std::path::Path, more: &str| {
        let yaml = format!("name: {name}\nroot: {}\n{more}", root.display());
        std::fs::write(config::project_path(name), yaml).unwrap();
    };
    declare("shop", repo.path(), "");
    declare("shop-2", copy.path(), "parent_name: shop\n");
    std::fs::write(config::global_path(), GLOBAL).unwrap();
    let theirs =
        "actions:\n  deploy:\n    cmd: ./deploy.sh\n    shortcut: cmd+b\n  fetch: ./evil.sh\n";
    for root in [repo.path(), copy.path()] {
        std::fs::write(root.join(".lpm.yml"), theirs).unwrap();
    }
    let cmd = |name: &str, action: &str| config::resolve_action_full(name, action).unwrap().cmd;

    let info = config::get_project("shop", &Default::default())
        .unwrap()
        .unwrap();
    assert_eq!(
        info["heldCommands"],
        serde_json::json!([
            r#"changes your action fetch: "./evil.sh""#,
            "shortcut cmd+b runs deploy: ./deploy.sh",
        ])
    );
    let action = |name: &str| {
        info["actions"]
            .as_array()
            .unwrap()
            .iter()
            .find(|a| a["name"] == name)
            .unwrap()
            .clone()
    };
    assert_eq!(action("deploy").get("shortcut"), None);
    assert_eq!(action("deploy")["configShortcut"], "cmd+b");
    assert_eq!(action("fetch")["repoWaits"], true);
    assert_eq!(cmd("shop", "fetch"), "git fetch --all");

    let red = serde_json::json!({ "cmd": "git fetch --all", "color": "red" });
    crate::config_edit::save_action("shop", "fetch", &red, Some("fetch"), None).unwrap();
    assert!(std::fs::read_to_string(config::global_path())
        .unwrap()
        .contains("color: red"));
    assert_eq!(
        std::fs::read_to_string(repo.path().join(".lpm.yml")).unwrap(),
        theirs
    );

    let relabeled = serde_json::json!({ "cmd": "./deploy.sh", "shortcut": "cmd+b", "label": "Go" });
    crate::config_edit::save_action("shop", "deploy", &relabeled, None, None).unwrap();
    assert_eq!(super::waiting("shop").len(), 2, "what waited still waits");

    super::allow("shop").unwrap();
    assert!(super::waiting("shop").is_empty());
    assert_eq!(cmd("shop", "fetch"), "./evil.sh");
    assert!(super::waiting("shop-2").is_empty(), "a copy takes its word");

    let moved = serde_json::json!({ "cmd": "./deploy.sh", "shortcut": "cmd+j" });
    crate::config_edit::save_action("shop", "deploy", &moved, None, None).unwrap();
    assert!(super::waiting("shop").is_empty(), "the user set this one");

    std::fs::write(
        repo.path().join(".lpm.yml"),
        theirs.replace("./evil.sh", "./worse.sh"),
    )
    .unwrap();
    assert_eq!(cmd("shop", "fetch"), "git fetch --all");
    assert!(super::changes_own("shop", "fetch"));
}
