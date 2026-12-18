//! Bringing a crashed service back: one whose config says `restart: on-crash`
//! runs again in its pane a moment after it fails. Each try waits twice as long
//! as the one before, and after five lpm leaves it crashed. A service that then
//! stays up has its count forgotten. One that was stopped, here or by a signal
//! that asks a process to end, stays stopped.
//!
//! The counts live here, in the app, so a service is brought back while lpm is
//! open. paneexit.rs hands over every pane it just looked at, once a second.
use crate::config;
use crate::rt::AppHandle;
use crate::services::ServiceState;
use crate::sessionproto::PaneInfo;
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager};

pub const TRIES: u32 = 5;
const FIRST_WAIT: Duration = Duration::from_secs(2);
/// Up this long, a service is working again and its next crash counts as the first.
const STEADY_MS: i64 = 60_000;

/// A pane and when the service in it started, as a restart keeps the pane.
type Run = (String, i64);

#[derive(Clone, Debug, PartialEq)]
enum Next {
    /// Started again at this time.
    At(Instant),
    /// Being started; the next run ends this.
    Starting,
    /// Started: only the count is still of use, for if it crashes again.
    Ran,
    /// This crash stays as it is.
    Left,
    GaveUp,
}

#[derive(Clone, Debug)]
struct Entry {
    project: String,
    service: String,
    /// The run whose crash this is about.
    started: i64,
    /// How many times it was started again since it last stayed up.
    tries: u32,
    next: Next,
    /// `next`, on the clock a window counts down to.
    at_ms: i64,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Due {
    pub(crate) pane: String,
    pub(crate) started: i64,
    pub(crate) project: String,
    pub(crate) service: String,
}

/// What a crashed service's project info says lpm is doing about it.
#[derive(Clone, Debug, PartialEq)]
pub enum Restarting {
    Waiting { at: i64, wait: u64, attempt: u32 },
    GaveUp,
}

#[derive(Default)]
struct Book {
    entries: HashMap<String, Entry>,
    /// Crashes of services that aren't set to restart, so their config is read once.
    left: HashSet<Run>,
}

/// systemd's on-failure reads these the same way: a process ended by a hangup, an
/// interrupt or a terminate was asked to end. The last is Ctrl+C on Windows.
fn asked_to_end(code: i32) -> bool {
    matches!(code, 129 | 130 | 143 | -1_073_741_510)
}

fn crashed(pane: &PaneInfo) -> bool {
    pane.ended
        && !pane.service.is_empty()
        && pane
            .code
            .is_some_and(|code| code != 0 && !asked_to_end(code))
}

fn wait_before(tries: u32) -> Duration {
    FIRST_WAIT * 2u32.pow(tries)
}

impl Book {
    /// `project_of` names the project of a crashed pane whose service is set to
    /// restart. Returns whether anything a window shows changed, and what is due.
    fn look(
        &mut self,
        now: Instant,
        now_ms: i64,
        panes: &[PaneInfo],
        project_of: impl Fn(&PaneInfo) -> Option<String>,
    ) -> (bool, Vec<Due>) {
        let mut changed = false;
        self.entries.retain(|id, _| {
            let Some(pane) = panes.iter().find(|p| p.id == *id) else {
                return false;
            };
            let steady = !pane.ended && now_ms - pane.started >= STEADY_MS;
            !steady
        });
        for pane in panes {
            if let Some(entry) = self.entries.get_mut(&pane.id) {
                if entry.next == Next::Starting && entry.started != pane.started {
                    entry.next = Next::Ran;
                }
            }
        }
        let crashes: Vec<&PaneInfo> = panes.iter().filter(|p| crashed(p)).collect();
        self.left
            .retain(|(id, started)| crashes.iter().any(|p| p.id == *id && p.started == *started));
        for pane in crashes {
            let run = (pane.id.clone(), pane.started);
            let before = self.entries.get(&pane.id);
            if self.left.contains(&run) || before.is_some_and(|e| e.started == pane.started) {
                continue;
            }
            let Some(project) = project_of(pane) else {
                self.entries.remove(&pane.id);
                self.left.insert(run);
                continue;
            };
            let up_for = if pane.started > 0 {
                now_ms - pane.started
            } else {
                0
            };
            let tries = before.map_or(0, |e| if up_for >= STEADY_MS { 0 } else { e.tries });
            let wait = wait_before(tries);
            self.entries.insert(
                pane.id.clone(),
                Entry {
                    project,
                    service: pane.service.clone(),
                    started: pane.started,
                    tries,
                    next: if tries < TRIES {
                        Next::At(now + wait)
                    } else {
                        Next::GaveUp
                    },
                    at_ms: now_ms + wait.as_millis() as i64,
                },
            );
            changed = true;
        }
        let mut due = Vec::new();
        for (pane, entry) in &mut self.entries {
            if matches!(entry.next, Next::At(at) if at <= now) {
                entry.next = Next::Starting;
                entry.tries += 1;
                due.push(Due {
                    pane: pane.clone(),
                    started: entry.started,
                    project: entry.project.clone(),
                    service: entry.service.clone(),
                });
            }
        }
        (changed, due)
    }

    fn states(&self, project: &str) -> HashMap<String, Restarting> {
        self.entries
            .values()
            .filter(|e| e.project == project)
            .filter_map(|e| {
                let attempt = match e.next {
                    Next::At(_) => e.tries + 1,
                    Next::Starting => e.tries,
                    Next::GaveUp => return Some((e.service.clone(), Restarting::GaveUp)),
                    Next::Ran | Next::Left => return None,
                };
                let state = Restarting::Waiting {
                    at: e.at_ms,
                    wait: wait_before(attempt - 1).as_secs(),
                    attempt,
                };
                Some((e.service.clone(), state))
            })
            .collect()
    }

    /// Leave a crashed service as it is. Its entry stays, so this crash isn't
    /// taken up again.
    fn stop_trying(&mut self, project: &str, service: &str) -> bool {
        let waiting = self.entries.values_mut().find(|e| {
            e.project == project && e.service == service && matches!(e.next, Next::At(_))
        });
        match waiting {
            Some(entry) => {
                entry.next = Next::Left;
                true
            }
            None => false,
        }
    }

    /// A start that didn't happen leaves the service crashed.
    fn not_started(&mut self, due: &Due) {
        if let Some(entry) = self.entries.get_mut(&due.pane) {
            if entry.started == due.started && entry.next == Next::Starting {
                entry.next = Next::Left;
            }
        }
    }

    fn settled(&self, pane: &PaneInfo) -> bool {
        !crashed(pane)
            || self.left.contains(&(pane.id.clone(), pane.started))
            || self.entries.get(&pane.id).is_some_and(|e| {
                e.started == pane.started && matches!(e.next, Next::Left | Next::GaveUp)
            })
    }
}

fn book() -> &'static Mutex<Book> {
    static BOOK: OnceLock<Mutex<Book>> = OnceLock::new();
    BOOK.get_or_init(Default::default)
}

/// Looks at every pane: schedules what just crashed, and starts what is due.
pub fn look(app: &AppHandle, panes: &[PaneInfo]) {
    let (changed, due) = {
        let mut book = book().lock().unwrap();
        if book.entries.is_empty() && !panes.iter().any(crashed) {
            return;
        }
        let now_ms = crate::status::now_millis();
        book.look(Instant::now(), now_ms, panes, restarted_project)
    };
    for due in due {
        let app = app.clone();
        std::thread::spawn(move || {
            let state = app.state::<ServiceState>();
            if let Err(error) = crate::services::restart_crashed(&app, &state, &due) {
                eprintln!("[restart] {}: {error}", due.service);
                book().lock().unwrap().not_started(&due);
            }
            let _ = app.emit("projects-changed", ());
        });
    }
    if changed {
        let _ = app.emit("projects-changed", ());
    }
}

/// The project a crashed pane is in, when its service is set to restart.
fn restarted_project(pane: &PaneInfo) -> Option<String> {
    let project = config::project_names()
        .into_iter()
        .find(|name| config::session_name(name).is_ok_and(|session| session == pane.session))?;
    let info = config::spawn_info(&project).ok()?;
    let restart = info.services.get(&pane.service)?.restart.as_ref()?;
    restart.on_crash().unwrap_or(false).then_some(project)
}

/// Whether the crash `due` is about is still the service's newest.
pub(crate) fn still_due(due: &Due) -> bool {
    let known = book()
        .lock()
        .unwrap()
        .entries
        .get(&due.pane)
        .is_some_and(|e| e.started == due.started);
    known
        && crate::sessions::all_panes()
            .iter()
            .any(|p| p.id == due.pane && p.started == due.started && crashed(p))
}

/// Someone started or stopped the service, so its crashes count afresh.
pub fn forget(project: &str, service: &str) {
    book()
        .lock()
        .unwrap()
        .entries
        .retain(|_, e| !(e.project == project && e.service == service));
}

pub fn clear(project: &str) {
    book()
        .lock()
        .unwrap()
        .entries
        .retain(|_, e| e.project != project);
}

/// Whether an ended pane stays as it is. Until then its crash isn't news: lpm is
/// about to start the service again, or hasn't looked at the crash yet.
pub fn settled(pane: &PaneInfo) -> bool {
    book().lock().unwrap().settled(pane)
}

/// What lpm is doing about each of a project's crashed services.
pub fn states(project: &str) -> HashMap<String, Restarting> {
    book().lock().unwrap().states(project)
}

/// Adds it to a crashed service's info.
pub fn annotate(info: &mut serde_json::Value, state: Option<&Restarting>) {
    if info.get("exited").is_none() {
        return;
    }
    match state {
        Some(Restarting::Waiting { at, wait, attempt }) => {
            info["restarting"] = json!({ "at": at, "wait": wait, "try": attempt, "of": TRIES });
        }
        Some(Restarting::GaveUp) => info["gaveUpAfter"] = json!(TRIES),
        None => {}
    }
}

/// Leave a crashed service stopped instead of starting it again.
#[tauri::command(async)]
pub fn stop_restarting_service(app: AppHandle, name: String, service_name: String) {
    if book().lock().unwrap().stop_trying(&name, &service_name) {
        let _ = app.emit("projects-changed", ());
    }
}

#[cfg(test)]
#[path = "autorestart_tests.rs"]
mod tests;
