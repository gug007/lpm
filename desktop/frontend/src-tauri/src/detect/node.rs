//! Node and Deno projects: the dev script, run through whichever package
//! manager the repo declares or locks, named by what the dependencies say the
//! app is (`web`, `api`, or just `app`).

use super::{expand, port_in_command, Candidate};
use std::collections::HashSet;
use std::path::{Path, PathBuf};

const DEV_SCRIPTS: &[&str] = &["dev", "develop", "start:dev", "start", "serve"];

/// A dependency that names what the app is: the port its dev server binds
/// unless the script says otherwise, and a name to tell it apart from another
/// stack's service in the same folder.
type Framework = (&'static str, Option<u16>, &'static str);

/// Native and desktop apps, checked first: they bundle web frameworks too, but
/// they aren't a website.
const NATIVE: &[Framework] = &[
    ("expo", Some(8081), "expo"),
    ("react-native", Some(8081), "metro"),
    ("electron", None, "electron"),
];

/// Frameworks that identify a frontend, first match wins. `vite` stays last:
/// the meta-frameworks above it run on vite but own the port.
const FRONTEND: &[Framework] = &[
    ("next", Some(3000), "next"),
    ("nuxt", Some(3000), "nuxt"),
    ("astro", Some(4321), "astro"),
    ("@sveltejs/kit", Some(5173), "sveltekit"),
    ("@react-router/dev", Some(5173), "react-router"),
    ("@remix-run/dev", None, "remix"),
    ("@tanstack/react-start", Some(3000), "tanstack"),
    ("@solidjs/start", Some(3000), "solid"),
    ("@builder.io/qwik-city", Some(5173), "qwik"),
    ("@angular/core", Some(4200), "angular"),
    ("ember-source", Some(4200), "ember"),
    ("gatsby", Some(8000), "gatsby"),
    ("@docusaurus/core", Some(3000), "docusaurus"),
    ("vitepress", Some(5173), "vitepress"),
    ("react-scripts", Some(3000), "react"),
    ("@vue/cli-service", Some(8080), "vue"),
    ("parcel", Some(1234), "parcel"),
    ("webpack-dev-server", None, "webpack"),
    ("@11ty/eleventy", Some(8080), "eleventy"),
    ("vite", Some(5173), "vite"),
];

const BACKEND: &[Framework] = &[
    ("@nestjs/core", Some(3000), "nest"),
    ("@adonisjs/core", Some(3333), "adonis"),
    ("@strapi/strapi", Some(1337), "strapi"),
    ("@keystone-6/core", Some(3000), "keystone"),
    ("directus", Some(8055), "directus"),
    ("sails", Some(1337), "sails"),
    ("@feathersjs/feathers", Some(3030), "feathers"),
    ("elysia", Some(3000), "elysia"),
    ("express", None, "express"),
    ("fastify", None, "fastify"),
    ("koa", None, "koa"),
    ("hono", None, "hono"),
    ("@hapi/hapi", None, "hapi"),
    ("@apollo/server", None, "apollo"),
    ("apollo-server", None, "apollo"),
    ("restify", None, "restify"),
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PackageManager {
    Npm,
    Yarn,
    Pnpm,
    Bun,
}

impl PackageManager {
    fn from_name(name: &str) -> Option<Self> {
        match name {
            "npm" => Some(Self::Npm),
            "yarn" => Some(Self::Yarn),
            "pnpm" => Some(Self::Pnpm),
            "bun" => Some(Self::Bun),
            _ => None,
        }
    }

    pub fn run(self, script: &str) -> String {
        match self {
            Self::Npm if script == "start" => "npm start".to_string(),
            Self::Npm => format!("npm run {script}"),
            Self::Yarn => format!("yarn {script}"),
            Self::Pnpm => format!("pnpm {script}"),
            Self::Bun => format!("bun run {script}"),
        }
    }

    pub fn install_cmd(self) -> &'static str {
        match self {
            Self::Npm => "npm install",
            Self::Yarn => "yarn install",
            Self::Pnpm => "pnpm install",
            Self::Bun => "bun install",
        }
    }
}

pub(crate) fn read_json(path: &Path) -> Option<serde_json::Value> {
    serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()
}

fn declared_manager(dir: &Path) -> Option<PackageManager> {
    let pkg = read_json(&dir.join("package.json"))?;
    let spec = pkg.get("packageManager")?.as_str()?;
    PackageManager::from_name(spec.split('@').next().unwrap_or(""))
}

pub(crate) fn lockfile_manager(dir: &Path) -> Option<PackageManager> {
    let has = |file: &str| dir.join(file).exists();
    if has("bun.lockb") || has("bun.lock") {
        Some(PackageManager::Bun)
    } else if has("pnpm-lock.yaml") {
        Some(PackageManager::Pnpm)
    } else if has("yarn.lock") {
        Some(PackageManager::Yarn)
    } else if has("package-lock.json") || has("npm-shrinkwrap.json") {
        Some(PackageManager::Npm)
    } else {
        None
    }
}

/// The manager for `dir`, falling back to the workspace root's, which is where
/// a monorepo keeps its lockfile.
pub(crate) fn package_manager(dir: &Path, root: &Path) -> PackageManager {
    declared_manager(dir)
        .or_else(|| declared_manager(root))
        .or_else(|| lockfile_manager(dir))
        .or_else(|| lockfile_manager(root))
        .unwrap_or(PackageManager::Npm)
}

/// The manager a Node project installs with, or nothing for a non-Node folder.
pub fn package_manager_of(root: &Path) -> Option<PackageManager> {
    root.join("package.json")
        .exists()
        .then(|| package_manager(root, root))
}

/// What a package.json / pnpm workspace declares: its member folders (those
/// holding a package.json) and the folders its `!` patterns rule out.
pub(crate) struct Workspace {
    pub members: Vec<PathBuf>,
    pub excluded: HashSet<PathBuf>,
}

pub(crate) fn workspace(root: &Path) -> Workspace {
    let mut patterns: Vec<String> = Vec::new();
    if let Some(pkg) = read_json(&root.join("package.json")) {
        let ws = pkg.get("workspaces");
        let list = ws.and_then(|w| w.as_array()).or_else(|| {
            ws.and_then(|w| w.get("packages"))
                .and_then(|p| p.as_array())
        });
        patterns.extend(
            list.into_iter()
                .flatten()
                .filter_map(|v| v.as_str().map(str::to_string)),
        );
    }
    if let Ok(text) = std::fs::read_to_string(root.join("pnpm-workspace.yaml")) {
        if let Ok(doc) = serde_norway::from_str::<serde_norway::Value>(&text) {
            patterns.extend(
                doc.get("packages")
                    .and_then(|p| p.as_sequence())
                    .into_iter()
                    .flatten()
                    .filter_map(|v| v.as_str().map(str::to_string)),
            );
        }
    }
    let (excluded, included): (Vec<&String>, Vec<&String>) =
        patterns.iter().partition(|p| p.starts_with('!'));
    let excluded: HashSet<PathBuf> = excluded
        .iter()
        .flat_map(|p| expand(root, &p[1..]))
        .collect();
    let mut members: Vec<PathBuf> = included
        .iter()
        .flat_map(|p| expand(root, p))
        .filter(|dir| !excluded.contains(dir) && dir.join("package.json").exists())
        .collect();
    members.sort();
    members.dedup();
    Workspace { members, excluded }
}

pub(crate) fn scan(dir: &Path, pm: PackageManager) -> Option<Candidate> {
    let pkg = read_json(&dir.join("package.json"))?;
    let scripts = pkg.get("scripts")?.as_object()?;
    let deps = dependency_names(&pkg);
    if scripts.contains_key("tauri") && deps.contains("@tauri-apps/cli") {
        let cmd = format!("{} dev", pm.run("tauri"));
        return Some(Candidate::new("app", cmd, "node").aka("tauri"));
    }
    let (script, body) = DEV_SCRIPTS.iter().find_map(|name| {
        scripts
            .get(*name)
            .and_then(|v| v.as_str())
            .filter(|body| !body.trim().is_empty())
            .map(|body| (*name, body))
    })?;
    let framework = classify(&deps);
    let role = framework.map_or("app", |(role, _)| role);
    let candidate = Candidate::new(role, pm.run(script), "node").or_port(port_in_command(body));
    Some(match framework {
        Some((_, &(_, port, label))) => candidate.or_port(port).aka(label),
        None => candidate,
    })
}

pub(crate) fn scan_deno(dir: &Path) -> Option<Candidate> {
    let cfg = read_json(&dir.join("deno.json"))?;
    let tasks = cfg.get("tasks")?.as_object()?;
    let (task, body) = DEV_SCRIPTS.iter().find_map(|name| {
        tasks
            .get(*name)
            .and_then(|v| v.as_str())
            .map(|b| (*name, b))
    })?;
    Some(Candidate::new("app", format!("deno task {task}"), "deno").or_port(port_in_command(body)))
}

fn dependency_names(pkg: &serde_json::Value) -> HashSet<String> {
    ["dependencies", "devDependencies"]
        .iter()
        .filter_map(|key| pkg.get(*key).and_then(|d| d.as_object()))
        .flat_map(|deps| deps.keys().cloned())
        .collect()
}

fn classify(deps: &HashSet<String>) -> Option<(&'static str, &'static Framework)> {
    [("app", NATIVE), ("web", FRONTEND), ("api", BACKEND)]
        .into_iter()
        .find_map(|(role, list)| {
            list.iter()
                .find(|(dep, _, _)| deps.contains(*dep))
                .map(|framework| (role, framework))
        })
}
