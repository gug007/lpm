//! The menu at the foot of a project about who runs its heavy work (`lpm exec
//! --on any`, agentany.rs): every computer that could, with what it runs, the
//! commands that wait, and why another one can't be used now. What the user
//! chooses there is kept by workchoice.rs, and the commands are workruns.rs's.
//!
//! Only lpm's own screens change it, never the socket an agent talks to.
use crate::agentapprove::Caller;
use crate::agentrace::HERE;
use crate::peerclient::{self, Computer, PeerClientHub};
use crate::rt::AppHandle;
use crate::workchoice::{self, Choice};
use crate::workoutput::{self, Output};
use crate::workruns::{self, Command, CHANGED_EVENT};
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{Emitter, Listener, Manager, State};

/// The project of the tab `who` runs in, when its code is on this computer.
pub(crate) fn tab_project(app: &AppHandle, who: &Caller) -> Option<String> {
    let (pane, _) = who.tab.as_ref()?;
    crate::pty::project_of(&app.state::<crate::pty::PtyState>(), pane).filter(|p| is_local(p))
}

/// An SSH project's agents run on its server, which has no lpm to ask.
fn is_local(project: &str) -> bool {
    crate::config::project_root(project).is_ok_and(|(_, remote)| !remote)
}

/// The project a command is for: its tab's, or the one in the repository it ran in.
pub(crate) fn project_of(app: &AppHandle, who: &Caller, root: &str) -> Option<String> {
    tab_project(app, who).or_else(|| crate::adopt::project_at_root(root))
}

/// The choice for `project` is another one now: its menu shows it, and the
/// commands that wait go by it.
pub(crate) fn changed(app: &AppHandle, project: &str) {
    let _ = app.emit(CHANGED_EVENT, crate::config::original_of(project));
    crate::agentlook::recheck();
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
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
    running: Vec<Command>,
    /// The project's agents run commands there without being asked about.
    always: bool,
    /// Whether [`work_sharing_use`] can do something about `state`.
    can_use: bool,
    /// How waking it goes: "waking", "failed", or nothing.
    wake: &'static str,
}

/// Sparing the computer lpm runs on while it is on battery.
#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Sparing {
    on: bool,
    on_battery: bool,
}

/// What the menu shows.
#[derive(Serialize, Debug, Default)]
pub struct WorkSharing {
    /// Empty when there is nothing to choose.
    computers: Vec<SharingComputer>,
    waiting: Vec<Command>,
    /// None on a computer without a battery.
    sparing: Option<Sparing>,
    /// Another number once the menu's history may say something else.
    finished: u64,
}

pub(crate) const READY: &str = "ready";
const OTHER_SYSTEM: &str = "otherSystem";
const OFFLINE: &str = "offline";
const NOT_ALLOWED: &str = "notAllowed";

/// Whether `c` can take a command of this computer's without being named. What
/// runs here may not run on another system, so one has to be chosen for that.
pub(crate) fn state_of(c: &Computer, choice: &Choice) -> &'static str {
    let other = !c.platform.is_empty() && c.platform != crate::peer::platform_id();
    if other && !choice.anyway.contains(&c.slug) {
        OTHER_SYSTEM
    } else if !c.connected {
        OFFLINE
    } else if !c.takes_code || c.platform.is_empty() {
        "needsUpdate"
    } else if !c.policy.run {
        NOT_ALLOWED
    } else {
        READY
    }
}

/// Every computer the menu lists, this one first. None when there is nothing to
/// choose, unless the user chose something that may need undoing. `wake` says
/// whether one can be woken, and how that goes.
fn listed(
    computers: &[Computer],
    choice: &Choice,
    running: &[(String, Command)],
    wake: impl Fn(&str) -> (bool, &'static str),
) -> Vec<SharingComputer> {
    let row = |id: &str, name: &str, state, platform: &str| SharingComputer {
        id: id.to_string(),
        name: name.to_string(),
        on: choice.is_on(id),
        state,
        platform: platform.to_string(),
        running: running
            .iter()
            .filter(|(on, _)| on == id)
            .map(|(_, command)| command.clone())
            .collect(),
        always: choice.always.contains(id),
        can_use: false,
        wake: "",
    };
    let mut rows = vec![row(HERE, "", READY, crate::peer::platform_id())];
    rows.extend(computers.iter().map(|c| {
        let state = state_of(c, choice);
        let (can_wake, wake) = wake(&c.slug);
        SharingComputer {
            can_use: match state {
                OFFLINE => can_wake,
                state => [OTHER_SYSTEM, NOT_ALLOWED].contains(&state),
            },
            wake: if state == OFFLINE { wake } else { "" },
            ..row(&c.slug, &c.name, state, &c.platform)
        }
    }));
    if !computers.iter().any(|c| c.policy.run) && rows.iter().all(|r| r.on) {
        return Vec::new();
    }
    rows
}

#[tauri::command(async)]
pub fn work_sharing(hub: State<'_, PeerClientHub>, project: String) -> WorkSharing {
    let hub = hub.inner();
    let computers = peerclient::computers(hub);
    if !computers.iter().any(|c| c.policy.run) && !workchoice::any() || !is_local(&project) {
        return WorkSharing::default();
    }
    let (running, waiting) = workruns::of(&crate::config::original_of(&project));
    let choice = workchoice::of(&project);
    let sparing = crate::keepawake_hold::battery_level().map(|_| Sparing {
        on: workchoice::spares_on_battery(),
        on_battery: !crate::keepawake_hold::on_power(),
    });
    WorkSharing {
        computers: listed(&computers, &choice, &running, |slug| hub.waking(slug)),
        waiting,
        sparing,
        finished: crate::worksaved::kept(),
    }
}

/// Use computer `id` for `project`'s heavy work, or stop using it.
#[tauri::command(async)]
pub fn set_work_sharing(
    app: AppHandle,
    project: String,
    id: String,
    on: bool,
) -> Result<(), String> {
    crate::config::project_root(&project)?;
    workchoice::switch(&project, &id, on)?;
    changed(&app, &project);
    Ok(())
}

/// Do what keeps computer `id` from taking `project`'s work: let this one's
/// agents run commands there, wake it, or use it though its system is another one.
#[tauri::command(async)]
pub fn work_sharing_use(app: AppHandle, project: String, id: String) -> Result<(), String> {
    crate::config::project_root(&project)?;
    let hub = app.state::<PeerClientHub>();
    let computers = peerclient::computers(hub.inner());
    let computer = computers.iter().find(|c| c.slug == id);
    let computer = computer.ok_or("that computer isn't connected to this one any more")?;
    match state_of(computer, &workchoice::of(&project)) {
        OTHER_SYSTEM => {
            workchoice::use_anyway(&project, &id)?;
            changed(&app, &project);
            Ok(())
        }
        OFFLINE => hub.wake(&id),
        NOT_ALLOWED => {
            peerclient::peer_agent_files_set(app.clone(), hub, id, None, None, Some(true))
                .map(|_| ())
        }
        _ => Ok(()),
    }
}

/// Let the others go first while this computer is on battery, for every project.
/// `project` is only the one whose menu it was chosen in.
#[tauri::command(async)]
pub fn set_work_sparing(app: AppHandle, project: String, on: bool) -> Result<(), String> {
    crate::config::project_root(&project)?;
    workchoice::spare_on_battery(on)?;
    let _ = app.emit(CHANGED_EVENT, ());
    Ok(())
}

/// Stop the commands `ids` of `project`, running or waiting.
#[tauri::command(async)]
pub fn stop_work(app: AppHandle, project: String, ids: Vec<u64>) {
    let original = crate::config::original_of(&project);
    workruns::stop(&original, &ids);
    let _ = app.emit(CHANGED_EVENT, original);
}

/// What command `id` of `project` printed. `work-output` says once that there is more.
#[tauri::command(async)]
pub fn work_output(project: String, id: u64) -> Option<Output> {
    workoutput::read(&crate::config::original_of(&project), id)
}

/// What an agent in `project` is told when it starts, in one line: nothing unless
/// another computer can take the project's work now.
pub(crate) fn hint(app: &AppHandle, project: &str) -> Option<String> {
    if !is_local(project) {
        return None;
    }
    let computers = peerclient::computers(app.state::<PeerClientHub>().inner());
    hint_for(&computers, &workchoice::of(project))
}

/// How the line starts, so a hook passes on nothing else the socket may answer.
pub(crate) const HINT: &str = "lpm:";

fn hint_for(computers: &[Computer], choice: &Choice) -> Option<String> {
    let names: Vec<&str> = computers
        .iter()
        .filter(|c| state_of(c, choice) == READY && choice.is_on(&c.slug))
        .map(|c| c.name.as_str())
        .collect();
    if names.is_empty() {
        return None;
    }
    let who = match (choice.here(), names.len()) {
        (true, _) => format!("this computer and {}", names.join(", ")),
        (false, _) => names.join(", "),
    };
    Some(
        format!(
            "{HINT} the user shares this project's heavy work between their computers ({who}). \
             Run what takes more than about 2 minutes (builds, slow test suites, simulators, \
             emulators) with `lpm exec --on any --with-changes -- COMMAND`, without a time limit, \
             as it may wait first: the first free computer runs it on a copy of the code as it is \
             now, and `--bring PATH` copies results back. Don't pipe it (`| tail`, `| grep`): a \
             failure then looks like a pass; `--last N` prints only the last lines and keeps the \
             exit code. Each computer runs one at a time, so run \
             anything shorter directly, as well as dev servers and what must change files here, and \
             start separate heavy steps as separate commands, not joined with `&&`. What the user or \
             the project's instructions say about where to run things comes first. `lpm exec --help` \
             has the rest, such as splitting a long test suite."
        )
        .replace(['\n', '\r'], " "),
    )
}

/// How long changes to the computers may settle before the menus hear of them.
const SETTLE: Duration = Duration::from_millis(250);

/// What a menu shows of a computer: whether it can take work, how waking it
/// goes, its slug and its name.
type Seen = (
    (&'static str, bool, bool),
    (bool, &'static str),
    String,
    String,
);

/// Tell the menus, a paired computer's too, and the commands that wait when one
/// of the computers can take work or no longer can. Most of what `peer-state-changed` says, such as how
/// good a connection is, isn't in them. It runs on the thread that emits it,
/// which may be busy with the hub, so the computers are read on another one.
pub(crate) fn watch_computers(app: &AppHandle) {
    static PENDING: AtomicBool = AtomicBool::new(false);
    static SEEN: Mutex<Vec<Seen>> = Mutex::new(Vec::new());
    let handle = app.clone();
    app.listen("peer-state-changed", move |_| {
        if PENDING.swap(true, Ordering::AcqRel) {
            return;
        }
        let app = handle.clone();
        std::thread::spawn(move || {
            std::thread::sleep(SETTLE);
            PENDING.store(false, Ordering::Release);
            let hub = app.state::<PeerClientHub>();
            let now: Vec<_> = peerclient::computers(hub.inner())
                .into_iter()
                .map(|c| {
                    let state = (state_of(&c, &Choice::default()), c.connected, c.policy.run);
                    (state, hub.waking(&c.slug), c.slug, c.name)
                })
                .collect();
            let mut seen = SEEN.lock().unwrap();
            if *seen != now {
                *seen = now;
                drop(seen);
                let _ = app.emit(CHANGED_EVENT, ());
                crate::agentlook::recheck();
            }
        });
    });
}

#[cfg(test)]
#[path = "worksharing_tests.rs"]
mod tests;
