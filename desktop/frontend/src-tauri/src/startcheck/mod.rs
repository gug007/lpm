//! What a project is missing before its services can run: packages nobody
//! installed, an env file nobody copied, a tool that isn't here, a database
//! that isn't up. Said only when it's certain, and never in the way: a check
//! that fails or takes too long finds nothing.
mod command;
mod compose;
mod databases;
mod envfiles;
mod find;
mod node;
pub(crate) mod packages;
pub(crate) mod phone;
mod ports;
pub(crate) mod socket;
mod tools;

pub(crate) use tools::has_program;

#[cfg(test)]
mod install_tests;
#[cfg(test)]
mod tests;

use crate::config;
use crate::rt::AppHandle;
use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{mpsc, LazyLock, Mutex};
use std::time::Duration;
use tauri::Manager;

const CAP: Duration = Duration::from_millis(300);

/// The phone may ask with `startCheck`, and send `startFix`.
pub const PHONE_FEATURE: &str = "startCheck";
/// `startCheck` may name one `service`, for its ports alone.
pub const SERVICE_FEATURE: &str = "startCheckService";

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StartItem {
    /// The same for the same finding every time, so a choice about it keeps.
    pub id: String,
    pub kind: &'static str,
    pub title: String,
    pub detail: String,
    /// What the button that sorts it out says; none when lpm can't.
    pub action: Option<String>,
    /// What that button runs, when it runs something.
    pub command: Option<String>,
    /// Its command was started from here and hasn't done its work yet.
    pub started: bool,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StartFix {
    /// To run in a terminal, in the folder `cwd` of the project.
    pub command: Option<String>,
    pub cwd: Option<String>,
    /// A file to open, in the project.
    pub open: Option<String>,
}

/// How an item is sorted out, kept apart from what's shown.
#[derive(Debug, Clone, PartialEq)]
enum Remedy {
    None,
    Run { dir: PathBuf, command: String },
    Copy(envfiles::Example),
}

#[derive(Debug, Clone, PartialEq)]
struct Found {
    item: StartItem,
    remedy: Remedy,
}

/// A command started from here to sort an item out.
#[derive(Debug, Clone)]
struct Fix {
    dir: PathBuf,
    command: String,
    /// A terminal says it's still going. One whose shell doesn't say never is.
    running: bool,
}

/// What was started from here and hasn't done its work, by project and item.
static STARTED: LazyLock<Mutex<HashMap<String, HashMap<String, Fix>>>> =
    LazyLock::new(Default::default);

/// What's missing for the services a start of `profile` runs; None when there's
/// no telling, which must never hold a start back.
#[tauri::command(async)]
pub fn check_start(app: AppHandle, name: String, profile: String) -> Option<Vec<StartItem>> {
    let found = look(&app, name, profile)?;
    Some(found.into_iter().map(|found| found.item).collect())
}

/// Sorts out one of them, as it stands now.
#[tauri::command(async)]
pub fn fix_start_item(
    app: AppHandle,
    name: String,
    profile: String,
    id: String,
) -> Result<StartFix, String> {
    let root = config::spawn_info(&name)?.root;
    let found = look(&app, name.clone(), profile)
        .ok_or("Couldn't look at the project just now. Try again.")?
        .into_iter()
        .find(|found| found.item.id == id)
        .ok_or("That's sorted out already")?;
    match found.remedy {
        Remedy::None => Err("lpm can't sort this one out for you".into()),
        Remedy::Run { dir, command } => {
            let cwd = relative(&dir, Path::new(&root));
            let mut started = STARTED.lock().unwrap();
            let fix = Fix {
                dir,
                command: command.clone(),
                running: false,
            };
            started.entry(name).or_default().insert(id, fix);
            Ok(StartFix {
                command: Some(command),
                cwd: (!cwd.is_empty()).then_some(cwd),
                open: None,
            })
        }
        Remedy::Copy(example) => {
            envfiles::copy(&example).map_err(|e| format!("Couldn't create the file: {e}"))?;
            Ok(StartFix {
                command: None,
                cwd: None,
                open: Some(relative(&example.target, Path::new(&root))),
            })
        }
    }
}

fn look(app: &AppHandle, name: String, profile: String) -> Option<Vec<Found>> {
    let (tx, rx) = mpsc::channel();
    let app = app.clone();
    std::thread::spawn(move || {
        let _ = tx.send(look_now(&app, &name, &profile));
    });
    rx.recv_timeout(CAP).ok().flatten()
}

/// The project's commands from here, each with whether it's still going.
fn started_in(app: &AppHandle, name: &str) -> HashMap<String, Fix> {
    let Some(mut started) = STARTED.lock().unwrap().get(name).cloned() else {
        return HashMap::new();
    };
    if !started.is_empty() {
        let lines = crate::pty::running_lines(&app.state::<crate::pty::PtyState>(), name);
        for fix in started.values_mut() {
            fix.running = lines.iter().any(|line| line.trim() == fix.command);
        }
    }
    started
}

fn look_now(app: &AppHandle, name: &str, profile: &str) -> Option<Vec<Found>> {
    if config::is_global_project(name) {
        return None;
    }
    let info = config::spawn_info(name).ok()?;
    let root = PathBuf::from(&info.root);
    if info.is_remote || info.root.is_empty() || !root.is_dir() {
        return None;
    }
    let all: Vec<String> = info.services.keys().cloned().collect();
    let asked = config::services_for_profile(&info.profiles, &all, profile);
    let names = config::expand_service_deps(&info.services, &asked).unwrap_or(asked);
    let started = started_in(app, name);
    let machine = find::Machine {
        has: &tools::here,
        brew: &tools::brew_here,
        formulas: &databases::brew_installed,
        answers: &databases::answers,
    };
    let running: Vec<find::Service> = names
        .iter()
        .filter_map(|name| {
            let full = info.services.get(name)?;
            Some(find::Service::new(name, full, &info.root))
        })
        .collect();
    let mut found = find::find(&root, &running, &started, &machine);
    if crate::copy_reinstall::is_pending(name) {
        found.retain(|f| f.item.kind != "packages");
    }
    if let Some(started) = STARTED.lock().unwrap().get_mut(name) {
        started.retain(|id, _| found.iter().any(|f| f.item.id == *id));
    }
    Some(found)
}

fn folders_above(dir: &Path) -> impl Iterator<Item = PathBuf> + '_ {
    dir.ancestors().skip(1).map(Path::to_path_buf)
}

/// `dir` from `root`, with forward slashes; the whole path when it's outside.
fn relative(dir: &Path, root: &Path) -> String {
    dir.strip_prefix(root)
        .unwrap_or(dir)
        .to_string_lossy()
        .replace('\\', "/")
}
