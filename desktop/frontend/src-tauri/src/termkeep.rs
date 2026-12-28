// Terminals that outlive lpm. Each tab's shell runs in the terminal host
// (termhost.rs), so quitting with agents at work can leave them running, and
// an update's restart always does. When lpm starts it takes back everything the
// host still runs before any window asks about its tabs, along with what those
// agents were last seen doing, and each pane replays the output it missed.
use crate::pty::{self, PtyState};
use crate::rt::AppHandle;
use crate::status::{StatusEntry, StatusStore};
use crate::termhosted::Meta;
use std::collections::{BTreeSet, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::{Arc, Condvar, LazyLock, Mutex};
use std::time::Duration;
use tauri::{Emitter, Manager, State};

/// Settings key that turns hosting off, for a machine where it misbehaves.
const SETTING: &str = "keepTerminalsRunning";
/// Told to a Mac driving this computer: restarting lpm here, an update's
/// included, leaves its terminals and agents running.
pub(crate) const KEEPS_TERMINALS_FEATURE: &str = "keepsTerminals";
/// How long a window's question about its tabs waits for the startup adoption.
const ADOPT_WAIT: Duration = Duration::from_secs(5);

/// Whether new terminals start in the host.
pub fn hosting() -> bool {
    if cfg!(test) {
        return false;
    }
    crate::config::load_settings()
        .get(SETTING)
        .and_then(|v| v.as_bool())
        != Some(false)
}

static ADOPTED: LazyLock<(Mutex<bool>, Condvar)> = LazyLock::new(Default::default);

/// Terminals taken back from the host at startup that no tab has claimed yet.
static UNCLAIMED: LazyLock<Mutex<HashSet<String>>> = LazyLock::new(Mutex::default);

/// Wait until the host's terminals are back, or the wait runs out.
pub fn wait_adopted() {
    let (done, ready) = &*ADOPTED;
    let held = done.lock().unwrap();
    let _ = ready.wait_timeout_while(held, ADOPT_WAIT, |done| !*done);
}

fn adoption_done() {
    let (done, ready) = &*ADOPTED;
    *done.lock().unwrap() = true;
    ready.notify_all();
}

pub fn start(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let adopted = adopt_all(&app);
        crate::status::schedules::settle(&app);
        restore_statuses(&app, &adopted);
        adoption_done();
        crate::tell_when::restore(&app, &adopted);
        crate::agent_checkpoint_lost::end_lost(&adopted);
    });
}

/// Take back every terminal the host runs, an older build's included. A host
/// from another build that holds none is retired instead, so the next terminal
/// starts one of this build.
fn adopt_all(app: &AppHandle) -> HashSet<String> {
    let mut adopted = HashSet::new();
    let Ok(host) = crate::termclient::hello() else {
        return adopted;
    };
    if !host.drivable() {
        return adopted;
    }
    let Ok(terminals) = crate::termclient::list() else {
        return adopted;
    };
    if terminals.is_empty() {
        if host.version != crate::updates::current_version() {
            crate::termclient::retire();
        }
        return adopted;
    }
    let state = app.state::<PtyState>();
    let mut projects = BTreeSet::new();
    for info in terminals {
        let Ok(meta) = serde_json::from_value::<Meta>(info.meta.clone()) else {
            continue;
        };
        // Left by an lpm that didn't get to end it: no window shows it any more.
        if meta.quick {
            let _ = crate::termclient::query(&crate::termproto::Request::Kill { id: info.id });
            continue;
        }
        let ssh = meta
            .remote
            .then(|| crate::config::spawn_info(&meta.project).ok())
            .flatten()
            .filter(|i| i.is_remote)
            .map(|i| i.ssh);
        if let Some(ssh) = &ssh {
            crate::statusfwd::ensure_status_forward(app, ssh);
        }
        let project = meta.project.clone();
        match pty::adopt_hosted(app, &state, &info, meta, ssh) {
            Ok(()) => {
                adopted.insert(info.id);
                projects.insert(project);
            }
            Err(e) => eprintln!("lpm: could not take back terminal {}: {e}", info.id),
        }
    }
    for project in projects {
        let _ = app.emit(crate::remote::TERMINALS_CHANGED_EVENT, project);
    }
    UNCLAIMED.lock().unwrap().extend(adopted.iter().cloned());
    adopted
}

/// Whether a restored tab can take terminal `id` back with its scrollback,
/// which its pane then asks for (`show_terminal`). One the app runs itself
/// can't be, so it is stopped and the tab starts afresh.
#[tauri::command(async)]
pub fn adopt_terminal(app: AppHandle, state: State<'_, PtyState>, id: String) -> bool {
    wait_adopted();
    if pty::is_hosted(&state, &id) {
        UNCLAIMED.lock().unwrap().remove(&id);
        pty::hide_terminal(&state, &id);
        return true;
    }
    if pty::session_exists(&state, &id) {
        let _ = pty::stop_terminal(app, state, id);
    }
    false
}

/// Replay terminal `id` onto its pane's fresh screen, then stream it live. One
/// already showing sends a new pane what it wrote before the pane was there. False
/// when neither is coming, as the terminal isn't running.
#[tauri::command(async)]
pub fn show_terminal(state: State<'_, PtyState>, id: String) -> bool {
    pty::show_terminal(&state, &id)
}

/// Terminals of `project` the host kept that no restored tab took back, handed
/// over once so the window can open a tab for each.
#[tauri::command(async)]
pub fn unclaimed_terminals(state: State<'_, PtyState>, project: String) -> Vec<String> {
    wait_adopted();
    let mut unclaimed = UNCLAIMED.lock().unwrap();
    let mut ids: Vec<String> = unclaimed
        .iter()
        .filter(|id| pty::project_of(&state, id).as_deref() == Some(project.as_str()))
        .cloned()
        .collect();
    ids.sort();
    for id in &ids {
        unclaimed.remove(id);
    }
    ids
}

/// Whether every open terminal outlives lpm, so a quit or restart ends none.
#[tauri::command]
pub fn terminals_survive_quit(app: AppHandle) -> bool {
    let state = app.state::<PtyState>();
    let all_hosted = state
        .sessions
        .lock()
        .unwrap()
        .values()
        .all(|s| s.outlives_app());
    hosting() && all_hosted
}

const UNDECIDED: u8 = 0;
const KEEP: u8 = 1;
const STOP: u8 = 2;

/// What quitting does with the host's terminals, once someone chose.
static ON_QUIT: AtomicU8 = AtomicU8::new(UNDECIDED);

/// What quitting does with the host's terminals: `keep` leaves them running.
pub fn decide(keep: bool) {
    ON_QUIT.store(if keep { KEEP } else { STOP }, Ordering::SeqCst);
}

/// Whether quitting leaves the host's terminals running. A quit nobody chose —
/// the Dock's, a logout, a window that didn't answer — keeps them only while an
/// agent in one is at work and the setting keeps terminals running, as ending
/// that takes someone choosing to. Otherwise it stops them, as the app menu's
/// Quit does (quitGuard.ts), so no shell or dev server goes on unseen.
pub fn keep_on_quit(app: &AppHandle) -> bool {
    match ON_QUIT.load(Ordering::SeqCst) {
        KEEP => true,
        STOP => false,
        _ => hosting() && agents_at_work(app),
    }
}

fn agents_at_work(app: &AppHandle) -> bool {
    let state = app.state::<PtyState>();
    app.state::<Arc<StatusStore>>()
        .live_agent_entries()
        .iter()
        .any(|(_, entry)| pty::is_hosted(&state, &entry.pane_id))
}

/// End the app's terminals, and the host's too unless `keep`. Kept ones leave a
/// note of what their agents were doing for the next lpm.
pub fn end_terminals(app: &AppHandle, keep: bool) {
    if keep {
        crate::status::schedules::save(&app.state::<Arc<StatusStore>>());
        save_statuses(app);
    }
    pty::end_terminals(&app.state::<PtyState>(), keep);
}

fn statuses_path() -> PathBuf {
    crate::config::lpm_dir().join("kept-agents.json")
}

static SAVED: LazyLock<Mutex<Vec<u8>>> = LazyLock::new(Mutex::default);

/// Keep what the agents are doing written down as it changes: the terminals outlive
/// an lpm that crashed too. Not before the last run's note was read.
pub fn note_statuses(app: &AppHandle) {
    if *ADOPTED.0.lock().unwrap() {
        save_statuses(app);
    }
}

/// Write down what the agents in kept terminals were doing, for the next lpm.
fn save_statuses(app: &AppHandle) {
    let state = app.state::<PtyState>();
    let kept: Vec<(String, StatusEntry)> = app
        .state::<Arc<StatusStore>>()
        .live_agent_entries()
        .into_iter()
        .filter(|(_, entry)| pty::is_hosted(&state, &entry.pane_id))
        .collect();
    let mut saved = SAVED.lock().unwrap();
    if kept.is_empty() {
        if !saved.is_empty() && std::fs::remove_file(statuses_path()).is_ok() {
            saved.clear();
        }
        return;
    }
    let Ok(bytes) = serde_json::to_vec(&kept) else {
        return;
    };
    let mode = crate::fsatomic::Mode::Exact(0o600);
    if *saved != bytes && crate::fsatomic::write(&statuses_path(), &bytes, mode).is_ok() {
        *saved = bytes;
    }
}

fn restore_statuses(app: &AppHandle, adopted: &HashSet<String>) {
    let path = statuses_path();
    let Ok(bytes) = std::fs::read(&path) else {
        return;
    };
    let _ = std::fs::remove_file(&path);
    let Ok(kept) = serde_json::from_slice::<Vec<(String, StatusEntry)>>(&bytes) else {
        return;
    };
    let store = app.state::<Arc<StatusStore>>();
    let mut changed = BTreeSet::new();
    for (project, entry) in kept {
        if adopted.contains(&entry.pane_id) && store.store(&project, entry).is_some() {
            changed.insert(project);
        }
    }
    // A turn that ended while lpm was closed reported to no one, so only the
    // sweep can retire what was saved of it, and it sleeps until woken.
    if !changed.is_empty() {
        crate::agentturn::nudge();
    }
    for project in changed {
        let _ = app.emit("status-changed", &project);
    }
}
