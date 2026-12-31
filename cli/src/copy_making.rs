//! The copy `lpm duplicate` or `lpm worktree` is waiting on, drawn in place in a
//! terminal: what is done, the step under way and how long it has taken, and
//! what is left. The app says a step only when it changes, so the time is
//! counted here.

use crate::style::Style;
use crate::term;
use crate::util::{and_list, cut, took};
use serde::Deserialize;
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

#[derive(Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
enum Step {
    Copy,
    Worktree,
    Pull,
    Install,
    Setup,
    /// A newer app's own.
    #[serde(other)]
    Other,
}

impl Step {
    fn done(self) -> &'static str {
        match self {
            Step::Copy => "copied the folder",
            Step::Worktree => "made the worktree",
            Step::Pull => "pulled the newest commits",
            Step::Install => "installed packages",
            Step::Setup => "ran the setup script",
            Step::Other => "",
        }
    }

    fn now(self) -> &'static str {
        match self {
            Step::Copy => "copying the folder",
            Step::Worktree => "making the worktree",
            Step::Pull => "pulling the newest commits",
            Step::Install => "installing packages",
            Step::Setup => "running the setup script",
            Step::Other => "working on it",
        }
    }

    fn next(self) -> &'static str {
        match self {
            Step::Copy => "the folder",
            Step::Worktree => "the worktree",
            Step::Pull => "the newest commits",
            Step::Install => "the packages",
            Step::Setup => "the setup script",
            Step::Other => "",
        }
    }
}

#[derive(Deserialize, Debug, PartialEq)]
struct Stage {
    name: String,
    #[serde(default)]
    done: Vec<Step>,
    now: Step,
    #[serde(default)]
    then: Vec<Step>,
}

struct Shown {
    count: u32,
    made: u32,
    stage: Option<Stage>,
    since: Instant,
    rows: usize,
}

/// Draws on stderr from the first step the app tells until it's dropped.
pub struct Making {
    shown: Arc<Mutex<Shown>>,
    ticker: Option<(Sender<()>, JoinHandle<()>)>,
}

impl Making {
    pub fn new(count: u32) -> Self {
        Making {
            shown: Arc::new(Mutex::new(Shown {
                count,
                made: 0,
                stage: None,
                since: Instant::now(),
                rows: 0,
            })),
            ticker: None,
        }
    }

    pub fn step(&mut self, payload: &str) {
        let Ok(stage) = serde_json::from_str(payload) else {
            return;
        };
        {
            let mut shown = lock(&self.shown);
            shown.stage = Some(stage);
            shown.since = Instant::now();
            shown.draw();
        }
        let shown = self.shown.clone();
        self.ticker.get_or_insert_with(|| {
            let (stop, stopped) = mpsc::channel();
            let ticks = std::thread::spawn(move || loop {
                let next = lock(&shown).next_second();
                if stopped.recv_timeout(next) != Err(RecvTimeoutError::Timeout) {
                    return;
                }
                lock(&shown).draw();
            });
            (stop, ticks)
        });
    }

    /// The copy it draws is there, so its line can take the place.
    pub fn made(&self) {
        let mut shown = lock(&self.shown);
        shown.made += 1;
        shown.clear();
    }
}

impl Drop for Making {
    fn drop(&mut self) {
        if let Some((stop, ticks)) = self.ticker.take() {
            drop(stop);
            let _ = ticks.join();
        }
        lock(&self.shown).clear();
    }
}

fn lock(shown: &Mutex<Shown>) -> MutexGuard<'_, Shown> {
    shown.lock().unwrap_or_else(|e| e.into_inner())
}

impl Shown {
    /// Until the time shown changes.
    fn next_second(&self) -> Duration {
        let spent = self.since.elapsed().subsec_millis();
        Duration::from_millis(u64::from(1010 - spent))
    }

    fn draw(&mut self) {
        let Some(stage) = &self.stage else { return };
        let rows = rows(
            &term::stderr_style(),
            stage,
            (self.made + 1, self.count),
            self.since.elapsed().as_secs(),
            term::width().unwrap_or(80),
        );
        term::write_stderr(&format!("{}{}\n", up(self.rows), rows.join("\n")));
        self.rows = rows.len();
    }

    fn clear(&mut self) {
        self.stage = None;
        if self.rows > 0 {
            term::write_stderr(&up(self.rows));
        }
        self.rows = 0;
    }
}

/// Back to the first of the `rows` drawn last, with all of them gone.
fn up(rows: usize) -> String {
    match rows {
        0 => String::new(),
        rows => format!("\x1b[{rows}A\r\x1b[J"),
    }
}

/// One terminal line each, however narrow, so the next drawing finds them all.
fn rows(s: &Style, stage: &Stage, (nth, of): (u32, u32), secs: u64, width: usize) -> Vec<String> {
    let cut = |text: &str, taken: usize| cut(text, width.saturating_sub(taken + 1));
    let mut rows = vec![cut(&format!("making {} ({nth}/{of})", stage.name), 0)];
    let done = stage.done.iter().map(|step| step.done());
    rows.extend(
        done.filter(|text| !text.is_empty())
            .map(|text| format!("  {} {}", s.green("✓"), cut(text, 4))),
    );
    let time = match secs {
        0 => String::new(),
        secs => format!("  {}", took(secs)),
    };
    let taken = 4 + time.chars().count();
    let time = if time.is_empty() { time } else { s.dim(&time) };
    rows.push(format!("  … {}{time}", cut(stage.now.now(), taken)));
    let then: Vec<&str> = stage.then.iter().map(|step| step.next()).collect();
    let then: Vec<&str> = then.into_iter().filter(|text| !text.is_empty()).collect();
    if !then.is_empty() {
        rows.push(s.dim(&cut(&format!("    then {}", and_list(&then)), 0)));
    }
    rows
}

#[cfg(test)]
mod tests {
    use super::*;

    const PLAIN: Style = Style { on: false };

    fn stage(json: &str) -> Stage {
        serde_json::from_str(json).unwrap()
    }

    #[test]
    fn a_copy_shows_what_is_done_what_runs_and_what_is_left() {
        let stage = stage(
            r#"{"name":"saas-app-Qm2TxL","done":["copy","pull"],"now":"install","then":["setup"]}"#,
        );
        assert_eq!(
            rows(&PLAIN, &stage, (2, 3), 72, 80),
            [
                "making saas-app-Qm2TxL (2/3)",
                "  ✓ copied the folder",
                "  ✓ pulled the newest commits",
                "  … installing packages  1m 12s",
                "    then the setup script",
            ]
        );
        assert_eq!(
            rows(&Style { on: true }, &stage, (2, 3), 72, 80)[3],
            "  … installing packages\x1b[2m  1m 12s\x1b[0m"
        );
    }

    #[test]
    fn a_worktree_starts_with_all_that_comes_after_it() {
        let stage = stage(r#"{"name":"a","now":"worktree","then":["pull","install","setup"]}"#);
        assert_eq!(
            rows(&PLAIN, &stage, (1, 1), 0, 80),
            [
                "making a (1/1)",
                "  … making the worktree",
                "    then the newest commits, the packages and the setup script",
            ]
        );
    }

    #[test]
    fn no_line_wraps_in_a_narrow_terminal() {
        let stage = stage(
            r#"{"name":"a-very-long-project-name-k3F9ab","done":["copy"],"now":"pull","then":["install","setup"]}"#,
        );
        let rows = rows(&PLAIN, &stage, (1, 12), 3700, 24);
        assert!(rows.iter().all(|row| row.chars().count() < 24), "{rows:?}");
        assert!(rows[2].ends_with("1h 1m"), "{rows:?}");
    }

    #[test]
    fn a_newer_apps_step_is_no_problem() {
        let stage = stage(r#"{"name":"a","done":["polish"],"now":"wax","then":["buff"]}"#);
        assert_eq!(
            rows(&PLAIN, &stage, (1, 1), 5, 80),
            ["making a (1/1)", "  … working on it  5s"]
        );
    }

    #[test]
    fn drawing_again_goes_back_over_its_own_rows() {
        assert_eq!(up(0), "");
        assert_eq!(up(5), "\x1b[5A\r\x1b[J");
    }
}
