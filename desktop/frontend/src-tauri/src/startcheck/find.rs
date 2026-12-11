//! Puts the detectors together: each one asked about every service, the same
//! finding said once, with the services it holds up.
use super::command::{env_changed, steps, Step};
use super::databases::{self, Brings, Kind};
use super::packages::Project;
use super::{compose, envfiles, packages, tools, Found, Remedy, StartItem};
use crate::config::{self, ServiceFull};
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::{Path, PathBuf};

pub(super) struct Machine<'a> {
    pub has: &'a (dyn Fn(&str) -> bool + Sync),
    pub brew: &'a (dyn Fn() -> bool + Sync),
    pub formulas: &'a (dyn Fn() -> Vec<String> + Sync),
    pub answers: &'a (dyn Fn(u16) -> bool + Sync),
}

pub(super) struct Service {
    name: String,
    port: i64,
    env: BTreeMap<String, String>,
    dir: PathBuf,
    /// None when only a shell could tell what the command does.
    steps: Option<Vec<Step>>,
}

impl Service {
    pub fn new(name: &str, full: &ServiceFull, root: &str) -> Service {
        let dir = super::tidy(Path::new(&config::resolve_cwd(root, &full.cwd)));
        Service {
            name: name.to_string(),
            port: full.port,
            env: full.env.clone(),
            steps: steps(&full.cmd, &dir).filter(|_| dir.is_dir()),
            dir,
        }
    }

    fn steps(&self) -> &[Step] {
        self.steps.as_deref().unwrap_or_default()
    }

    /// Nothing in its command loads settings of its own or names an env file.
    fn reads_folder_env(&self) -> bool {
        let steps = self.steps();
        !steps.is_empty()
            && !env_changed(steps, steps.len() - 1)
            && !steps
                .iter()
                .flat_map(|s| &s.args)
                .any(|a| a.starts_with("--env") || a.contains(".env") || a.starts_with("env:"))
    }

    fn folders(&self) -> BTreeSet<&Path> {
        let dirs = self.steps().iter().map(|s| s.dir.as_path());
        dirs.chain([self.dir.as_path()]).collect()
    }
}

/// One thing missing, with the services waiting on it in the order they start.
struct Draft<T> {
    what: T,
    services: Vec<String>,
}

fn note<T: PartialEq>(drafts: &mut Vec<Draft<T>>, what: T, service: &str) {
    let at = match drafts.iter().position(|d| d.what == what) {
        Some(at) => at,
        None => {
            drafts.push(Draft {
                what,
                services: Vec::new(),
            });
            drafts.len() - 1
        }
    };
    let services = &mut drafts[at].services;
    if !services.iter().any(|s| s == service) {
        services.push(service.to_string());
    }
}

pub(super) fn find(
    root: &Path,
    services: &[Service],
    started: &HashMap<String, PathBuf>,
    machine: &Machine,
) -> Vec<Found> {
    let mut found = Vec::new();
    std::thread::scope(|scope| {
        let parts = [
            scope.spawn(|| missing_tools(services, machine)),
            scope.spawn(|| missing_packages(root, services, started)),
            scope.spawn(|| missing_env(root, services)),
            scope.spawn(|| missing_databases(root, services, machine)),
        ];
        for part in parts {
            found.extend(part.join().unwrap_or_default());
        }
    });
    for f in &mut found {
        f.item.started = started.contains_key(&f.item.id);
    }
    found
}

fn missing_tools(services: &[Service], machine: &Machine) -> Vec<Found> {
    let mut drafts: Vec<Draft<&str>> = Vec::new();
    let mut tools: HashMap<&str, &tools::Tool> = HashMap::new();
    for service in services {
        let steps = service.steps();
        for at in 0..steps.len() {
            if let Some(tool) = tools::missing(steps, at, machine.has) {
                tools.entry(tool.label).or_insert(tool);
                note(&mut drafts, tool.label, &service.name);
            }
        }
    }
    drafts
        .iter()
        .map(|draft| {
            let tool = tools[draft.what];
            let needs = if draft.services.len() == 1 {
                "needs"
            } else {
                "need"
            };
            let mut detail = format!(
                "{} {needs} {}, which isn't in your PATH.",
                list(&draft.services),
                tool.name
            );
            if !tool.brew.is_empty() && (machine.brew)() {
                detail += &format!(" Get it with: brew install {}", tool.brew);
            }
            let title = format!("{} isn't installed", capitalized(tool.label));
            found("tool", tool.name, title, detail, None, Remedy::None)
        })
        .collect()
}

fn missing_packages(
    root: &Path,
    services: &[Service],
    started: &HashMap<String, PathBuf>,
) -> Vec<Found> {
    let fixing: Vec<PathBuf> = started
        .iter()
        .filter(|(id, _)| id.starts_with("packages:"))
        .map(|(_, dir)| dir.clone())
        .collect();
    let project = Project {
        root,
        fixing: &fixing,
    };
    let installed_by_one: Vec<&Path> = services
        .iter()
        .flat_map(Service::steps)
        .filter(|s| s.installs())
        .map(|s| s.dir.as_path())
        .collect();
    let mut drafts = Vec::new();
    for service in services {
        for step in service.steps() {
            let Some(missing) = packages::missing(step, &project) else {
                continue;
            };
            if !installed_by_one
                .iter()
                .any(|d| *d == missing.dir || *d == step.dir)
            {
                note(&mut drafts, missing, &service.name);
            }
        }
    }
    drafts
        .into_iter()
        .map(|draft| {
            let folder = super::relative(&draft.what.dir, root);
            let needs = if draft.services.len() == 1 {
                "needs"
            } else {
                "need"
            };
            found(
                "packages",
                &folder,
                format!("Packages aren't installed{}", in_folder(&folder)),
                format!("{} {needs} them to run.", list(&draft.services)),
                Some(("Install", Some(draft.what.command.clone()))),
                Remedy::Run {
                    dir: draft.what.dir,
                    command: draft.what.command,
                },
            )
        })
        .collect()
}

fn missing_env(root: &Path, services: &[Service]) -> Vec<Found> {
    let mut seen = BTreeSet::new();
    let mut out = Vec::new();
    for service in services.iter().filter(|s| s.reads_folder_env()) {
        for dir in service.folders() {
            let Some(example) = envfiles::uncopied(dir) else {
                continue;
            };
            let asked = envfiles::read(&example.example);
            let all_set = asked.keys().all(|key| service.env.contains_key(key));
            if all_set || !seen.insert(example.target.clone()) {
                continue;
            }
            let name = |path: &Path| {
                path.file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into_owned()
            };
            let folder = super::relative(dir, root);
            out.push(found(
                "env",
                &super::relative(&example.target, root),
                format!(
                    "There's no {} file{}",
                    name(&example.target),
                    in_folder(&folder)
                ),
                format!(
                    "{} is there to copy. Fill in your own values after.",
                    name(&example.example)
                ),
                Some((&format!("Create {}", name(&example.target)), None)),
                Remedy::Copy(example),
            ));
        }
    }
    out
}

fn missing_databases(root: &Path, services: &[Service], machine: &Machine) -> Vec<Found> {
    let declared: Vec<i64> = services.iter().map(|s| s.port).collect();
    let brings: Vec<(Brings, &Step)> = services
        .iter()
        .flat_map(Service::steps)
        .map(|step| (databases::brings(step), step))
        .collect();
    let unknown = services.iter().any(|s| s.steps.is_none())
        || brings.iter().any(|(b, _)| *b == Brings::Unknown);
    if unknown {
        return Vec::new();
    }
    let mut wanted: BTreeMap<(Kind, u16), BTreeSet<PathBuf>> = BTreeMap::new();
    for service in services.iter().filter(|s| s.reads_folder_env()) {
        for dir in service.folders() {
            let mut settings = envfiles::settings(dir);
            settings.extend(service.env.clone());
            for at in databases::pointed_at(&settings) {
                wanted.entry(at).or_default().insert(dir.to_path_buf());
            }
        }
    }
    wanted.retain(|(_, port), _| {
        !declared.contains(&i64::from(*port))
            && !brings.iter().any(|(b, step)| {
                *b == Brings::Compose
                    && compose::publisher(&step.dir, *port) != compose::Published::No
            })
    });
    let down: Vec<bool> = std::thread::scope(|scope| {
        let looks: Vec<_> = wanted
            .keys()
            .map(|(_, port)| scope.spawn(move || !(machine.answers)(*port)))
            .collect();
        looks
            .into_iter()
            .map(|look| look.join().unwrap_or(false))
            .collect()
    });
    wanted
        .into_iter()
        .zip(down)
        .filter(|(_, down)| *down)
        .map(|(((kind, port), dirs), _)| {
            let start = starter(kind, port, &dirs, root, machine);
            let (action, remedy) = match start {
                Some((dir, command)) => (
                    Some((format!("Start {}", kind.label()), Some(command.clone()))),
                    Remedy::Run { dir, command },
                ),
                None => (None, Remedy::None),
            };
            found(
                "database",
                &format!("{}:{port}", kind.label().to_lowercase()),
                format!("{} isn't running", kind.label()),
                format!("Your settings point at port {port}, and nothing answers there."),
                action
                    .as_ref()
                    .map(|(label, command)| (label.as_str(), command.clone())),
                remedy,
            )
        })
        .collect()
}

/// How to bring one up, only when it's certain which one it is.
fn starter(
    kind: Kind,
    port: u16,
    dirs: &BTreeSet<PathBuf>,
    root: &Path,
    machine: &Machine,
) -> Option<(PathBuf, String)> {
    let mut files = dirs.iter().map(PathBuf::as_path).chain([root]);
    if let Some(dir) = files.find(|dir| compose::exists(dir)) {
        let compose::Published::By(service) = compose::publisher(dir, port) else {
            return None;
        };
        let plain = service
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c));
        return (plain && !service.starts_with('-') && (machine.has)("docker"))
            .then(|| (dir.to_path_buf(), format!("docker compose up -d {service}")));
    }
    if !(machine.brew)() {
        return None;
    }
    let formula = databases::brew_formula(kind, port, &(machine.formulas)())?;
    Some((root.to_path_buf(), format!("brew services start {formula}")))
}

fn found(
    kind: &'static str,
    about: &str,
    title: String,
    detail: String,
    action: Option<(&str, Option<String>)>,
    remedy: Remedy,
) -> Found {
    let (action, command) = match action {
        Some((label, command)) => (Some(label.to_string()), command),
        None => (None, None),
    };
    Found {
        item: StartItem {
            id: format!("{kind}:{about}"),
            kind,
            title,
            detail,
            action,
            command,
            started: false,
        },
        remedy,
    }
}

fn in_folder(folder: &str) -> String {
    if folder.is_empty() {
        String::new()
    } else {
        format!(" in {folder}")
    }
}

fn capitalized(text: &str) -> String {
    text.strip_prefix("the ")
        .map_or(text.to_string(), |rest| format!("The {rest}"))
}

fn list(names: &[String]) -> String {
    match names {
        [] => String::new(),
        [one] => one.clone(),
        [one, two] => format!("{one} and {two}"),
        [one, rest @ ..] => format!("{one} and {} more", rest.len()),
    }
}
