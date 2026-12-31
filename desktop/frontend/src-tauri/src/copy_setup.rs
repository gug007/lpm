//! What gets a new copy ready to work in: its dependencies' install, then its
//! original's setup script. The copy is listed before they are through, so its
//! project says what runs in it (`setup`), and what that prints can be read and
//! the rest called off.
use crate::copy_script_run::{self, Line, Told};
use crate::copy_steps;
use crate::rt::AppHandle;
use serde::Serialize;
use std::cell::Cell;
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::Emitter;
use tempfile::NamedTempFile;

/// More was printed since a copy's setup output was last read: `{ name }`.
pub const OUTPUT_EVENT: &str = "copy-setup-output";
/// How the error starts when it was called off. Frontends look for it
/// (src/copyScripts.ts).
const STOPPED: &str = "Setup was stopped";
const SHOWN: u64 = 64 * 1024;
const LONGEST_END: Duration = Duration::from_secs(5);

pub(crate) struct Step {
    pub kind: copy_steps::Step,
    pub command: String,
    pub root: PathBuf,
    pub env: BTreeMap<String, String>,
    pub limit: Option<Duration>,
    /// What the error says when it fails.
    pub failed: String,
}

/// What runs in a copy now, as its project shows it.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Now {
    command: String,
    /// When the first command started, in milliseconds since 1970.
    started_at: u64,
}

struct Running {
    now: Now,
    log: Arc<NamedTempFile>,
    mouth: Sender<Told>,
    stopped: bool,
}

fn running() -> MutexGuard<'static, BTreeMap<String, Running>> {
    static RUNNING: Mutex<BTreeMap<String, Running>> = Mutex::new(BTreeMap::new());
    RUNNING.lock().unwrap_or_else(|e| e.into_inner())
}

/// A copy's setup, from when the copy is listed until all of it is through.
pub(crate) struct Setup {
    copy: String,
    steps: Vec<Step>,
    log: Arc<NamedTempFile>,
    ear: Receiver<Told>,
    mouth: Sender<Told>,
}

impl Setup {
    /// None when nothing has to run.
    pub(crate) fn of(copy: &str, steps: Vec<Step>) -> Result<Option<Self>, String> {
        let Some(first) = steps.first() else {
            return Ok(None);
        };
        let log = Arc::new(NamedTempFile::new().map_err(|e| e.to_string())?);
        let (mouth, ear) = mpsc::channel();
        let now = Now {
            command: first.command.clone(),
            started_at: crate::gitscratch::now_ms(),
        };
        running().insert(
            copy.to_string(),
            Running {
                now,
                log: log.clone(),
                mouth: mouth.clone(),
                stopped: false,
            },
        );
        Ok(Some(Self {
            copy: copy.to_string(),
            steps,
            log,
            ear,
            mouth,
        }))
    }

    /// Runs the steps up to the first that fails. `changed` when another one
    /// starts, `more` when something was printed since the last reading.
    pub(crate) fn run(self, changed: impl Fn(), more: impl Fn()) -> Result<(), String> {
        let line = Line {
            log: self.log.path(),
            ear: &self.ear,
            mouth: &self.mouth,
            more: &more,
            read: Cell::new(None),
        };
        for (i, step) in self.steps.iter().enumerate() {
            if i > 0 {
                if let Some(known) = running().get_mut(&self.copy) {
                    known.now.command = step.command.clone();
                }
                changed();
            }
            copy_steps::at(step.kind);
            let ended =
                copy_script_run::follow(&step.command, &step.root, &step.env, step.limit, &line);
            if let Err(e) = ended {
                let stopped = running().get(&self.copy).is_some_and(|r| r.stopped);
                return Err(if stopped {
                    let copy = crate::config::project_display_name(&self.copy);
                    format!("{STOPPED} in {copy}")
                } else {
                    format!("{}: {e}", step.failed)
                });
            }
        }
        Ok(())
    }
}

impl Drop for Setup {
    fn drop(&mut self) {
        running().remove(&self.copy);
    }
}

/// Runs `setup` and says in the app what changes meanwhile.
pub(crate) fn run(app: &AppHandle, setup: Setup) -> Result<(), String> {
    let copy = setup.copy.clone();
    let changed = || {
        let _ = app.emit("projects-changed", ());
    };
    let outcome = setup.run(changed, || {
        let _ = app.emit(OUTPUT_EVENT, serde_json::json!({ "name": copy }));
    });
    changed();
    outcome
}

/// What sets `copy` up now, if anything does.
pub(crate) fn of(copy: &str) -> Option<Now> {
    running().get(copy).map(|r| r.now.clone())
}

/// What `name`'s setup printed so far, or null once it's over. The
/// `copy-setup-output` event says once after each reading that there is more.
#[tauri::command(async)]
pub fn copy_setup_output(name: String) -> Option<String> {
    let (log, mouth) = {
        let all = running();
        let setup = all.get(&name)?;
        (setup.log.clone(), setup.mouth.clone())
    };
    let upto = copy_script_run::length(log.path());
    let file = std::fs::File::open(log.path()).ok()?;
    let mut lines = copy_script_run::lines_after(file, 0, SHOWN);
    if upto > SHOWN && lines.len() > 1 {
        // Its start is cut off.
        lines.remove(0);
    }
    let _ = mouth.send(Told::Read(upto));
    Some(lines.join("\n"))
}

/// Ends what sets `copy` up, and waits for that: its folder is about to go.
pub(crate) fn end(copy: &str) {
    stop_copy_setup(copy.to_string());
    let asked = Instant::now();
    while of(copy).is_some() && asked.elapsed() < LONGEST_END {
        std::thread::sleep(Duration::from_millis(50));
    }
}

/// Ends what sets `name` up. The copy stays as far as it got.
#[tauri::command(async)]
pub fn stop_copy_setup(name: String) {
    if let Some(setup) = running().get_mut(&name) {
        setup.stopped = true;
        let _ = setup.mouth.send(Told::Stop);
    }
}

#[cfg(all(test, unix))]
#[path = "copy_setup_tests.rs"]
mod tests;
