// The first steps a new install takes, which tell where people who try lpm and
// leave stopped: each is sent once, the moment it is taken, and the daily ping
// says which are done. What they are and how they're counted: ping/README.md.

use super::{allows, send, BASE};
use crate::config;
use chrono::{NaiveDate, Utc};
use reqwest::Url;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::Mutex;

pub(super) const FILE: &str = "first-steps.json";

static LOCK: Mutex<()> = Mutex::new(());
/// Steps already handled in this run, so a step taken often (a keystroke)
/// costs one atomic read.
static HANDLED: AtomicU8 = AtomicU8::new(0);

#[derive(Clone, Copy, Debug)]
pub enum Step {
    /// Began to add a project, whether or not one was added.
    Adding,
    Project,
    Service,
    Terminal,
    Agent,
    Phone,
}

impl Step {
    fn name(self) -> &'static str {
        match self {
            Step::Adding => "adding",
            Step::Project => "project",
            Step::Service => "service",
            Step::Terminal => "terminal",
            Step::Agent => "agent",
            Step::Phone => "phone",
        }
    }
}

#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
struct Unsent {
    step: String,
    age: String,
}

#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
pub(super) struct Steps {
    /// Off for an install that was there before steps were counted: it took
    /// its first steps long ago, so it says nothing about them.
    tracked: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    done: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    unsent: Vec<Unsent>,
}

/// Only an install from today or yesterday that hasn't pinged before then is
/// new enough for its first steps to be its first.
fn begin(installed: NaiveDate, last_ping: Option<NaiveDate>, today: NaiveDate) -> Steps {
    let recent = |day: NaiveDate| (today - day).num_days() <= 1;
    Steps {
        tracked: recent(installed) && last_ping.is_none_or(recent),
        ..Steps::default()
    }
}

fn write(path: &Path, steps: &Steps) {
    super::write_json(path, steps, "lpm's first steps");
}

fn load(dir: &Path, today: NaiveDate) -> Steps {
    let path = dir.join(FILE);
    if let Some(steps) = super::read_json(&path) {
        return steps;
    }
    let stamp = super::read_stamp(&dir.join(super::STAMP_FILE));
    let steps = begin(super::installed(dir, &stamp, today), stamp.last, today);
    write(&path, &steps);
    steps
}

/// The `s` the daily ping carries: the steps taken, or nothing when this
/// install doesn't track them.
pub(super) fn taken(dir: &Path, today: NaiveDate) -> Option<String> {
    let _guard = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let steps = load(dir, today);
    steps.tracked.then(|| steps.done.join(","))
}

fn note(dir: &Path, step: Step, age: &str, today: NaiveDate) -> bool {
    let _guard = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut steps = load(dir, today);
    if !steps.tracked || steps.done.iter().any(|s| s == step.name()) {
        return false;
    }
    steps.done.push(step.name().into());
    steps.unsent.push(Unsent {
        step: step.name().into(),
        age: age.into(),
    });
    write(&dir.join(FILE), &steps);
    true
}

fn step_url(base: &str, unsent: &Unsent) -> Option<Url> {
    let version = crate::commands_real::get_version();
    let mut url = Url::parse(base).ok()?.join("step").ok()?;
    url.query_pairs_mut()
        .append_pair("v", &version)
        .append_pair("os", std::env::consts::OS)
        .append_pair("step", &unsent.step)
        .append_pair("age", &unsent.age);
    Some(url)
}

/// Sends the steps not sent yet; one that can't go now waits for the next try.
pub(super) fn flush(dir: &Path, base: &str, send: impl Fn(&Url) -> bool) {
    let _guard = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let path = dir.join(FILE);
    let Some(mut steps) = super::read_json::<Steps>(&path) else {
        return;
    };
    if steps.unsent.is_empty() {
        return;
    }
    let before = steps.unsent.len();
    steps
        .unsent
        .retain(|unsent| !step_url(base, unsent).is_none_or(|url| send(&url)));
    if steps.unsent.len() != before {
        write(&path, &steps);
    }
}

fn record(dir: &Path, base: &str, step: Step, today: NaiveDate, send: impl Fn(&Url) -> bool) {
    let stamp = super::read_stamp(&dir.join(super::STAMP_FILE));
    let age = super::age_group(super::installed(dir, &stamp, today), today);
    if note(dir, step, age, today) {
        flush(dir, base, send);
    }
}

/// The person took `step`. A desktop app that sends the daily ping notes it
/// the first time and sends it; anything else does nothing.
pub fn step(step: Step) {
    let bit = 1u8 << step as u8;
    if HANDLED.load(Ordering::Relaxed) & bit != 0 {
        return;
    }
    let Some(base) = BASE.get().copied() else {
        return;
    };
    if HANDLED.fetch_or(bit, Ordering::Relaxed) & bit != 0 || crate::sys::headless() {
        return;
    }
    std::thread::spawn(move || {
        if allows(&config::load_settings()) {
            record(
                &config::lpm_dir(),
                base,
                step,
                Utc::now().date_naive(),
                send,
            );
        }
    });
}

/// Input from a terminal's own window. Only a key press sends one printable
/// character: what lpm writes itself and xterm's replies are longer, or
/// control codes, and a key typed in another script arrives hex-encoded.
pub fn typed(data: &str) {
    if keystroke(data) {
        step(Step::Terminal);
    }
}

fn keystroke(data: &str) -> bool {
    let mut chars = data.chars();
    matches!((chars.next(), chars.next()), (Some(c), None) if !c.is_control())
}

#[cfg(test)]
#[path = "steps_tests.rs"]
mod tests;
