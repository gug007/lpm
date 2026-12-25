// The first syncs under way, one per folder on another machine. The dialog that
// started one can close, so what is running is kept here: asked for again, it is
// the same run that answers rather than a second one.
//
// A first sync outlives a lost connection: it waits for that machine and goes on.
// It also outlives lpm: the scheduler hands one it finds unfinished back here.
use crate::gitbring::{check_cancelled, Done};
use crate::peerclient::{is_lost, PEER_REQUEST_TIMED_OUT};
use std::collections::HashMap;
use std::sync::{Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant};

/// A connection coming back wakes a waiting run, so this is only a backstop.
const WAKE_BACKSTOP: Duration = Duration::from_secs(60);
const RETRIES: u32 = 2;
const RETRY_PAUSE: Duration = Duration::from_secs(5);

#[derive(Clone, PartialEq, Eq, Hash)]
struct Source {
    slug: String,
    root: String,
}

#[derive(Clone)]
pub(crate) struct Step {
    pub(crate) phase: String,
    pub(crate) received: u64,
    pub(crate) total: u64,
}

struct Run {
    id: String,
    project: String,
    last: Option<Step>,
}

fn runs() -> &'static Mutex<HashMap<Source, Run>> {
    static RUNS: OnceLock<Mutex<HashMap<Source, Run>>> = OnceLock::new();
    RUNS.get_or_init(Default::default)
}

/// One folder's first sync, held for as long as it runs.
pub(crate) struct Claim {
    source: Source,
    pub(crate) id: String,
}

impl Claim {
    pub(crate) fn slug(&self) -> &str {
        &self.source.slug
    }

    pub(crate) fn set_project(&self, project: &str) {
        if let Some(run) = runs().lock().unwrap().get_mut(&self.source) {
            run.project = project.to_string();
        }
    }
}

impl Drop for Claim {
    fn drop(&mut self) {
        runs().lock().unwrap().remove(&self.source);
        crate::gitbring::forget_cancel(&self.id);
    }
}

/// Claim a folder's first sync, or the id of the one already running.
pub(crate) fn claim(slug: &str, root: &str) -> Result<Claim, String> {
    let source = Source {
        slug: slug.to_string(),
        root: root.to_string(),
    };
    let mut runs = runs().lock().unwrap();
    if let Some(run) = runs.get(&source) {
        return Err(run.id.clone());
    }
    let id = uuid::Uuid::new_v4().to_string();
    let run = Run {
        id: id.clone(),
        project: String::new(),
        last: None,
    };
    runs.insert(source.clone(), run);
    Ok(Claim { source, id })
}

/// Keep how far a run is, for a dialog that opens on it later.
pub(crate) fn note(id: &str, phase: &str, received: u64, total: u64) {
    if let Some(run) = runs().lock().unwrap().values_mut().find(|r| r.id == id) {
        run.last = Some(Step {
            phase: phase.to_string(),
            received,
            total,
        });
    }
}

pub(crate) fn last_step(id: &str) -> Option<Step> {
    let runs = runs().lock().unwrap();
    runs.values().find(|r| r.id == id)?.last.clone()
}

/// Cancel the first sync filling `project`, if one is running.
pub(crate) fn cancel_for(project: &str) -> bool {
    let id = {
        let runs = runs().lock().unwrap();
        runs.values()
            .find(|r| r.project == project)
            .map(|r| r.id.clone())
    };
    let Some(id) = id else {
        return false;
    };
    crate::gitbring::cancel(&id);
    wake();
    true
}

fn wakes() -> &'static (Mutex<u64>, Condvar) {
    static WAKES: OnceLock<(Mutex<u64>, Condvar)> = OnceLock::new();
    WAKES.get_or_init(Default::default)
}

/// A connection came back or a run was cancelled: have the waiting ones look.
pub(crate) fn wake() {
    let (count, cv) = wakes();
    *count.lock().unwrap() += 1;
    cv.notify_all();
}

/// Park until `ready` answers, or for `limit` at most. Fails once cancelled.
fn wait(
    id: &str,
    limit: Option<Duration>,
    ready: impl Fn() -> Result<bool, String>,
) -> Result<(), String> {
    let until = limit.map(|l| Instant::now() + l);
    let (count, cv) = wakes();
    loop {
        let seen = *count.lock().unwrap();
        check_cancelled(id)?;
        if ready()? {
            return Ok(());
        }
        let left = match until {
            Some(until) => until.saturating_duration_since(Instant::now()),
            None => WAKE_BACKSTOP,
        };
        if left.is_zero() {
            return Ok(());
        }
        let guard = count.lock().unwrap();
        let _ = cv.wait_timeout_while(guard, left, |now| *now == seen);
    }
}

/// Run `transfer` until it lands. A connection that goes is waited out, however
/// long that takes; any other fault worth another go gets a few.
/// `reach` answers whether that machine can be asked now.
pub(crate) fn see_through(
    id: &str,
    reach: impl Fn() -> Result<(), String>,
    waiting: impl Fn(),
    mut transfer: impl FnMut() -> Result<Done, String>,
) -> Result<Done, String> {
    let mut retries = 0;
    loop {
        let error = match transfer() {
            Ok(done) => return Ok(done),
            Err(error) => error,
        };
        check_cancelled(id)?;
        if is_lost(&error) {
            waiting();
            wait(id, None, || match reach() {
                Ok(()) => Ok(true),
                Err(e) if is_lost(&e) => Ok(false),
                Err(e) => Err(e),
            })?;
        } else if retries < RETRIES && worth_another_go(&error) {
            retries += 1;
            wait(id, Some(RETRY_PAUSE), || Ok(false))?;
        } else {
            return Err(error);
        }
    }
}

fn worth_another_go(error: &str) -> bool {
    error == PEER_REQUEST_TIMED_OUT || crate::gitfollowrun::is_transient(error)
}

#[cfg(test)]
#[path = "gitfirstsync_tests.rs"]
mod tests;
