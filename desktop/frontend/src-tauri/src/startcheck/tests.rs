use super::find::{find, Machine, Service};
use super::{Fix, Found};
use crate::config::ServiceFull;
use std::collections::HashMap;
use std::path::Path;
use tempfile::TempDir;

pub(super) struct Here {
    pub has: &'static [&'static str],
    pub listening: &'static [u16],
    pub formulas: &'static [&'static str],
    pub started: &'static [&'static str],
    pub running: bool,
}

pub(super) const ALL: Here = Here {
    has: &[
        "node", "npm", "npx", "pnpm", "yarn", "bun", "docker", "php", "composer", "uv", "poetry",
        "bundle", "mix",
    ],
    listening: &[],
    formulas: &[],
    started: &[],
    running: false,
};

pub(super) fn folder(files: &[(&str, &str)]) -> TempDir {
    let dir = tempfile::tempdir().unwrap();
    for (path, text) in files {
        let path = dir.path().join(path);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }
    dir
}

pub(super) fn look_with(here: &Here, dir: &Path, services: &[(&str, &str, &str)]) -> Vec<Found> {
    let full = |cmd: &str, cwd: &str| ServiceFull {
        cmd: cmd.into(),
        cwd: cwd.into(),
        ..Default::default()
    };
    let services: Vec<Service> = services
        .iter()
        .map(|(name, cmd, cwd)| Service::new(name, &full(cmd, cwd), dir.to_str().unwrap()))
        .collect();
    let started: HashMap<String, Fix> = here
        .started
        .iter()
        .map(|id| {
            let fix = Fix {
                dir: dir.join(id.split_once(':').unwrap().1),
                command: String::new(),
                running: here.running,
            };
            (id.to_string(), fix)
        })
        .collect();
    find(
        dir,
        &services,
        &started,
        &Machine {
            has: &|tool| here.has.contains(&tool),
            brew: &|| true,
            formulas: &|| here.formulas.iter().map(|f| f.to_string()).collect(),
            answers: &|port| here.listening.contains(&port),
        },
    )
}

fn ids(here: &Here, files: &[(&str, &str)], services: &[(&str, &str, &str)]) -> Vec<String> {
    let dir = folder(files);
    look_with(here, dir.path(), services)
        .into_iter()
        .map(|f| f.item.id)
        .collect()
}

fn one(files: &[(&str, &str)], cmd: &str) -> Vec<String> {
    ids(&ALL, files, &[("web", cmd, "")])
}

pub(super) const VITE: &str = r#"{"scripts":{"dev":"vite","up":"docker compose up -d && vite","fresh":"npm install && vite","gen":"node gen.js"},"devDependencies":{"vite":"7"}}"#;
const NONE: [&str; 0] = [];

#[test]
fn packages_nobody_installed_are_said_with_the_managers_own_install() {
    for (lock, cmd, install) in [
        ("package-lock.json", "npm run dev", "npm install"),
        ("pnpm-lock.yaml", "pnpm dev", "pnpm install"),
        ("yarn.lock", "PORT=3000 yarn dev", "yarn install"),
        ("bun.lock", "exec bun run dev", "bun install"),
    ] {
        let dir = folder(&[("package.json", VITE), (lock, "")]);
        let found = look_with(&ALL, dir.path(), &[("web", cmd, "")]);
        assert_eq!(found.len(), 1, "{cmd}");
        assert_eq!(found[0].item.title, "Packages aren't installed");
        assert_eq!(found[0].item.detail, "web needs them to run.");
        assert_eq!(found[0].item.command.as_deref(), Some(install));
    }
}

#[test]
fn an_installed_folder_says_nothing() {
    let installed = ("node_modules/vite/package.json", "{}");
    assert_eq!(
        one(&[("package.json", VITE), installed], "npm run dev"),
        NONE
    );
    assert_eq!(
        one(&[("package.json", VITE), (".pnp.cjs", "")], "yarn dev"),
        NONE
    );
    let dir = folder(&[("package.json", VITE)]);
    std::fs::create_dir(dir.path().join("node_modules")).unwrap();
    assert_eq!(
        look_with(&ALL, dir.path(), &[("web", "npm run dev", "")]).len(),
        1
    );
}

#[test]
fn what_a_tool_caches_there_is_not_an_install() {
    for above in ["", "web/"] {
        let cache = format!("{above}node_modules/.vite/deps/_metadata.json");
        let temp = format!("{above}node_modules/.vite-temp/config.mjs");
        let files = &[
            ("web/package.json", VITE),
            (cache.as_str(), "{}"),
            (temp.as_str(), ""),
        ];
        let services = &[("web", "npm run dev", "web")];
        assert_eq!(ids(&ALL, files, services), ["packages:web"], "{above}");
        let mut installed = files.to_vec();
        installed.push(("node_modules/vite/package.json", "{}"));
        assert_eq!(ids(&ALL, &installed, services), NONE);
    }
}

#[test]
fn a_command_that_manages_without_packages_says_nothing() {
    for cmd in [
        "npm run fresh",
        "npm ci && npm run dev",
        "npm run missing",
        "npm run gen",
        "npx serve",
        "./start.sh",
        "for i in 1 2; do npm run dev; done",
        "cd $(git rev-parse --show-toplevel) && npm run dev",
        "docker compose up",
    ] {
        assert_eq!(one(&[("package.json", VITE)], cmd), NONE, "{cmd}");
    }
    assert_eq!(
        one(
            &[("package.json", r#"{"scripts":{"dev":"vite"}}"#)],
            "npm run dev"
        ),
        NONE
    );
}

#[test]
fn a_file_run_by_node_needs_the_packages_its_code_loads() {
    let pkg = r#"{"scripts":{"start":"node server.js"},"dependencies":{"express":"5"}}"#;
    assert_eq!(one(&[("package.json", pkg)], "npm start"), ["packages:"]);
    assert_eq!(
        one(&[("package.json", pkg)], "node --watch server.js"),
        ["packages:"]
    );
    assert_eq!(
        one(&[("package.json", pkg)], "node ../tools/serve.js"),
        NONE
    );
    assert_eq!(one(&[("package.json", VITE)], "node gen.js"), NONE);
}

#[test]
fn a_workspace_member_is_installed_from_the_workspace() {
    let files = &[
        ("package.json", r#"{"workspaces":["apps/*"]}"#),
        ("pnpm-lock.yaml", ""),
        ("pnpm-workspace.yaml", "packages:\n  - apps/*\n"),
        ("apps/web/package.json", VITE),
        ("apps/api/package.json", VITE),
    ];
    let services = &[
        ("web", "pnpm dev", "apps/web"),
        ("api", "cd apps/api && pnpm dev", ""),
    ];
    let dir = folder(files);
    let found = look_with(&ALL, dir.path(), services);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].item.id, "packages:");
    assert_eq!(found[0].item.detail, "web and api need them to run.");

    let mut hoisted = files.to_vec();
    hoisted.push(("node_modules/vite/package.json", "{}"));
    assert_eq!(ids(&ALL, &hoisted, services), NONE);
}

#[test]
fn a_folder_of_its_own_is_named() {
    let dir = folder(&[("web/package.json", VITE), ("web/package-lock.json", "")]);
    for (cmd, cwd) in [
        ("npm run dev", "web"),
        ("npm --prefix web run dev", ""),
        ("cd ./web && npm run dev", ""),
    ] {
        let found = look_with(&ALL, dir.path(), &[("app", cmd, cwd)]);
        assert_eq!(
            found[0].item.title, "Packages aren't installed in web",
            "{cmd}"
        );
    }
}

#[test]
fn an_install_another_service_runs_is_waited_for_instead() {
    let services = &[("setup", "npm ci", ""), ("web", "npm run dev", "")];
    assert_eq!(ids(&ALL, &[("package.json", VITE)], services), NONE);
}

#[test]
fn managers_that_keep_packages_elsewhere_say_nothing() {
    assert_eq!(
        one(
            &[("Gemfile", ""), ("Gemfile.lock", "")],
            "bundle exec rails s"
        ),
        NONE
    );
    assert_eq!(
        one(
            &[("pyproject.toml", ""), ("poetry.lock", "")],
            "poetry run flask run"
        ),
        NONE
    );
    assert_eq!(
        one(&[("pyproject.toml", ""), ("uv.lock", "")], "uv run main.py"),
        NONE
    );
    assert_eq!(one(&[("requirements.txt", "flask")], "python app.py"), NONE);
}

#[test]
fn other_managers_that_keep_them_here_are_checked() {
    let dir = folder(&[("composer.json", "{}"), ("requirements.txt", "flask")]);
    let says = |cmd: &str| {
        look_with(&ALL, dir.path(), &[("web", cmd, "")])
            .into_iter()
            .filter_map(|f| f.item.command)
            .collect::<Vec<_>>()
    };
    assert_eq!(says("php artisan serve"), ["composer install"]);
    let made = says(".venv/bin/python app.py");
    assert!(made[0].contains("-m venv .venv"), "{made:?}");
    assert_eq!(made, says("source .venv/bin/activate && python app.py"));
    std::fs::create_dir(dir.path().join(".venv")).unwrap();
    assert!(says(".venv/bin/python app.py").is_empty());
}

#[test]
fn an_example_with_no_env_file_beside_it_is_said() {
    for (example, target) in [
        (".env.example", ".env"),
        (".env.sample", ".env"),
        ("env.template", ".env"),
        ("example.env", ".env"),
        (".env.local.example", ".env.local"),
    ] {
        let dir = folder(&[(example, "API_KEY=\n")]);
        let found = look_with(&ALL, dir.path(), &[("web", "node server.js", "")]);
        let found: Vec<&Found> = found.iter().filter(|f| f.item.kind == "env").collect();
        assert_eq!(found[0].item.id, format!("env:{target}"), "{example}");
        assert_eq!(found[0].item.title, format!("There's no {target} file"));
    }
}

#[test]
fn an_env_file_of_any_kind_is_enough() {
    let here = Here {
        has: &["node"],
        ..ALL
    };
    let said = |files: &[(&str, &str)], cmd: &str| ids(&here, files, &[("web", cmd, "")]);
    let example = (".env.example", "API_KEY=\n");
    for real in [
        ".env",
        ".env.local",
        ".env.development",
        ".env.development.local",
        ".envrc",
    ] {
        assert_eq!(
            said(&[example, (real, "")], "node server.js"),
            NONE,
            "{real}"
        );
    }
    assert_eq!(
        said(&[example, (".env.schema", "")], "node server.js"),
        ["env:.env"]
    );
    assert_eq!(
        said(
            &[
                (".env.test.example", "A=1"),
                (".env.production.example", "A=1")
            ],
            "node s.js"
        ),
        NONE
    );
    assert_eq!(
        said(&[(".env.example", "# nothing to set\n")], "node server.js"),
        NONE
    );
    for cmd in [
        "cp .env.example .env && node server.js",
        "node --env-file=config/dev server.js",
        "doppler run -- node server.js",
        "op run -- node server.js",
    ] {
        assert_eq!(said(&[example], cmd), NONE, "{cmd}");
    }
}

#[test]
fn copying_an_example_never_writes_over_a_file() {
    let dir = folder(&[(".env.example", "A=1\n")]);
    let example = super::envfiles::uncopied(dir.path()).unwrap();
    super::envfiles::copy(&example).unwrap();
    std::fs::write(dir.path().join(".env"), "A=2\n").unwrap();
    assert!(super::envfiles::copy(&example).is_err());
    assert_eq!(
        std::fs::read_to_string(dir.path().join(".env")).unwrap(),
        "A=2\n"
    );
}

#[test]
fn only_known_tools_run_by_name_are_called_missing() {
    let bare = Here { has: &[], ..ALL };
    let said = |files: &[(&str, &str)], cmd: &str| ids(&bare, files, &[("web", cmd, "")]);
    assert_eq!(said(&[], "pnpm dev"), ["tool:pnpm"]);
    assert_eq!(said(&[], "FOO=1 exec uv run app.py"), ["tool:uv"]);
    for cmd in [
        "my-alias",
        "./node",
        "node_modules/.bin/vite",
        "source ~/.nvm/nvm.sh && node server.js",
        "eval \"$(fnm env)\" && node server.js",
        "mise exec -- node server.js",
        "echo hi",
    ] {
        assert_eq!(said(&[], cmd), NONE, "{cmd}");
    }
    assert_eq!(
        said(&[(".tool-versions", "nodejs 24")], "node server.js"),
        NONE
    );
}

#[test]
fn a_missing_tool_says_how_to_get_it_once() {
    let dir = folder(&[]);
    let bare = Here { has: &[], ..ALL };
    let found = look_with(
        &bare,
        dir.path(),
        &[("web", "npm run dev", ""), ("api", "node api.js", "")],
    );
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].item.title, "Node.js isn't installed");
    assert_eq!(
        found[0].item.detail,
        "web and api need npm, which isn't in your PATH. Get it with: brew install node"
    );
    assert_eq!(found[0].item.action, None);
}

const PG: (&str, &str) = (
    ".env",
    "DATABASE_URL=postgresql://me:hunter2@localhost:5433/shop?schema=public\n",
);
const COMPOSE: (&str, &str) = (
    "compose.yaml",
    "services:\n  db:\n    image: postgres\n    ports: [\"${DB_PORT:-5433}:5432\"]\n  cache:\n    image: redis\n    ports:\n      - target: 6379\n        published: \"6380\"\n",
);

fn database(here: &Here, files: &[(&str, &str)], cmd: &str) -> Vec<String> {
    let here = Here {
        has: &["node", "npm", "docker"],
        ..*here
    };
    ids(&here, files, &[("api", cmd, "")])
}

#[test]
fn a_database_nothing_answers_for_is_started_the_way_the_project_says() {
    let dir = folder(&[PG, COMPOSE]);
    let found = look_with(&ALL, dir.path(), &[("api", "cargo run", "")]);
    let found: Vec<_> = found
        .into_iter()
        .filter(|f| f.item.kind == "database")
        .collect();
    assert_eq!(found[0].item.id, "database:postgres:5433");
    assert_eq!(
        found[0].item.command.as_deref(),
        Some("docker compose up -d db")
    );
    let said = format!("{found:?}");
    assert!(
        !said.contains("hunter2") && !said.contains("shop"),
        "{said}"
    );
}

#[test]
fn a_database_that_is_up_or_on_its_way_says_nothing() {
    let up = Here {
        listening: &[5433],
        ..ALL
    };
    assert_eq!(database(&up, &[PG], "node api.js"), NONE);
    assert_eq!(database(&ALL, &[PG, COMPOSE], "docker compose up"), NONE);
    assert_eq!(
        database(&ALL, &[PG, COMPOSE], "docker compose up -d && node api.js"),
        NONE
    );
    assert_eq!(database(&ALL, &[PG], "make dev"), NONE);
    assert_eq!(
        database(&ALL, &[PG], "node api.js"),
        ["database:postgres:5433"]
    );
    let script = (
        "package.json",
        r#"{"scripts":{"predev":"npm run db","db":"docker compose up -d","dev":"node api.js"}}"#,
    );
    assert_eq!(database(&ALL, &[PG, script], "npm run dev"), NONE);

    let dir = folder(&[PG]);
    let root = dir.path().to_str().unwrap();
    let db = ServiceFull {
        cmd: "start-db".into(),
        port: 5433,
        ..Default::default()
    };
    let api = ServiceFull {
        cmd: "node api.js".into(),
        ..Default::default()
    };
    let services = [
        Service::new("db", &db, root),
        Service::new("api", &api, root),
    ];
    let machine = Machine {
        has: &|_| true,
        brew: &|| false,
        formulas: &Vec::new,
        answers: &|_| false,
    };
    assert!(find(dir.path(), &services, &HashMap::new(), &machine).is_empty());
}

#[test]
fn only_servers_on_this_machine_count() {
    for line in [
        "DATABASE_URL=postgres://u:p@db.example.com:5432/x",
        "DATABASE_URL=postgres://u:p@db:5432/x",
        "DATABASE_URL=postgres://u:p@${HOST}:5432/x",
        "DATABASE_URL=file:./dev.db",
        "MONGO_URL=mongodb+srv://u:p@localhost/x",
        "TEST_DATABASE_URL=postgres://u:p@localhost:5432/x",
        "# DATABASE_URL=postgres://u:p@localhost:5432/x",
        "API_URL=http://localhost:4000",
    ] {
        assert_eq!(
            database(&ALL, &[(".env", line)], "node api.js"),
            NONE,
            "{line}"
        );
    }
    for (line, id) in [
        (
            "export REDIS_URL='redis://127.0.0.1' # cache",
            "database:redis:6379",
        ),
        (
            "DB=\"mysql+pymysql://root@localhost/x\"",
            "database:mysql:3306",
        ),
        (
            "MONGO_URL=mongodb://[::1]:27018/x",
            "database:mongodb:27018",
        ),
        (
            "DB_CONNECTION=pgsql\nDB_HOST=127.0.0.1\nDB_PORT=5432",
            "database:postgres:5432",
        ),
    ] {
        assert_eq!(
            database(&ALL, &[(".env", line)], "node api.js"),
            [id],
            "{line}"
        );
    }
}

#[test]
fn homebrew_starts_one_only_when_it_is_the_only_one() {
    use super::databases::{brew_formula, Kind};
    let have = |names: &[&str]| names.iter().map(|n| n.to_string()).collect::<Vec<_>>();
    let one = have(&["libpq", "postgresql@17", "redis"]);
    assert_eq!(
        brew_formula(Kind::Postgres, 5432, &one).as_deref(),
        Some("postgresql@17")
    );
    assert_eq!(brew_formula(Kind::Postgres, 5433, &one), None);
    assert_eq!(
        brew_formula(
            Kind::Postgres,
            5432,
            &have(&["postgresql@16", "postgresql@17"])
        ),
        None
    );
    assert_eq!(brew_formula(Kind::Mysql, 3306, &one), None);
}

#[test]
fn compose_ports_are_read_however_they_are_written() {
    use super::compose::{publisher, Published};
    let dir = folder(&[COMPOSE]);
    assert_eq!(publisher(dir.path(), 5433), Published::By("db".into()));
    assert_eq!(publisher(dir.path(), 6380), Published::By("cache".into()));
    assert_eq!(publisher(dir.path(), 5432), Published::No);
    let host = |ports: &str| {
        let text = format!("services:\n  db:\n    ports: [{ports}]\n");
        publisher(folder(&[("docker-compose.yml", &text)]).path(), 5432)
    };
    assert_eq!(
        host("\"127.0.0.1:5432:5432/tcp\""),
        Published::By("db".into())
    );
    assert_eq!(host("\"5432\""), Published::No);
    assert_eq!(host("\"${DB_PORT}:5432\""), Published::Unsure);
    assert_eq!(host("\"5000-6000:5000-6000\""), Published::Unsure);
}
