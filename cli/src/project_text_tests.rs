use super::*;
use crate::config::{self, Ctx};
use crate::project::tests::{empty_project, project_with_content};
use crate::work_status::WorkStatus;
use serde_json::{json, Value};

const PLAIN: Style = Style { on: false };

fn service(name: &str, cmd: &str, port: i64) -> ResolvedService {
    ResolvedService {
        name: name.into(),
        cmd: cmd.into(),
        cwd: String::new(),
        port,
        port_conflict: String::new(),
        env: Default::default(),
        depends_on: Vec::new(),
        ready: None,
        restart_on_crash: false,
    }
}

fn panes(value: Value) -> Vec<Pane> {
    serde_json::from_value(value).unwrap()
}

fn shown<'a>(project: &'a ResolvedProject, panes: &'a [Pane]) -> Shown<'a> {
    Shown {
        project,
        running: !panes.is_empty(),
        panes,
        agents: Some(&[]),
        problem: None,
        profiles: &[],
    }
}

fn status(yaml: &str) -> Option<WorkStatus> {
    WorkStatus::read(Some(serde_norway::from_str(yaml).unwrap()))
}

#[test]
fn a_running_project_is_a_line_for_each_service() {
    let mut p = empty_project();
    p.services = vec![
        service("db", "redis-server", 0),
        service("migrate", "npm run migrate", 0),
        service("search", "npm run search", 0),
        service("worker", "node worker.js", 0),
    ];
    p.services[3].cwd = "/tmp/lpm/apps/jobs".into();
    p.services[3].restart_on_crash = true;
    let since = now_millis() - 3 * 3_600_000 - 5_000;
    let panes = panes(json!([
        {"id": "%1", "service": "db", "started": since},
        {"id": "%2", "service": "worker"},
        {"id": "%3", "service": "migrate", "ended": true, "code": 1},
    ]));
    assert_eq!(
        render(&PLAIN, &shown(&p, &panes), None),
        "lpm  running\n  \
           /tmp/lpm\n\
         \n\
         Services\n  \
           ● db       up 3h       redis-server\n  \
           ○ migrate  exited (1)  npm run migrate\n  \
           ○ search   stopped     npm run search\n  \
           ● worker   running     node worker.js  · in apps/jobs  · restarts on crash\n"
    );
}

#[test]
fn a_stopped_project_leaves_out_what_it_has_nothing_of() {
    let mut p = empty_project();
    p.services = vec![
        service("api", "go run ./cmd/api", 4100),
        service("redis", "redis-server", 0),
    ];
    let text = render(&PLAIN, &shown(&p, &[]), None);
    assert_eq!(
        text,
        "lpm  stopped\n  /tmp/lpm\n\nServices\n  ○ api    :4100  go run ./cmd/api\n  ○ redis         redis-server\n"
    );
    assert_eq!(
        render(&PLAIN, &shown(&empty_project(), &[]), None),
        "lpm  stopped\n  /tmp/lpm\n"
    );
}

#[test]
fn a_service_you_stopped_is_not_called_exited() {
    let mut p = empty_project();
    p.services = vec![
        service("web", "npm run dev", 0),
        service("api", "npm run api", 0),
    ];
    let panes = panes(
        json!([{"id": "%1", "service": "web", "ended": true}, {"id": "%2", "service": "api"}]),
    );
    let text = render(&PLAIN, &shown(&p, &panes), None);
    assert!(text.contains("○ web  stopped "), "{text}");
}

#[test]
fn a_long_command_is_cut_to_the_terminal() {
    let mut p = empty_project();
    p.services = vec![service(
        "web",
        "npm run dev -- --host 0.0.0.0 --port 3000 --open",
        0,
    )];
    p.services[0].cwd = "apps/web".into();
    let text = render(&PLAIN, &shown(&p, &[]), Some(50));
    let line = text.lines().last().unwrap();
    assert_eq!(line, "  ○ web  npm run dev -- --host 0.0…  · in apps/web");
    assert!(line.chars().count() <= 50);
    assert_eq!(one_line("set -e\n  npm ci\n", None), "set -e…");
    assert_eq!(one_line("npm run dev -- --host", Some(0)), "npm run dev…");
}

#[test]
fn profiles_come_in_the_configs_order_with_what_starts_them() {
    let dir = tempfile::tempdir().unwrap();
    let ctx = Ctx {
        lpm_dir: dir.path().to_path_buf(),
        socket_override: None,
    };
    std::fs::create_dir_all(ctx.projects_dir()).unwrap();
    std::fs::write(
        ctx.project_path("docs"),
        "root: /x\nservices:\n  web: a\n  search: b\nprofiles:\n  full: [web, search]\n  default: [web]\n  a b: [search]\n",
    )
    .unwrap();
    let p = config::resolve_project(&ctx, "docs").unwrap();
    let profiles = config::profiles_in_order(&ctx, &p);
    let text = render(
        &PLAIN,
        &Shown {
            profiles: &profiles,
            ..shown(&p, &[])
        },
        None,
    );
    assert!(
        text.ends_with(
            "\nProfiles\n  \
               full     web, search  · lpm start docs --profile full\n  \
               default  web  · lpm start docs\n  \
               a b      search  · lpm start docs --profile 'a b'\n"
        ),
        "{text}"
    );
}

#[test]
fn the_header_says_what_kind_of_project_it_is_and_how_the_work_stands() {
    let mut p = empty_project();
    p.label = "Invoice emails".into();
    p.parent_name = "saas-app".into();
    p.worktree = true;
    p.work_status = status("state: blocked\nnote: needs the Stripe test key");
    assert_eq!(
        render(&PLAIN, &shown(&p, &[]), None),
        "Invoice emails (lpm)  Blocked  stopped\n  needs the Stripe test key\n  /tmp/lpm · worktree of saas-app\n"
    );
}

#[test]
fn actions_print_the_ids_run_takes() {
    let p = project_with_content();
    let text = render(&PLAIN, &shown(&p, &[]), None);
    assert!(text.contains("· run: deploy\n"), "{text}");
    assert!(text.contains("· run: deploy:child\n"), "{text}");
}

#[test]
fn a_closed_app_says_why_no_agents_are_listed() {
    let p = empty_project();
    let text = render(
        &PLAIN,
        &Shown {
            agents: None,
            ..shown(&p, &[])
        },
        None,
    );
    assert!(text.contains("Agent status\n  app not running"), "{text}");
}

#[test]
fn a_remote_projects_folder_is_the_one_on_its_host() {
    let dir = tempfile::tempdir().unwrap();
    let ctx = Ctx {
        lpm_dir: dir.path().to_path_buf(),
        socket_override: None,
    };
    std::fs::create_dir_all(ctx.projects_dir()).unwrap();
    std::fs::write(
        ctx.project_path("api"),
        "ssh:\n  host: h\n  user: u\n  dir: \" ~/code/api \"\nservices:\n  api: run-api\n",
    )
    .unwrap();
    let p = config::resolve_project(&ctx, "api").unwrap();
    let text = render(&PLAIN, &shown(&p, &[]), None);
    assert!(text.contains("\n  ~/code/api · remote\n"), "{text}");
}
