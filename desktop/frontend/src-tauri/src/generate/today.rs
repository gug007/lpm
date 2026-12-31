// Today's spend against the daily limit, for one project: what was made, what is
// being made right now, and the higher limit a person allowed it until midnight.
use super::ledger::{self, Usage};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

/// The limits Settings offers, in dollars (DAILY_LIMITS in src/generate.ts).
const STEPS: [u32; 4] = [1, 2, 5, 10];

/// Money spoken for by files that are being made: they reach the ledger once saved.
static HELD: Mutex<f64> = Mutex::new(0.0);

pub(crate) struct Held(f64);

impl Drop for Held {
    fn drop(&mut self) {
        *HELD.lock().unwrap() -= self.0;
    }
}

/// What today has come to: the files made, and the money held for those being made.
pub(crate) struct Today {
    pub made: Usage,
    held: f64,
}

impl Today {
    pub(crate) fn cents(&self) -> f64 {
        self.made.today_cents + self.held
    }
}

/// Sets `cents` aside until the file is saved, when `goes`, told what today has
/// come to, says it may; else gives that back. Two requests can't both take the
/// last of a limit.
pub(crate) fn hold(cents: f64, goes: impl FnOnce(&Today) -> bool) -> Result<Held, Today> {
    hold_beside(
        || ledger::usage(ledger::today_start(), ledger::today_start()),
        cents,
        goes,
    )
}

/// `made` is read with HELD locked: a file that is saved moves from there to the
/// ledger, and one that did so in between would be in neither.
fn hold_beside(
    made: impl FnOnce() -> Usage,
    cents: f64,
    goes: impl FnOnce(&Today) -> bool,
) -> Result<Held, Today> {
    let mut held = HELD.lock().unwrap();
    let today = Today {
        made: made(),
        held: *held,
    };
    if !goes(&today) {
        return Err(today);
    }
    *held += cents;
    Ok(Held(cents))
}

/// The next limit that still has room for `cents` more, in dollars.
pub(crate) fn next_step(limit_cents: f64, spent: f64, cents: f64) -> Option<u32> {
    STEPS.into_iter().find(|step| {
        let step = f64::from(*step) * 100.0;
        step > limit_cents && spent + cents <= step
    })
}

/// A project's limit for one day.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
struct Raised {
    /// When that day started, in seconds.
    day: i64,
    dollars: u32,
}

fn path() -> PathBuf {
    crate::config::lpm_dir().join("generate-raised.json")
}

fn load() -> HashMap<String, Raised> {
    std::fs::read_to_string(path())
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn save(all: &HashMap<String, Raised>) {
    let _ = std::fs::create_dir_all(crate::config::lpm_dir());
    if let Ok(bytes) = serde_json::to_vec(all) {
        let _ = crate::fsatomic::write(&path(), &bytes, crate::fsatomic::Mode::Exact(0o600));
    }
}

fn of_day(all: &HashMap<String, Raised>, project: &str, day: i64) -> Option<f64> {
    all.get(project)
        .filter(|raised| raised.day == day)
        .map(|raised| f64::from(raised.dollars) * 100.0)
}

/// Today's limit for `project` in cents, when a person raised it.
pub(crate) fn raised(project: &str) -> Option<f64> {
    if project.is_empty() {
        return None;
    }
    of_day(&load(), project, ledger::today_start())
}

/// Lets `project` spend up to `dollars` until midnight.
pub(crate) fn raise(project: &str, dollars: u32) {
    let day = ledger::today_start();
    let mut all = load();
    all.retain(|_, raised| raised.day == day);
    all.insert(project.to_string(), Raised { day, dollars });
    save(&all);
}

pub(crate) fn forget_raised() {
    save(&HashMap::new());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_next_limit_is_the_first_with_room() {
        assert_eq!(next_step(200.0, 195.0, 13.0), Some(5));
        assert_eq!(next_step(200.0, 495.0, 13.0), Some(10));
        assert_eq!(next_step(500.0, 495.0, 13.0), Some(10));
        assert_eq!(next_step(1000.0, 995.0, 13.0), None);
        assert_eq!(next_step(300.0, 295.0, 13.0), Some(5));
    }

    #[test]
    fn a_raised_limit_is_one_projects_and_one_days() {
        let all = HashMap::from([(
            "web".to_string(),
            Raised {
                day: 100,
                dollars: 5,
            },
        )]);
        assert_eq!(of_day(&all, "web", 100), Some(500.0));
        assert_eq!(of_day(&all, "web", 200), None);
        assert_eq!(of_day(&all, "docs", 100), None);
    }

    #[test]
    fn what_is_being_made_counts_until_it_is_saved() {
        let hold = || hold_beside(Usage::default, 60.0, |today| today.cents() + 60.0 <= 100.0);
        let first = hold().ok().expect("there's room for one");
        assert!(hold().is_err());
        drop(first);
        assert!(hold().is_ok());
    }

    #[test]
    fn a_file_saved_while_another_asks_still_counts() {
        let first = hold_beside(Usage::default, 5.0, |_| true).ok().unwrap();
        let mut saving = None;
        let before_it_was_saved = || {
            saving = Some(std::thread::spawn(move || drop(first)));
            std::thread::sleep(std::time::Duration::from_millis(50));
            Usage {
                today_cents: 92.0,
                ..Default::default()
            }
        };
        let second = hold_beside(before_it_was_saved, 5.0, |today| {
            today.cents() + 5.0 <= 100.0
        });
        assert!(second.is_err(), "92 spent, 5 on its way and 5 more");
        saving.unwrap().join().unwrap();
    }
}
