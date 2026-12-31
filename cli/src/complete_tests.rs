use super::*;

const PROJECT: &str = "\
label: Shop
root: /srv/saas-app
services:
  api:
    cmd: run-api
    port: 8080
  worker: run-worker
profiles:
  backend: [api, worker]
actions:
  deploy:
    label: Deploy
    cmd: ./deploy.sh
    actions:
      production:
        label: Production
        cmd: ./deploy.sh production
";

fn setup() -> (tempfile::TempDir, Ctx) {
    let dir = tempfile::tempdir().unwrap();
    let ctx = Ctx {
        lpm_dir: dir.path().to_path_buf(),
        socket_override: Some(dir.path().join("none.sock")),
    };
    std::fs::create_dir_all(ctx.projects_dir()).unwrap();
    std::fs::write(ctx.project_path("saas-app"), PROJECT).unwrap();
    std::fs::write(ctx.project_path("docs-site"), "root: /srv/docs\n").unwrap();
    std::fs::write(ctx.project_path("old-blog"), "root: /srv/blog\n").unwrap();
    std::fs::write(
        ctx.settings_path(),
        r#"{"archivedProjects":{"old-blog":1}}"#,
    )
    .unwrap();
    (dir, ctx)
}

fn complete(line: &str) -> Next {
    let (_dir, ctx) = setup();
    let mut root = crate::command();
    root.build();
    let words: Vec<String> = line.split(' ').skip(1).map(String::from).collect();
    next(&ctx, &root, &words)
}

fn offered(line: &str) -> Vec<String> {
    match complete(line) {
        Next::Offers(offers) => offers.into_iter().map(|offer| offer.value).collect(),
        Next::Files => panic!("{line}: files"),
    }
}

#[test]
fn a_tab_offers_commands_and_flags() {
    assert_eq!(offered("lpm dupl"), ["duplicate"]);
    assert!(offered("lpm ").contains(&"start".to_string()));
    assert!(offered("lpm automations h").contains(&"history".to_string()));
    let flags = offered("lpm start --");
    assert!(flags.contains(&"--profile".to_string()) && flags.contains(&"--json".to_string()));
    assert!(!offered("lpm start --json --").contains(&"--json".to_string()));
}

#[test]
fn a_tab_offers_the_users_own_names() {
    assert_eq!(offered("lpm start "), ["docs-site", "saas-app"]);
    assert_eq!(offered("lpm start sa"), ["saas-app"]);
    assert_eq!(offered("lpm logs -p saas-app "), ["api", "worker"]);
    assert_eq!(offered("lpm logs -n 5 -psaas-app w"), ["worker"]);
    assert_eq!(offered("lpm start saas-app --profile "), ["backend"]);
    assert_eq!(offered("lpm start saas-app --profile=b"), ["backend"]);
    assert_eq!(
        offered("lpm run --project saas-app deploy"),
        ["deploy", "deploy:production"]
    );
    assert_eq!(offered("lpm service -p saas-app api re"), ["restart"]);
    assert_eq!(offered("lpm unarchive "), ["old-blog"]);
    assert!(offered("lpm start saas-app ").is_empty());
}

#[test]
fn each_name_says_what_it_is() {
    let Next::Offers(offers) = complete("lpm logs -p saas-app ") else {
        panic!()
    };
    assert_eq!(offers[0], Offer::new("api", "port 8080"));
    assert_eq!(offers[1], Offer::new("worker", ""));
}

#[test]
fn a_file_is_left_to_the_shell() {
    for line in [
        "lpm cp ",
        "lpm config apply --file ",
        "lpm config apply --file=",
    ] {
        assert_eq!(complete(line), Next::Files, "{line}");
    }
    assert!(offered("lpm todo add Fix ").is_empty());
}

#[test]
fn every_name_in_the_table_is_an_argument_clap_knows() {
    let mut root = crate::command();
    root.build();
    for (path, id, _) in NAMED.iter().filter(|(path, _, _)| *path != "*") {
        let command = path.split(' ').fold(&root, |command, name| {
            command
                .find_subcommand(name)
                .unwrap_or_else(|| panic!("no command {path}"))
        });
        assert!(
            command.get_arguments().any(|arg| arg.get_id() == id),
            "{path} has no {id}"
        );
    }
}
