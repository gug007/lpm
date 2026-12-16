//! Which computers take a project's heavy work (`lpm exec --on any`,
//! agentany.rs), chosen in the menu at the foot of the project. Every computer
//! that could take it does until it is switched off there, so only those are
//! kept. A project and its copies share one choice.
//!
//! Only lpm's own screens change it, never the socket an agent talks to.
use crate::agentapprove::Caller;
use crate::agentrace::HERE;
use crate::lpm_commands_layout as saved;
use crate::peerclient::{self, Computer, PeerClientHub};
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Listener, Manager, State};

/// With the project whose menu it is, or nothing when it may be any.
pub(crate) const CHANGED_EVENT: &str = "work-sharing-changed";

/// Project → the computers switched off for it, by slug or [`HERE`].
type Off = BTreeMap<String, BTreeSet<String>>;

fn path() -> PathBuf {
    crate::config::lpm_dir().join("work-sharing.json")
}

fn load(path: &Path) -> Off {
    saved::read(Some(path))
}

fn edit(path: &Path, change: impl Fn(&mut Off)) -> Result<(), String> {
    saved::rewrite(Some(path), &mut |all: &mut Off| {
        change(all);
        all.retain(|_, off| !off.is_empty());
    })
    .map_err(|e| format!("couldn't save the choice: {e}"))
}

fn switch(path: &Path, project: &str, id: &str, on: bool) -> Result<(), String> {
    edit(path, |all| {
        let off = all.entry(project.to_string()).or_default();
        if on {
            off.remove(id);
        } else {
            off.insert(id.to_string());
        }
    })
}

/// The computers switched off for `project`, or for the one it is a copy of.
pub(crate) fn off_for(project: &str) -> BTreeSet<String> {
    load(&path())
        .remove(&crate::config::original_of(project))
        .unwrap_or_default()
}

/// Drop the choice of a project that is gone.
pub(crate) fn forget(project: &str) {
    if let Err(e) = edit(&path(), |all| {
        all.remove(project);
    }) {
        eprintln!("warning: work sharing: {e}");
    }
}

/// The project a command is for: its tab's, or the one in the repository it ran in.
pub(crate) fn project_of(app: &AppHandle, who: &Caller, root: &str) -> Option<String> {
    let of_tab = who
        .tab
        .as_ref()
        .and_then(|(pane, _)| crate::pty::project_of(&app.state::<crate::pty::PtyState>(), pane));
    of_tab
        .filter(|project| crate::config::project_root(project).is_ok())
        .or_else(|| crate::adopt::project_at_root(root))
}

struct Run {
    id: u64,
    project: String,
    computer: String,
    command: String,
}

static RUNS: Mutex<Vec<Run>> = Mutex::new(Vec::new());

/// One command of a project's, shown in its menu until dropped.
pub(crate) struct Running {
    app: AppHandle,
    id: u64,
    project: String,
}

impl Drop for Running {
    fn drop(&mut self) {
        RUNS.lock().unwrap().retain(|r| r.id != self.id);
        let _ = self.app.emit(CHANGED_EVENT, &self.project);
    }
}

pub(crate) fn running(app: &AppHandle, project: &str, computer: &str, command: &str) -> Running {
    static NEXT: AtomicU64 = AtomicU64::new(1);
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    let project = crate::config::original_of(project);
    RUNS.lock().unwrap().push(Run {
        id,
        project: project.clone(),
        computer: computer.to_string(),
        command: command.to_string(),
    });
    let _ = app.emit(CHANGED_EVENT, &project);
    Running {
        app: app.clone(),
        id,
        project,
    }
}

#[derive(Serialize)]
pub struct SharingComputer {
    /// Its slug, or [`HERE`] for the one lpm runs on.
    id: String,
    /// Empty for the one lpm runs on, which each screen names its own way.
    name: String,
    on: bool,
    /// Why it can't take work now, or "ready".
    state: &'static str,
    platform: String,
    /// The commands of this project it runs now.
    running: Vec<String>,
}

pub(crate) const READY: &str = "ready";
const OTHER_SYSTEM: &str = "otherSystem";

/// Whether `c` can take a command of this computer's without being named: what
/// runs here may not run on another system.
pub(crate) fn state_of(c: &Computer) -> &'static str {
    if !c.platform.is_empty() && c.platform != crate::peer::platform_id() {
        OTHER_SYSTEM
    } else if !c.connected {
        "offline"
    } else if !c.takes_code || c.platform.is_empty() {
        "needsUpdate"
    } else if !c.policy.run {
        "notAllowed"
    } else {
        READY
    }
}

/// Whether any of them could share the work, now or once it is back.
fn any_to_choose(computers: &[Computer]) -> bool {
    computers
        .iter()
        .any(|c| c.policy.run && state_of(c) != OTHER_SYSTEM)
}

/// Every computer the menu lists, this one first. None when there is nothing to
/// choose, unless one of them is switched off and may need switching back on.
fn listed(
    computers: &[Computer],
    off: &BTreeSet<String>,
    running: impl Fn(&str) -> Vec<String>,
) -> Vec<SharingComputer> {
    let row = |id: &str, name: &str, state, platform: &str| SharingComputer {
        id: id.to_string(),
        name: name.to_string(),
        on: !off.contains(id),
        state,
        platform: platform.to_string(),
        running: running(id),
    };
    let mut rows = vec![row(HERE, "", READY, crate::peer::platform_id())];
    rows.extend(
        computers
            .iter()
            .map(|c| row(&c.slug, &c.name, state_of(c), &c.platform)),
    );
    if !any_to_choose(computers) && rows.iter().all(|r| r.on) {
        return Vec::new();
    }
    rows
}

#[tauri::command(async)]
pub fn work_sharing(hub: State<'_, PeerClientHub>, project: String) -> Vec<SharingComputer> {
    let computers = peerclient::computers(hub.inner());
    let mut all = load(&path());
    if all.is_empty() && !any_to_choose(&computers) {
        return Vec::new();
    }
    // An SSH project's agents run on its server, which has no lpm to ask.
    if !crate::config::project_root(&project).is_ok_and(|(_, remote)| !remote) {
        return Vec::new();
    }
    let original = crate::config::original_of(&project);
    let running = |id: &str| {
        let runs = RUNS.lock().unwrap();
        let mine = runs
            .iter()
            .filter(|r| r.project == original && r.computer == id);
        mine.map(|r| r.command.clone()).collect()
    };
    let off = all.remove(&original).unwrap_or_default();
    listed(&computers, &off, running)
}

#[tauri::command(async)]
pub fn set_work_sharing(
    app: AppHandle,
    project: String,
    id: String,
    on: bool,
) -> Result<(), String> {
    crate::config::project_root(&project)?;
    let original = crate::config::original_of(&project);
    switch(&path(), &original, &id, on)?;
    let _ = app.emit(CHANGED_EVENT, original);
    Ok(())
}

/// How long changes to the computers may settle before the menus hear of them.
const SETTLE: Duration = Duration::from_millis(250);

/// Tell the menus, a paired computer's too, when one of the computers can take
/// work or no longer can. Most of what `peer-state-changed` says, such as how
/// good a connection is, isn't in them. It runs on the thread that emits it,
/// which may be busy with the hub, so the computers are read on another one.
pub(crate) fn watch_computers(app: &AppHandle) {
    static PENDING: AtomicBool = AtomicBool::new(false);
    static SEEN: Mutex<Vec<(&str, String, String)>> = Mutex::new(Vec::new());
    let handle = app.clone();
    app.listen("peer-state-changed", move |_| {
        if PENDING.swap(true, Ordering::AcqRel) {
            return;
        }
        let app = handle.clone();
        std::thread::spawn(move || {
            std::thread::sleep(SETTLE);
            PENDING.store(false, Ordering::Release);
            let now: Vec<_> = peerclient::computers(app.state::<PeerClientHub>().inner())
                .into_iter()
                .map(|c| (state_of(&c), c.slug, c.name))
                .collect();
            let mut seen = SEEN.lock().unwrap();
            if *seen != now {
                *seen = now;
                let _ = app.emit(CHANGED_EVENT, ());
            }
        });
    });
}

#[cfg(test)]
#[path = "worksharing_tests.rs"]
mod tests;
