//! Procfiles, Phoenix, the JVM frameworks, .NET, Go, Cargo, Vapor, Flutter,
//! Hugo, Docker Compose, and the make/just fallback for folders that declare
//! nothing else.

use super::{expand, has, read, Candidate};
use std::path::{Path, PathBuf};

const TASKS: &[&str] = &["dev", "serve", "run", "start"];

/// Every process a Procfile declares, one service each. `Procfile.dev` wins
/// over `Procfile`, whose lines are usually production commands; `release` is
/// a deploy hook, not a process.
pub(crate) fn procfile(dir: &Path) -> Vec<Candidate> {
    let Some(text) = read(dir, "Procfile.dev").or_else(|| read(dir, "Procfile")) else {
        return vec![];
    };
    text.lines()
        .filter_map(|line| {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                return None;
            }
            let (name, cmd) = line.split_once(':')?;
            let (name, cmd) = (name.trim(), cmd.trim());
            if name.is_empty() || cmd.is_empty() || name == "release" {
                return None;
            }
            Some(Candidate::new(name, cmd, "proc"))
        })
        .collect()
}

pub(crate) fn phoenix(dir: &Path) -> Option<Candidate> {
    read(dir, "mix.exs")?
        .contains(":phoenix")
        .then(|| Candidate::new("web", "mix phx.server", "phoenix"))
}

/// Spring Boot, Quarkus and Micronaut: what the pom or Gradle build pulls in,
/// run through the build's wrapper when the repo carries one.
pub(crate) fn jvm(dir: &Path) -> Option<Candidate> {
    const FRAMEWORKS: &[(&str, &str, &str, &str, &str)] = &[
        (
            "spring",
            "spring-boot",
            "org.springframework.boot",
            "spring-boot:run",
            "bootRun",
        ),
        (
            "quarkus",
            "io.quarkus",
            "io.quarkus",
            "quarkus:dev",
            "quarkusDev",
        ),
        ("micronaut", "io.micronaut", "io.micronaut", "mn:run", "run"),
    ];
    let pom = read(dir, "pom.xml");
    let gradle = read(dir, "build.gradle").or_else(|| read(dir, "build.gradle.kts"));
    let (stack, cmd) = FRAMEWORKS
        .iter()
        .find_map(|&(stack, in_pom, in_gradle, goal, task)| {
            if pom.as_deref().is_some_and(|p| p.contains(in_pom)) {
                Some((stack, format!("{} {goal}", wrapper(dir, "mvnw", "mvn"))))
            } else if gradle.as_deref().is_some_and(|g| g.contains(in_gradle)) {
                Some((
                    stack,
                    format!("{} {task}", wrapper(dir, "gradlew", "gradle")),
                ))
            } else {
                None
            }
        })?;
    Some(Candidate::new("web", cmd, stack).or_port(Some(8080)))
}

/// The build tool's wrapper script when the repo carries one.
fn wrapper(dir: &Path, script: &str, tool: &str) -> String {
    if has(dir, script) {
        format!("./{script}")
    } else {
        tool.to_string()
    }
}

pub(crate) fn dotnet(dir: &Path) -> Option<Candidate> {
    let projects: Vec<_> = std::fs::read_dir(dir)
        .ok()?
        .filter_map(Result::ok)
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|ext| ext == "csproj"))
        .collect();
    let [project] = projects.as_slice() else {
        return None;
    };
    let web = std::fs::read_to_string(project).is_ok_and(|p| p.contains("Microsoft.NET.Sdk.Web"));
    let name = if web { "web" } else { "app" };
    Some(Candidate::new(name, "dotnet watch run", "dotnet").or_port(launch_port(dir)))
}

/// The http URL a launch profile serves, which is where `dotnet watch run`
/// listens.
fn launch_port(dir: &Path) -> Option<u16> {
    let settings = super::node::read_json(&dir.join("Properties/launchSettings.json"))?;
    settings
        .get("profiles")?
        .as_object()?
        .values()
        .filter(|p| p.get("commandName").and_then(|c| c.as_str()) == Some("Project"))
        .filter_map(|p| p.get("applicationUrl")?.as_str())
        .flat_map(|urls| urls.split(';'))
        .find(|url| url.starts_with("http://"))
        .and_then(super::port_in_command)
}

pub(crate) fn go(dir: &Path) -> Vec<Candidate> {
    if !has(dir, "go.mod") {
        return vec![];
    }
    if has(dir, ".air.toml") || has(dir, "air.toml") {
        return vec![Candidate::new("app", "air", "go")];
    }
    if has(dir, "main.go") {
        return vec![Candidate::new("app", "go run .", "go")];
    }
    let mut names: Vec<String> = expand(dir, "cmd/*")
        .into_iter()
        .filter(|d| d.join("main.go").exists())
        .filter_map(|d| d.file_name().map(|n| n.to_string_lossy().into_owned()))
        .collect();
    names.sort();
    names
        .into_iter()
        .map(|name| Candidate::new(name.clone(), format!("go run ./cmd/{name}"), "go"))
        .collect()
}

pub(crate) fn cargo(dir: &Path) -> Vec<Candidate> {
    let Some(doc) = cargo_manifest(dir) else {
        return vec![];
    };
    if doc.get("package").is_some() {
        let runnable = has(dir, "src/main.rs") || doc.get("bin").is_some();
        return if runnable {
            vec![Candidate::new("app", "cargo run", "cargo")]
        } else {
            vec![]
        };
    }
    let mut out: Vec<Candidate> = cargo_members(&doc, dir)
        .into_iter()
        .filter(|member| member.join("src/main.rs").exists())
        .filter_map(|member| {
            let name = cargo_manifest(&member)?
                .get("package")?
                .get("name")?
                .as_str()?
                .to_string();
            Some(Candidate::new(
                name.clone(),
                format!("cargo run -p {name}"),
                "cargo",
            ))
        })
        .collect();
    out.sort_by(|a, b| a.name.cmp(&b.name));
    out
}

/// The members of a virtual Cargo workspace at `dir`, which `cargo` already
/// runs from there with `-p`.
pub(crate) fn cargo_workspace_members(dir: &Path) -> Vec<PathBuf> {
    match cargo_manifest(dir) {
        Some(doc) if doc.get("package").is_none() => cargo_members(&doc, dir),
        _ => vec![],
    }
}

fn cargo_members(doc: &toml_edit::DocumentMut, dir: &Path) -> Vec<PathBuf> {
    doc.get("workspace")
        .and_then(|w| w.get("members"))
        .and_then(|m| m.as_array())
        .into_iter()
        .flatten()
        .filter_map(|v| v.as_str())
        .flat_map(|pattern| expand(dir, pattern))
        .collect()
}

fn cargo_manifest(dir: &Path) -> Option<toml_edit::DocumentMut> {
    read(dir, "Cargo.toml")?.parse().ok()
}

pub(crate) fn vapor(dir: &Path) -> Option<Candidate> {
    read(dir, "Package.swift")?
        .contains("vapor/vapor")
        .then(|| Candidate::new("web", "swift run", "vapor").or_port(Some(8080)))
}

pub(crate) fn flutter(dir: &Path) -> Option<Candidate> {
    read(dir, "pubspec.yaml")?
        .contains("sdk: flutter")
        .then(|| Candidate::new("app", "flutter run", "flutter"))
}

/// A Hugo site: its `hugo.*` config, or the older `config.toml` beside the
/// `archetypes/` folder every new site starts with.
pub(crate) fn hugo(dir: &Path) -> Option<Candidate> {
    let config = ["hugo.toml", "hugo.yaml", "hugo.json"]
        .iter()
        .any(|f| has(dir, f));
    let older = has(dir, "config.toml") && has(dir, "archetypes");
    (config || older).then(|| Candidate::new("web", "hugo server -D", "hugo"))
}

pub(crate) fn compose(dir: &Path) -> Option<Candidate> {
    [
        "docker-compose.yml",
        "docker-compose.yaml",
        "compose.yml",
        "compose.yaml",
    ]
    .iter()
    .any(|f| has(dir, f))
    .then(|| Candidate::new("compose", "docker compose up", "compose"))
}

/// A `make dev` / `just dev` for folders whose only hint is a task runner.
pub(crate) fn task_runner(dir: &Path) -> Option<Candidate> {
    if let Some(text) = read(dir, "Makefile").or_else(|| read(dir, "makefile")) {
        let targets = make_targets(&text);
        if let Some(task) = TASKS.iter().find(|t| targets.iter().any(|x| x == *t)) {
            return Some(Candidate::new("app", format!("make {task}"), "make"));
        }
    }
    let justfile = read(dir, "justfile")
        .or_else(|| read(dir, "Justfile"))
        .or_else(|| read(dir, ".justfile"))?;
    let recipes = just_recipes(&justfile);
    let task = TASKS.iter().find(|t| recipes.iter().any(|x| x == *t))?;
    Some(Candidate::new("app", format!("just {task}"), "just"))
}

fn make_targets(text: &str) -> Vec<String> {
    text.lines()
        .filter(|line| !line.is_empty() && !line.starts_with(['\t', ' ', '#', '.']))
        .filter_map(|line| {
            let (head, rest) = line.split_once(':')?;
            if rest.starts_with('=') || head.contains(['=', '$', '%']) {
                return None;
            }
            Some(
                head.split_whitespace()
                    .map(str::to_string)
                    .collect::<Vec<_>>(),
            )
        })
        .flatten()
        .collect()
}

fn just_recipes(text: &str) -> Vec<String> {
    text.lines()
        .filter(|line| !line.is_empty() && !line.starts_with([' ', '\t', '#']))
        .filter_map(|line| {
            let (head, rest) = line.split_once(':')?;
            if rest.starts_with('=') {
                return None;
            }
            head.split_whitespace()
                .next()
                .map(|name| name.trim_start_matches('@').to_string())
        })
        .collect()
}
