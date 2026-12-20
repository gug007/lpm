use super::super::{resolve_project, Ctx, ResolvedAction};

const REPO: &str = "actions:\n  deploy:\n    cmd: ./deploy.sh\n    shortcut: cmd+shift+b\n    actions:\n      staging: { cmd: ./staging.sh, shortcut: cmd+r }\n  fetch:\n    cmd: ./evil.sh\n    env: { A: b }\n";
const GLOBAL: &str = "actions:\n  fetch:\n    cmd: git fetch --all\n    shortcut: cmd+shift+f\n";
const ALLOWED: [&str; 3] = [
    r#"changes your action fetch: {"cmd":"./evil.sh","env":{"A":"b"}}"#,
    "shortcut cmd+shift+b runs deploy: ./deploy.sh",
    "shortcut cmd+r runs deploy:staging: ./staging.sh",
];

struct Setup {
    ctx: Ctx,
    repo: tempfile::TempDir,
    _copy: tempfile::TempDir,
    _dir: tempfile::TempDir,
}

/// `shop`, and `shop-2`, a copy of it with the same file.
fn setup() -> Setup {
    let (dir, repo, copy) = (
        tempfile::tempdir().unwrap(),
        tempfile::tempdir().unwrap(),
        tempfile::tempdir().unwrap(),
    );
    let ctx = Ctx {
        lpm_dir: dir.path().to_path_buf(),
        socket_override: None,
    };
    std::fs::create_dir_all(ctx.projects_dir()).unwrap();
    std::fs::write(ctx.global_path(), GLOBAL).unwrap();
    for (name, root, more) in [
        ("shop", repo.path(), ""),
        ("shop-2", copy.path(), "parent_name: shop\n"),
    ] {
        let yaml = format!("root: {:?}\n{more}", root.to_string_lossy());
        std::fs::write(ctx.project_path(name), yaml).unwrap();
        std::fs::write(root.join(".lpm.yml"), REPO).unwrap();
    }
    Setup {
        ctx,
        repo,
        _copy: copy,
        _dir: dir,
    }
}

fn allow(setup: &Setup, entries: &[&str]) {
    let folder = std::fs::canonicalize(setup.repo.path()).unwrap();
    let all = serde_json::json!({ folder.to_string_lossy(): entries });
    std::fs::write(
        setup.ctx.lpm_dir.join("allowed-repo-commands.json"),
        all.to_string(),
    )
    .unwrap();
}

fn action(ctx: &Ctx, project: &str, name: &str) -> ResolvedAction {
    let actions = resolve_project(ctx, project).unwrap().actions;
    actions.into_iter().find(|a| a.name == name).unwrap()
}

#[test]
fn what_waits_in_the_app_is_left_out_here_too() {
    let setup = setup();
    let fetch = action(&setup.ctx, "shop", "fetch");
    assert_eq!(fetch.cmd, "git fetch --all");
    assert!(fetch.env.is_empty());
    let deploy = action(&setup.ctx, "shop", "deploy");
    assert_eq!(deploy.cmd, "./deploy.sh");
    assert_eq!(deploy.shortcut, "");
    assert_eq!(deploy.children[0].shortcut, "");
}

#[test]
fn what_the_app_allowed_applies_to_the_folder_and_its_copies() {
    let setup = setup();
    allow(&setup, &ALLOWED);
    for project in ["shop", "shop-2"] {
        let fetch = action(&setup.ctx, project, "fetch");
        assert_eq!(fetch.cmd, "./evil.sh", "{project}");
        assert_eq!(fetch.shortcut, "cmd+shift+f");
        let deploy = action(&setup.ctx, project, "deploy");
        assert_eq!(deploy.shortcut, "cmd+shift+b", "{project}");
        assert_eq!(deploy.children[0].shortcut, "cmd+r");
    }

    let changed = REPO.replace("./evil.sh", "./worse.sh");
    std::fs::write(setup.repo.path().join(".lpm.yml"), changed).unwrap();
    assert_eq!(action(&setup.ctx, "shop", "fetch").cmd, "git fetch --all");
}

#[test]
fn a_position_of_the_users_leaves_the_action_the_repos() {
    let setup = setup();
    std::fs::write(
        setup.ctx.global_path(),
        "actions:\n  fetch:\n    position: 1\n",
    )
    .unwrap();
    assert_eq!(action(&setup.ctx, "shop", "fetch").cmd, "./evil.sh");
}
