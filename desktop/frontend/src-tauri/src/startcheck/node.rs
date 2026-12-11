//! Node packages: whether a command that runs a package's script or its tools
//! has them installed.
use super::command::Step;
use super::packages::{Missing, Project};
use crate::detect::node::{
    lockfile_manager, package_manager, read_json, workspace, PackageManager,
};
use crate::project_paths::fold;
use serde_json::Value;
use std::path::{Path, PathBuf};

/// Programs a script may start that run without the package's own packages.
const STANDALONE: &[&str] = &[
    "docker",
    "docker-compose",
    "podman",
    "make",
    "just",
    "cargo",
    "go",
    "python",
    "python3",
    "bash",
    "sh",
    "zsh",
    "deno",
    "npx",
    "bunx",
    "java",
    "ruby",
    "bundle",
    "php",
    "cd",
    "echo",
];

pub(super) fn missing(step: &Step, project: &Project) -> Option<Missing> {
    let dir = folder(step)?;
    let pkg = read(&dir)?;
    if !needs_packages(step, &pkg) {
        return None;
    }
    let install = install_dir(&dir);
    let has_deps = |pkg: &Value| has_some(pkg, "dependencies") || has_some(pkg, "devDependencies");
    if !has_deps(&pkg) && !(install != dir && read(&install).is_some_and(|p| has_deps(&p))) {
        return None;
    }
    if installs_itself(&install) || installed(&dir, &install, project) {
        return None;
    }
    let manager = package_manager(&install, project.root);
    Some(Missing {
        dir: install,
        command: manager.install_cmd().to_string(),
    })
}

const FOLDER_FLAGS: &[&str] = &["--prefix", "-C", "--cwd", "--dir"];
const MEMBER_FLAGS: &[&str] = &["--filter", "-F", "--workspace"];

/// The folder a command works in, after `--prefix api` or `-C api`.
fn folder(step: &Step) -> Option<PathBuf> {
    let mut args = step.args.iter();
    while let Some(arg) = args.next() {
        if arg == "--" {
            break;
        }
        if FOLDER_FLAGS.contains(&arg.as_str()) {
            return Some(fold(&step.dir.join(args.next()?)));
        }
        if let Some((flag, value)) = arg.split_once('=') {
            if FOLDER_FLAGS.contains(&flag) {
                return Some(fold(&step.dir.join(value)));
            }
        }
    }
    Some(step.dir.clone())
}

/// What's left of a manager's arguments once its flags are out, and whether it
/// was pointed at members of the workspace.
fn words(step: &Step) -> (Vec<&str>, bool) {
    let (mut words, mut members) = (Vec::new(), false);
    let mut args = step.args.iter().map(String::as_str);
    while let Some(arg) = args.next() {
        if arg == "--" {
            break;
        }
        let name = arg.split('=').next().unwrap_or(arg);
        let npm_member = step.program == "npm" && name == "-w";
        members |= MEMBER_FLAGS.contains(&name)
            || npm_member
            || matches!(arg, "-r" | "--recursive" | "--workspaces");
        let valued = FOLDER_FLAGS.contains(&name) || MEMBER_FLAGS.contains(&name) || npm_member;
        if valued && !arg.contains('=') {
            args.next();
        } else if !arg.starts_with('-') {
            words.push(arg);
        }
    }
    (words, members)
}

fn needs_packages(step: &Step, pkg: &Value) -> bool {
    if step.by_path() {
        return step.program.contains("node_modules/.bin/");
    }
    if step.program == "node" {
        return runs_own_file(step, pkg);
    }
    if !matches!(step.program.as_str(), "npm" | "pnpm" | "yarn" | "bun") {
        return false;
    }
    let (words, members) = words(step);
    let mut words = words.into_iter();
    let first = words.next().unwrap_or_default();
    let script = match first {
        "run" | "run-script" => words.next().unwrap_or_default(),
        "exec" if matches!(step.program.as_str(), "pnpm" | "yarn") => return true,
        "workspace" if step.program == "yarn" => return true,
        "start" | "test" => first,
        _ if step.program == "npm" => return false,
        "" | "dlx" | "create" | "x" => return false,
        _ => first,
    };
    if members {
        return true;
    }
    let installs = script_body(pkg, &format!("pre{script}")).is_some_and(|b| b.contains("install"));
    !installs && script_body(pkg, script).is_some_and(|body| uses_packages(body, pkg))
}

/// `node server.js` in a package whose own code has dependencies to load. One
/// with only development packages may well run without them.
fn runs_own_file(step: &Step, pkg: &Value) -> bool {
    let file = step.args.iter().find(|a| !a.starts_with('-'));
    let own = file.is_some_and(|f| !f.starts_with(['/', '~']) && !f.starts_with(".."));
    own && has_some(pkg, "dependencies")
}

fn has_some(pkg: &Value, list: &str) -> bool {
    pkg.get(list)
        .and_then(Value::as_object)
        .is_some_and(|d| !d.is_empty())
}

/// A script's own line, when it starts something the packages provide.
fn uses_packages(body: &str, pkg: &Value) -> bool {
    if body.contains("install") {
        return false;
    }
    super::command::steps(body, Path::new("")).is_some_and(|steps| {
        steps.first().is_some_and(|s| match s.program.as_str() {
            "node" => runs_own_file(s, pkg),
            program => !s.by_path() && !STANDALONE.contains(&program),
        })
    })
}

pub(super) fn script_body<'a>(pkg: &'a Value, script: &str) -> Option<&'a str> {
    pkg.get("scripts")?.get(script)?.as_str()
}

pub(super) fn read(dir: &Path) -> Option<Value> {
    read_json(&dir.join("package.json"))
}

/// Where an install for `dir` runs: the workspace that lists it as a member,
/// which may sit above the project, else the folder itself.
fn install_dir(dir: &Path) -> PathBuf {
    if lockfile_manager(dir).is_some() {
        return dir.to_path_buf();
    }
    super::folders_above(dir)
        .filter(|up| lockfile_manager(up).is_some() || up.join("pnpm-workspace.yaml").exists())
        .find(|up| workspace(up).members.iter().any(|m| m == dir))
        .unwrap_or_else(|| dir.to_path_buf())
}

/// pnpm can bring the packages up to date by itself before it runs a script.
fn installs_itself(install: &Path) -> bool {
    [".npmrc", "pnpm-workspace.yaml"].iter().any(|file| {
        std::fs::read_to_string(install.join(file)).is_ok_and(|text| {
            text.lines().any(|line| {
                let line = line.to_lowercase();
                (line.contains("verify-deps-before-run") || line.contains("verifydepsbeforerun"))
                    && line.contains("install")
            })
        })
    })
}

/// Packages in place for `dir`: a node_modules at or above it holding some, or
/// Yarn's Plug'n'Play file. After an install lpm started, only its own closing
/// mark counts, and nothing does while it's still going.
fn installed(dir: &Path, install: &Path, project: &Project) -> bool {
    if project.installing(install) {
        return false;
    }
    let pnp = |d: &Path| [".pnp.cjs", ".pnp.js"].iter().any(|f| d.join(f).exists());
    if pnp(dir) || pnp(install) {
        return true;
    }
    if project.fixing(install) {
        return finished(install, project.root);
    }
    std::iter::once(dir.to_path_buf())
        .chain(super::folders_above(dir))
        .any(|up| holds_packages(&up.join("node_modules")))
}

/// What tools keep in a node_modules of their own making, packages or not.
const CACHES: &[&str] = &[".vite", ".vite-temp", ".cache", ".DS_Store"];

fn holds_packages(modules: &Path) -> bool {
    std::fs::read_dir(modules).is_ok_and(|entries| {
        entries
            .flatten()
            .any(|entry| !CACHES.iter().any(|cache| entry.file_name() == *cache))
    })
}

fn finished(install: &Path, root: &Path) -> bool {
    let modules = install.join("node_modules");
    let marks: &[&str] = match package_manager(install, root) {
        PackageManager::Npm => &[".package-lock.json"],
        PackageManager::Pnpm => &[".modules.yaml"],
        PackageManager::Yarn => &[".yarn-integrity", ".yarn-state.yml"],
        PackageManager::Bun => {
            return holds_packages(&modules) && super::packages::settled(&modules)
        }
    };
    marks.iter().any(|mark| modules.join(mark).exists())
}
