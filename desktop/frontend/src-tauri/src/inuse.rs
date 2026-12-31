//! Whether anything is using a project's folder, asked before lpm deletes
//! something in it that would come back by itself. Everything found is about the
//! folder, not the project's name: another project can sit in the same folder or
//! inside it. A check that fails counts as use. A shell at its prompt and an
//! agent waiting for its next message don't, though what they started does.
use crate::config;
use crate::pty::PtyState;
use crate::rt::AppHandle;
use crate::services::ServiceState;
use crate::status::StatusStore;
use std::cell::Cell;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::Manager;

mod builds;
mod programs;
pub(crate) use builds::{Around, Build};
#[cfg(all(test, unix))]
pub(crate) use programs::tests::run_in;

/// Whether the system says which programs work or run in a folder.
pub(crate) const TELLS_PROGRAMS: bool = cfg!(unix);

/// How long one look serves while many small folders go one after another.
const FRESH: Duration = Duration::from_millis(200);

/// What is using a folder, in words for the user.
#[derive(Debug, PartialEq)]
pub(crate) struct InUse {
    /// With what to do about it: "Web is running. Stop it first."
    pub said: String,
    /// For a line that already names the project: "Its services are running".
    pub short: String,
    /// Whether lpm could look at all.
    pub checked: bool,
    /// The projects whose services run here, where nothing else of lpm's does: once
    /// they're stopped it's free.
    pub services: Vec<String>,
}

/// What is using `root`; None when nothing is.
pub(crate) fn look(app: &AppHandle, root: &Path) -> Option<InUse> {
    Folder::at(root).and_then(|f| f.ensure_idle(app)).err()
}

/// Whether a program works in `folder`, for one that belongs to no project.
pub(crate) fn has_program_in(folder: &Path) -> bool {
    let running = dunce::canonicalize(folder)
        .map_err(|e| e.to_string())
        .and_then(|folder| programs::inside(&folder, &HashSet::new()));
    !running.is_ok_and(|names| names.is_empty())
}

/// Whether a program runs from `folder`, which is resolved. Also when that can't be
/// told.
pub(crate) fn runs_from(folder: &Path) -> bool {
    let around = Around::of(folder, &HashSet::new());
    around.map_or(true, |around| around.runs_from(&[folder.to_path_buf()]))
}

/// What works in the project in `root`, which is resolved: while it's in use, a
/// build that none of it needs can go all the same.
pub(crate) fn around(app: &AppHandle, root: &Path) -> Result<Around, String> {
    Around::of(root, &agents(app, |_| true))
}

/// Runs `act` while nothing uses `root`, or says what does. No service of
/// `name` starts meanwhile, and `act` is handed the same check to repeat before
/// each thing it deletes.
pub(crate) fn while_idle<T>(
    app: &AppHandle,
    name: &str,
    root: &Path,
    act: impl FnOnce(&dyn Fn() -> Result<(), String>) -> Result<T, String>,
) -> Result<T, String> {
    hold(app, name, root, &|_| false, act)
}

/// [`while_idle`] for one `build`, which something else in the project, in the
/// resolved folder `root`, doesn't keep from going.
pub(crate) fn while_apart<T>(
    app: &AppHandle,
    name: &str,
    root: &Path,
    build: &Build,
    act: impl FnOnce(&dyn Fn() -> Result<(), String>) -> Result<T, String>,
) -> Result<T, String> {
    let is_apart =
        |why: &InUse| why.checked && around(app, root).is_ok_and(|around| !around.need(build));
    hold(app, name, root, &is_apart, act)
}

/// [`while_idle`] for what nothing in the project reads any more, so that working
/// there doesn't keep it from going. A program can still run from it, which `act` has
/// to look for ([`Around::runs_from`]).
pub(crate) fn while_known<T>(
    app: &AppHandle,
    name: &str,
    root: &Path,
    act: impl FnOnce(&dyn Fn() -> Result<(), String>) -> Result<T, String>,
) -> Result<T, String> {
    hold(app, name, root, &|why| why.checked && TELLS_PROGRAMS, act)
}

/// `is_fine` says whether a use of the folder isn't one that counts.
fn hold<T>(
    app: &AppHandle,
    name: &str,
    root: &Path,
    is_fine: &dyn Fn(&InUse) -> bool,
    act: impl FnOnce(&dyn Fn() -> Result<(), String>) -> Result<T, String>,
) -> Result<T, String> {
    let op = app.state::<ServiceState>().op_lock(name);
    let _held = op.lock().unwrap();
    let folder = Folder::at(root).map_err(|why| why.said)?;
    let looked = Cell::new(None::<Instant>);
    let still_idle = || {
        if looked.get().is_some_and(|at| at.elapsed() < FRESH) {
            return Ok(());
        }
        match folder.ensure_idle(app) {
            Err(why) if !is_fine(&why) => return Err(why.said),
            _ => {}
        }
        looked.set(Some(Instant::now()));
        Ok(())
    };
    still_idle()?;
    act(&still_idle)
}

struct Place {
    project: String,
    label: String,
    session: String,
}

/// A folder, and the projects in it or inside it.
struct Folder {
    path: PathBuf,
    places: Vec<Place>,
}

#[derive(Clone, Debug, PartialEq)]
enum Use {
    Service,
    Agent,
    WakingAgent,
    Action(String),
    Automation,
    Terminal,
}

impl Folder {
    fn at(root: &Path) -> Result<Self, InUse> {
        let path = dunce::canonicalize(root).map_err(|e| unchecked(&e.to_string()))?;
        let places = crate::deletable::projects_in(&path)
            .map_err(|e| unchecked(&e))?
            .into_iter()
            .map(|(project, _)| {
                let info = config::spawn_info(&project).map_err(|e| unchecked(&e))?;
                Ok(Place {
                    label: config::project_display_name(&project),
                    session: info.session,
                    project,
                })
            })
            .collect::<Result<_, InUse>>()?;
        Ok(Self { path, places })
    }

    fn ensure_idle(&self, app: &AppHandle) -> Result<(), InUse> {
        let sessions = crate::sessions::try_running_sessions().map_err(|e| unchecked(&e))?;
        if let Some(why) = first_use(&self.places, &sessions, &uses(app, &self.places)) {
            return Err(why);
        }
        let running = programs::inside(&self.path, &idle_agents(app)).map_err(|e| unchecked(&e))?;
        match programs::named(&running) {
            Some(names) => Err(InUse {
                said: format!("{names} is running in this folder. Close it first."),
                short: format!("{names} is running here"),
                checked: true,
                services: Vec::new(),
            }),
            None => Ok(()),
        }
    }
}

fn unchecked(why: &str) -> InUse {
    InUse {
        said: format!("lpm couldn't check what's using this folder: {why}"),
        short: "lpm couldn't check what's using it".into(),
        checked: false,
        services: Vec::new(),
    }
}

/// Everything lpm itself has going, by project.
fn uses(app: &AppHandle, places: &[Place]) -> Vec<(String, Use)> {
    let store = app.state::<Arc<StatusStore>>();
    let ptys = app.state::<PtyState>();
    let mut out: Vec<(String, Use)> = store
        .live_agent_entries()
        .into_iter()
        .map(|(project, _)| (project, Use::Agent))
        .collect();
    out.extend(
        crate::tab_close::starting_tabs()
            .iter()
            .filter_map(|tab| crate::pty::project_of(&ptys, tab))
            .map(|project| (project, Use::Agent)),
    );
    out.extend(
        crate::actions::running_background()
            .into_iter()
            .map(|(project, action)| (project, Use::Action(action))),
    );
    for place in places {
        if !store.scheduled_panes(&place.project).is_empty() {
            out.push((place.project.clone(), Use::WakingAgent));
        }
        if crate::jobs::working_in(&place.project) {
            out.push((place.project.clone(), Use::Automation));
        }
        // One on another machine can't be told, and isn't in this folder.
        let busy = crate::updatebusy::front_jobs(&ptys, Some(&place.project))
            .into_iter()
            .any(|job| match job.busy {
                Some(busy) => busy,
                None => crate::pty::local_session_pid(&ptys, &job.pane).is_some(),
            });
        if busy {
            out.push((place.project.clone(), Use::Terminal));
        }
    }
    out
}

fn first_use(
    places: &[Place],
    sessions: &HashSet<String>,
    uses: &[(String, Use)],
) -> Option<InUse> {
    let mut others = uses.iter().filter_map(|(project, what)| {
        let place = places.iter().find(|p| p.project == *project)?;
        Some(said(what, &place.label))
    });
    let running = || places.iter().filter(|p| sessions.contains(&p.session));
    let Some(first) = running().next() else {
        return others.next();
    };
    let names = || running().map(|p| p.project.clone()).collect();
    Some(InUse {
        services: others.next().map_or_else(names, |_| Vec::new()),
        ..said(&Use::Service, &first.label)
    })
}

fn said(what: &Use, label: &str) -> InUse {
    let (said, short) = match what {
        Use::Service => (
            format!("{label} is running. Stop it first."),
            "Its services are running".into(),
        ),
        Use::Agent => (
            format!("An agent is at work in {label}. Wait for it to finish, or stop it."),
            "An agent is working here".into(),
        ),
        Use::WakingAgent => (
            format!("An agent in {label} is set to carry on by itself. Close its tab first."),
            "An agent here is set to carry on by itself".into(),
        ),
        Use::Action(name) => (
            format!("The action {name} is running in {label}. Wait for it to finish, or stop it."),
            format!("The action {name} is running"),
        ),
        Use::Automation => (
            format!("An automation is running in {label}. Wait for it to finish, or stop it."),
            "An automation is running here".into(),
        ),
        Use::Terminal => (
            format!("A terminal in {label} is running a program. Close it first."),
            "A terminal here is running a program".into(),
        ),
    };
    InUse {
        said,
        short,
        checked: true,
        services: Vec::new(),
    }
}

/// The processes of each tab's agent that has nothing to do right now.
fn idle_agents(app: &AppHandle) -> HashSet<i32> {
    let live = app.state::<Arc<StatusStore>>().live_agent_panes();
    agents(app, |pane| !live.contains(pane))
}

/// The processes of the agents in the tabs that `counts` picks, without what those
/// started.
#[cfg(unix)]
fn agents(app: &AppHandle, counts: impl Fn(&String) -> bool) -> HashSet<i32> {
    let ptys = app.state::<PtyState>();
    crate::agentexit::followed()
        .into_iter()
        .filter(|(pane, _)| counts(pane))
        .filter_map(|(pane, pid)| {
            let shell = crate::pty::local_session_pid(&ptys, &pane)?;
            Some(programs::from_shell(shell, pid as i32))
        })
        .flatten()
        .collect()
}

#[cfg(windows)]
fn agents(_: &AppHandle, _: impl Fn(&String) -> bool) -> HashSet<i32> {
    HashSet::new()
}

#[cfg(test)]
#[path = "inuse_tests.rs"]
mod tests;
