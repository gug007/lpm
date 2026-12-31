//! The commands that run on a project's code for `lpm exec` now, or wait to
//! (agentexec.rs, agentany.rs), as the menu at its foot lists them, and the stop
//! the user gives one there. Once one is over, how that went is kept (worksaved.rs),
//! and the end of what it printed for a while (workoutput.rs).
use crate::rt::AppHandle;
use crate::workoutput::{self, Ended};
use crate::worksaved::{self, Kept};
use crate::workwaits::{SentTo, Waits, Why};
use serde::Serialize;
use serde_json::json;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};
use tauri::Emitter;

/// With the project whose menu it is, or nothing when it may be any.
pub(crate) const CHANGED_EVENT: &str = "work-sharing-changed";
/// With `{ project, id }` of a command that printed more than was read.
pub(crate) const OUTPUT_EVENT: &str = "work-output";

/// What `lpm exec` says of a command stopped in the menu, so its agent doesn't
/// take it for a failure and start it again.
pub(crate) const STOPPED: &str =
    "the user stopped this command in lpm. Don't run it again unless they ask for it";

/// As much of a command as the record needs to tell what kind it was.
const LOGGED_CHARS: usize = 300;

enum At {
    /// Not known to wait yet: it may start at once.
    New,
    Waiting,
    On(String, Instant),
}

type Stop = Box<dyn Fn() + Send>;

struct Entry {
    id: u64,
    project: String,
    command: String,
    at: At,
    stopped: bool,
    stop: Option<Stop>,
    asked: Instant,
    /// Since when it has been on no computer, and for how long it was before.
    idle: Option<Instant>,
    waited: Duration,
    sent_to: SentTo,
    waits: Waits,
    /// When the command itself ended, with its exit code.
    ended: Option<(Instant, Option<i64>)>,
}

impl Entry {
    /// What is kept of it once it is over; None for one that got nowhere.
    fn record(&self) -> Option<Kept> {
        let ms = |time: Duration| time.as_millis() as i64;
        let (over, code) = self.ended.unwrap_or_else(|| (Instant::now(), None));
        let waited = self.waited + self.idle.map_or(Duration::ZERO, |since| over - since);
        let (on, ran) = match &self.at {
            At::New => return None,
            At::Waiting => (None, Duration::ZERO),
            At::On(computer, since) => (Some(computer.clone()), over - *since),
        };
        Some(Kept {
            id: self.id,
            project: self.project.clone(),
            command: self.command.chars().take(LOGGED_CHARS).collect(),
            on,
            at: crate::status::now_millis() - ms(over.elapsed()),
            waited_ms: ms(waited),
            sent_to: Some(self.sent_to.clone()),
            waits: self.waits.times(),
            ran_ms: ms(ran),
            took_ms: ms(over - self.asked),
            code: code.filter(|_| !self.stopped),
        })
    }
}

static RUNS: Mutex<Vec<Entry>> = Mutex::new(Vec::new());

/// One command of a project's, in its menu until dropped.
pub(crate) struct Run {
    /// None in tests.
    app: Option<AppHandle>,
    id: u64,
    project: String,
}

impl Run {
    pub(crate) fn new(app: &AppHandle, project: &str, command: &str, sent_to: SentTo) -> Run {
        let project = crate::config::original_of(project);
        let run = Run::listed(Some(app.clone()), project, command);
        run.with(|r| r.sent_to = sent_to);
        run
    }

    fn listed(app: Option<AppHandle>, project: String, command: &str) -> Run {
        // Not one of an earlier lpm's either: the record outlives it.
        static NEXT: LazyLock<AtomicU64> =
            LazyLock::new(|| AtomicU64::new(crate::status::now_millis() as u64 * 1000));
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        let now = Instant::now();
        RUNS.lock().unwrap().push(Entry {
            id,
            project: project.clone(),
            command: command.to_string(),
            at: At::New,
            stopped: false,
            stop: None,
            asked: now,
            idle: Some(now),
            waited: Duration::ZERO,
            sent_to: SentTo::default(),
            waits: Waits::default(),
            ended: None,
        });
        Run { app, id, project }
    }

    fn with<T>(&self, use_it: impl FnOnce(&mut Entry) -> T) -> Option<T> {
        let mut runs = RUNS.lock().unwrap();
        runs.iter_mut().find(|r| r.id == self.id).map(use_it)
    }

    fn changed(&self) {
        if let Some(app) = &self.app {
            let _ = app.emit(CHANGED_EVENT, &self.project);
        }
    }

    /// It waits for a computer.
    pub(crate) fn waits(&self) {
        let news = self.with(|r| {
            r.idle.get_or_insert_with(Instant::now);
            let was = std::mem::replace(&mut r.at, At::Waiting);
            !matches!(was, At::Waiting)
        });
        if news == Some(true) {
            self.changed();
        }
    }

    /// `computer`, its slug or "here", keeps it waiting for `why`, or no longer does.
    pub(crate) fn kept_by(&self, computer: &str, why: Option<Why>) {
        self.with(|r| r.waits.set(computer, why));
    }

    /// It runs on `computer`, its slug or "here", from now.
    pub(crate) fn runs_on(&self, computer: &str) {
        let news = self.with(|r| {
            let there = matches!(&r.at, At::On(on, _) if on == computer);
            r.waits.over();
            if let Some(since) = r.idle.take() {
                r.waited += since.elapsed();
            }
            if !there {
                r.at = At::On(computer.to_string(), Instant::now());
            }
            !there
        });
        if news == Some(true) {
            workoutput::begins(self.id, &self.project);
            self.changed();
        }
    }

    pub(crate) fn prints(&self, bytes: &[u8]) {
        let read = workoutput::add(self.id, bytes);
        if let Some(app) = self.app.as_ref().filter(|_| read) {
            let _ = app.emit(
                OUTPUT_EVENT,
                json!({ "project": self.project, "id": self.id }),
            );
        }
    }

    /// The command is over, though its results may still be copied back.
    pub(crate) fn ended(&self, code: Option<i64>) {
        self.with(|r| r.ended = Some((Instant::now(), code)));
    }

    pub(crate) fn stopped(&self) -> bool {
        self.with(|r| r.stopped).unwrap_or(false)
    }

    /// How to stop it from here on; at once when the user already has.
    pub(crate) fn on_stop(&self, stop: impl Fn() + Send + 'static) {
        self.with(|r| {
            if r.stopped {
                stop();
            }
            r.stop = Some(Box::new(stop));
        });
    }
}

impl Drop for Run {
    fn drop(&mut self) {
        let kept = self.with(|r| r.record()).flatten();
        RUNS.lock().unwrap().retain(|r| r.id != self.id);
        if let Some(run) = kept {
            let (ran_ms, code) = (run.ran_ms, run.code);
            workoutput::ends(self.id, Ended { ran_ms, code });
            if self.app.is_some() {
                worksaved::keep(&run);
            }
        }
        self.changed();
    }
}

/// A command as the menu shows it.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Command {
    pub(crate) id: u64,
    pub(crate) command: String,
    /// How long it has run. Not when it started: the computer showing the menu
    /// may have another idea of the time.
    pub(crate) ran_ms: u64,
}

/// The commands of `project`, an original: those that run, by computer, and
/// those that wait, the first one first.
pub(crate) fn of(project: &str) -> (Vec<(String, Command)>, Vec<Command>) {
    let (mut running, mut waiting) = (Vec::new(), Vec::new());
    for r in RUNS.lock().unwrap().iter() {
        if r.project != project || r.stopped {
            continue;
        }
        let shown = |ran_ms| Command {
            id: r.id,
            command: r.command.clone(),
            ran_ms,
        };
        match &r.at {
            At::New => {}
            At::Waiting => waiting.push(shown(0)),
            At::On(computer, since) => {
                running.push((computer.clone(), shown(since.elapsed().as_millis() as u64)))
            }
        }
    }
    (running, waiting)
}

/// Stop the commands `ids` of `project`, an original, running or not.
pub(crate) fn stop(project: &str, ids: &[u64]) {
    for r in RUNS.lock().unwrap().iter_mut() {
        if r.project == project && ids.contains(&r.id) && !r.stopped {
            r.stopped = true;
            if let Some(stop) = &r.stop {
                stop();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc::channel;

    fn run(project: &str, command: &str) -> Run {
        Run::listed(None, project.into(), command)
    }

    #[test]
    fn a_command_is_listed_where_it_is_and_only_for_its_project() {
        let (first, second) = (run("menu-a", "one"), run("menu-a", "two"));
        let other = run("menu-b", "three");
        other.waits();
        assert_eq!(of("menu-a"), (vec![], vec![]), "it may start at once");
        second.waits();
        first.runs_on("studio");
        let (running, waiting) = of("menu-a");
        assert_eq!(running[0].0, "studio");
        assert_eq!(running[0].1.command, "one");
        assert_eq!(waiting.len(), 1);
        assert_eq!(waiting[0].command, "two");
        drop(first);
        second.runs_on("here");
        let (running, waiting) = of("menu-a");
        assert_eq!((running.len(), waiting.len()), (1, 0));
        assert_eq!(running[0].0, "here");
    }

    #[test]
    fn a_command_keeps_its_time_while_it_stays_on_a_computer() {
        let r = run("menu-c", "one");
        r.runs_on("studio");
        std::thread::sleep(std::time::Duration::from_millis(30));
        r.runs_on("studio");
        assert!(of("menu-c").0[0].1.ran_ms >= 30);
        r.runs_on("mini");
        assert!(of("menu-c").0[0].1.ran_ms < 30, "started over there");
    }

    #[test]
    fn what_is_kept_tells_waiting_from_running() {
        let pause = || std::thread::sleep(Duration::from_millis(30));
        let kept = |r: &Run| r.with(|r| r.record()).flatten();
        let r = run("menu-e", &"x".repeat(LOGGED_CHARS + 1));
        assert!(kept(&r).is_none(), "it got nowhere yet");
        r.waits();
        pause();
        let waiting = kept(&r).unwrap();
        assert!(waiting.waited_ms >= 30);
        assert_eq!((waiting.on, waiting.ran_ms), (None, 0));
        r.runs_on("studio");
        r.waits();
        r.runs_on("mini");
        pause();
        r.ended(Some(3));
        let ended = kept(&r).unwrap();
        pause();
        let later = kept(&r).unwrap();
        assert_eq!(
            (later.ran_ms, later.took_ms),
            (ended.ran_ms, ended.took_ms),
            "copying results back isn't counted"
        );
        assert!(ended.ran_ms >= 30 && ended.took_ms >= 60);
        assert_eq!((ended.on.as_deref(), ended.code), (Some("mini"), Some(3)));
        assert_eq!(ended.command.len(), LOGGED_CHARS);
        stop("menu-e", &[r.id]);
        assert_eq!(kept(&r).unwrap().code, None, "stopped");
    }

    #[test]
    fn what_is_kept_says_what_it_waited_for_until_it_ran() {
        let pause = || std::thread::sleep(Duration::from_millis(30));
        let r = run("menu-f", "one");
        r.kept_by("here", Some(Why::Busy));
        r.kept_by("studio", Some(Why::Answer));
        r.waits();
        pause();
        r.runs_on("studio");
        let ran = r.with(|r| r.record()).flatten().unwrap();
        assert!(ran.waits["here"][&Why::Busy] >= 30);
        assert!(ran.waits["studio"][&Why::Answer] >= 30);
        pause();
        let later = r.with(|r| r.record()).flatten().unwrap();
        assert_eq!(later.waits, ran.waits, "it waits nowhere once it runs");
    }

    #[test]
    fn stopping_reaches_only_the_commands_named_and_once() {
        let (a, b) = (run("menu-d", "one"), run("menu-d", "two"));
        let (tx, rx) = channel();
        for (r, name) in [(&a, "a"), (&b, "b")] {
            let tx = tx.clone();
            r.runs_on("here");
            r.on_stop(move || tx.send(name).unwrap());
        }
        stop("menu-other", &[a.id, b.id]);
        assert!(!a.stopped(), "another project's menu");
        stop("menu-d", &[a.id]);
        stop("menu-d", &[a.id]);
        assert!(a.stopped() && !b.stopped());
        assert_eq!(of("menu-d").0.len(), 1, "gone from the menu at once");
        assert_eq!(rx.try_iter().collect::<Vec<_>>(), ["a"]);
        let later = tx.clone();
        a.on_stop(move || later.send("a again").unwrap());
        assert_eq!(rx.try_recv().unwrap(), "a again", "stopped already");
    }
}
