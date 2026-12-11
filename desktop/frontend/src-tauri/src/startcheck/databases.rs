//! Databases the env files point at on this machine with nothing answering.
//! Only the kind and the port leave here, never the address it came from.
use super::command::Step;
use std::collections::BTreeMap;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr, TcpStream};
use std::time::Duration;

const CONNECT_TIMEOUT: Duration = Duration::from_millis(100);

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub(super) enum Kind {
    Postgres,
    Mysql,
    Redis,
    Mongo,
    Rabbit,
}

impl Kind {
    pub fn label(self) -> &'static str {
        match self {
            Kind::Postgres => "Postgres",
            Kind::Mysql => "MySQL",
            Kind::Redis => "Redis",
            Kind::Mongo => "MongoDB",
            Kind::Rabbit => "RabbitMQ",
        }
    }

    fn port(self) -> u16 {
        match self {
            Kind::Postgres => 5432,
            Kind::Mysql => 3306,
            Kind::Redis => 6379,
            Kind::Mongo => 27017,
            Kind::Rabbit => 5672,
        }
    }

    fn of_scheme(scheme: &str) -> Option<Kind> {
        // postgresql+asyncpg, mysql+pymysql: a Python driver after the kind.
        let scheme = scheme.to_lowercase();
        Some(match scheme.split('+').next()? {
            "postgres" | "postgresql" | "postgis" | "psql" => Kind::Postgres,
            "mysql" | "mysql2" | "mariadb" => Kind::Mysql,
            "redis" => Kind::Redis,
            "mongodb" if scheme == "mongodb" => Kind::Mongo,
            "amqp" => Kind::Rabbit,
            _ => return None,
        })
    }

    /// The Homebrew formulas that run it.
    fn formulas(self) -> &'static [&'static str] {
        match self {
            Kind::Postgres => &["postgresql"],
            Kind::Mysql => &["mysql", "mariadb"],
            Kind::Redis => &["redis", "valkey"],
            Kind::Mongo => &["mongodb-community"],
            Kind::Rabbit => &["rabbitmq"],
        }
    }
}

/// Settings for something other than running the project here.
const ELSEWHERE: &[&str] = &[
    "TEST",
    "TESTING",
    "CI",
    "PROD",
    "PRODUCTION",
    "STAGING",
    "SHADOW",
    "REPLICA",
    "E2E",
    "REMOTE",
    "EXAMPLE",
];

pub(super) fn pointed_at(settings: &BTreeMap<String, String>) -> Vec<(Kind, u16)> {
    let mut found: Vec<(Kind, u16)> = settings
        .iter()
        .filter(|(key, _)| {
            !key.to_uppercase()
                .split('_')
                .any(|part| ELSEWHERE.contains(&part))
        })
        .filter_map(|(_, value)| local_server(value))
        .chain(laravel(settings))
        .collect();
    found.sort();
    found.dedup();
    found
}

/// The kind and port of a URL that names one server on this machine.
fn local_server(value: &str) -> Option<(Kind, u16)> {
    let (scheme, rest) = value.split_once("://")?;
    let kind = Kind::of_scheme(scheme)?;
    let authority = rest.split(['/', '?', '#']).next()?;
    let host = authority.rsplit('@').next()?;
    if host.contains([',', '$', '{', '<']) {
        return None;
    }
    let (name, port) = match host.strip_prefix('[') {
        Some(v6) => {
            let (name, port) = v6.split_once(']')?;
            (name, port.strip_prefix(':'))
        }
        None => match host.split_once(':') {
            Some((name, port)) => (name, Some(port)),
            None => (host, None),
        },
    };
    if !is_local(name) {
        return None;
    }
    let port = match port {
        Some(port) => port.parse().ok().filter(|p| *p > 0)?,
        None => kind.port(),
    };
    Some((kind, port))
}

fn is_local(host: &str) -> bool {
    matches!(
        host.to_lowercase().as_str(),
        "localhost" | "127.0.0.1" | "::1"
    )
}

/// Laravel names its database in parts rather than as one URL.
fn laravel(settings: &BTreeMap<String, String>) -> Option<(Kind, u16)> {
    let kind = match settings.get("DB_CONNECTION")?.as_str() {
        "pgsql" => Kind::Postgres,
        "mysql" | "mariadb" => Kind::Mysql,
        _ => return None,
    };
    let port = settings
        .get("DB_PORT")
        .map_or(Some(kind.port()), |p| p.parse().ok())?;
    is_local(settings.get("DB_HOST")?).then_some((kind, port))
}

pub(super) fn answers(port: u16) -> bool {
    let (v4, v6) = (
        IpAddr::V4(Ipv4Addr::LOCALHOST),
        IpAddr::V6(Ipv6Addr::LOCALHOST),
    );
    [v4, v6]
        .into_iter()
        .any(|ip| TcpStream::connect_timeout(&SocketAddr::new(ip, port), CONNECT_TIMEOUT).is_ok())
}

/// Programs that may bring a database up themselves, or run something that
/// does, in ways their command doesn't say.
const MAY_START_ONE: &[&str] = &[
    "make",
    "just",
    "task",
    "tilt",
    "skaffold",
    "devspace",
    "supabase",
    "brew",
    "pg_ctl",
    "postgres",
    "mysqld",
    "redis-server",
    "valkey-server",
    "mongod",
    "rabbitmq-server",
    "foreman",
    "hivemind",
    "overmind",
    "mprocs",
    "process-compose",
    "honcho",
    "goreman",
    "podman",
    "nerdctl",
    "ddev",
    "lando",
    "devbox",
    "devenv",
    "nix",
    "encore",
    "sst",
    "systemctl",
    "vagrant",
    "ssh",
    "kubectl",
    "bash",
    "sh",
    "zsh",
    "sail",
    "minikube",
    "fly",
    "flyctl",
    "railway",
    "heroku",
];
const SCRIPT_HINTS: &[&str] = &[
    "docker",
    "compose",
    "supabase",
    "prisma dev",
    "pglite",
    "embedded-postgres",
    "mongodb-memory",
    "redis-server",
    "pg_ctl",
    "pg_tmp",
    "make ",
    "just ",
    "tilt",
    "concurrently",
    "turbo",
    ".sh",
    "sst ",
    "encore ",
];

/// How a step may bring a database up: not at all, through the compose files in
/// its folder, or in a way only running it would tell.
#[derive(Debug, PartialEq)]
pub(super) enum Brings {
    Nothing,
    Compose,
    Unknown,
}

pub(super) fn brings(step: &Step) -> Brings {
    let compose =
        step.program == "docker-compose" || (step.program == "docker" && step.arg(0) == "compose");
    if compose {
        let own_file = step.args.iter().any(|a| {
            matches!(a.as_str(), "-f" | "-p" | "--project-directory") || a.starts_with("--file")
        });
        return if own_file {
            Brings::Unknown
        } else {
            Brings::Compose
        };
    }
    let runs_script = matches!(
        step.program.as_str(),
        "npm" | "pnpm" | "yarn" | "bun" | "composer"
    );
    let by_script = step.by_path() && !step.program.contains("/bin/");
    if step.program == "docker" || by_script || MAY_START_ONE.contains(&step.program.as_str()) {
        return Brings::Unknown;
    }
    if runs_script && scripts_hint(step) {
        return Brings::Unknown;
    }
    Brings::Nothing
}

/// Whether the package script a step runs, or the ones it runs in turn, may
/// start a database. Follows them all rather than only the one named.
fn scripts_hint(step: &Step) -> bool {
    let Some(pkg) = super::node::read(&step.dir) else {
        return step.program != "composer";
    };
    let mut next: Vec<String> = step.args.clone();
    let mut seen: Vec<String> = Vec::new();
    while let Some(script) = next.pop() {
        if seen.contains(&script) {
            continue;
        }
        for name in [format!("pre{script}"), script.clone()] {
            let Some(body) = super::node::script_body(&pkg, &name) else {
                continue;
            };
            if SCRIPT_HINTS.iter().any(|hint| body.contains(hint)) {
                return true;
            }
            next.extend(body.split_whitespace().map(str::to_string));
        }
        seen.push(script);
    }
    false
}

/// The formula to start, only when exactly one is installed and the port is the
/// one it listens on out of the box.
pub(super) fn brew_formula(kind: Kind, port: u16, installed: &[String]) -> Option<String> {
    if port != kind.port() {
        return None;
    }
    let mut ours = installed.iter().filter(|name| {
        let base = name.split('@').next().unwrap_or(name);
        kind.formulas().contains(&base)
    });
    let only = ours.next()?;
    ours.next().is_none().then(|| only.clone())
}

/// What Homebrew has in place, by formula.
pub(super) fn brew_installed() -> Vec<String> {
    if !cfg!(target_os = "macos") {
        return Vec::new();
    }
    let mut names: Vec<String> = ["/opt/homebrew/Cellar", "/usr/local/Cellar"]
        .iter()
        .filter_map(|cellar| std::fs::read_dir(cellar).ok())
        .flat_map(|kegs| kegs.flatten())
        .filter_map(|keg| keg.file_name().into_string().ok())
        .collect();
    names.sort();
    names.dedup();
    names
}
