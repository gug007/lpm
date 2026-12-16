//! Which computer a command for any of them (agentany.rs) goes to: the order they
//! are tried in, and the wait until one is free.
use crate::agentexec::TICK;
use crate::runqueue::Turn;
use std::collections::HashMap;
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

/// This computer, in `--on`, in `--prefer` and among the computers that ran one.
pub(crate) const HERE: &str = "here";
pub(crate) const STOPPED: &str = "lpm exec stopped, so nothing ran";

pub(crate) enum Won<R> {
    Here(Turn),
    There(usize, R),
}

pub(crate) enum Event<R> {
    Won(Won<R>),
    /// Another run goes first there.
    Busy,
    /// lpm asks whether the command may run on another computer.
    Asking,
    Denied,
    /// That computer can't take it after all.
    Lost(String),
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Spot {
    Here,
    There(usize),
}

/// Computer (its slug, or [`HERE`]) → when it last took a run, as a count.
pub(crate) type Runs = HashMap<String, u64>;

pub(crate) fn runs() -> &'static Mutex<Runs> {
    static RUNS: OnceLock<Mutex<Runs>> = OnceLock::new();
    RUNS.get_or_init(Default::default)
}

pub(crate) fn note_run(runs: &mut Runs, computer: &str) {
    let next = runs.values().max().map_or(1, |last| last + 1);
    runs.insert(computer.to_string(), next);
}

/// This computer, if it may be `here`, and the `others`, by slug: `prefer`
/// first, then the one whose last run is the longest ago.
pub(crate) fn order(here: bool, others: &[&str], prefer: &str, runs: &Runs) -> Vec<Spot> {
    let name = |spot: &Spot| match spot {
        Spot::Here => HERE,
        Spot::There(i) => others[*i],
    };
    let mut spots: Vec<Spot> = here.then_some(Spot::Here).into_iter().collect();
    spots.extend((0..others.len()).map(Spot::There));
    spots.sort_by_key(|s| (name(s) != prefer, runs.get(name(s)).copied().unwrap_or(0)));
    spots
}

/// Stand in line at the `spots`, the next one once those before it are busy or
/// a question about one has been open for `patience`, until one is free. `say`
/// passes a `PROGRESS` word on.
pub(crate) fn race<R>(
    spots: Vec<Spot>,
    events: &Receiver<Event<R>>,
    patience: Duration,
    mut start: impl FnMut(Spot),
    mut say: impl FnMut(&str) -> std::io::Result<()>,
) -> Result<Won<R>, String> {
    let mut left = spots.into_iter();
    let mut open = 0;
    let mut step = |open: &mut usize| match left.next() {
        Some(spot) => {
            *open += 1;
            start(spot);
            true
        }
        None => false,
    };
    step(&mut open);
    let mut told = false;
    let mut asked: Option<Instant> = None;
    loop {
        if asked.is_some_and(|at| at.elapsed() >= patience) {
            asked = None;
            step(&mut open);
        }
        let word = match events.recv_timeout(TICK) {
            Ok(Event::Won(won)) => return Ok(won),
            Ok(Event::Denied) => return Err("the command was denied in lpm".into()),
            Ok(Event::Asking) => {
                asked.get_or_insert_with(Instant::now);
                "waiting"
            }
            Ok(event) => {
                if let Event::Lost(why) = event {
                    open -= 1;
                    if !step(&mut open) && open == 0 {
                        return Err(why);
                    }
                } else if step(&mut open) {
                    continue;
                }
                if std::mem::replace(&mut told, true) {
                    continue;
                }
                "busy"
            }
            Err(RecvTimeoutError::Timeout) => "tick",
            Err(RecvTimeoutError::Disconnected) => return Err("the command was lost".into()),
        };
        say(word).map_err(|_| STOPPED)?;
    }
}

#[cfg(test)]
#[path = "agentrace_tests.rs"]
mod tests;
