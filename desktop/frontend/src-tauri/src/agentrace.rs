//! Which computer a command for any of them (agentany.rs) goes to: the order they
//! are tried in, and the wait until one is free. Computers may join and leave
//! that wait while it lasts.
use crate::agentexec::TICK;
use std::collections::{HashMap, VecDeque};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

/// This computer, in `--on`, in `--prefer` and among the computers that ran one.
pub(crate) const HERE: &str = "here";
pub(crate) const STOPPED: &str = "lpm exec stopped, so nothing ran";
pub(crate) const DENIED: &str = "the command was denied in lpm";
pub(crate) const NONE_ON: &str =
    "none of the computers switched on for this project can take work now. \
    The user can switch another one on in the menu at the foot of the project in lpm";

/// What a computer says of the command it was asked to take; `R` is its turn there.
pub(crate) enum Event<R> {
    Won(R),
    /// Another run goes first there.
    Busy,
    /// lpm asks whether the command may run on it.
    Asking,
    Denied,
    /// It can't take it after all.
    Lost(String),
    /// It may take the command from now on.
    Joined,
    /// It may not any more, whatever it still says.
    Left,
    /// The user stopped the command, wherever it waits.
    Stopped,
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

/// The order to try `computers` in, as indexes: this one last when it is to be
/// `spared`, then `prefer` first, then the one whose last run is the longest ago.
pub(crate) fn order(computers: &[&str], prefer: &str, spared: bool, runs: &Runs) -> Vec<usize> {
    let mut spots: Vec<usize> = (0..computers.len()).collect();
    spots.sort_by_key(|i| {
        let name = computers[*i];
        (
            spared && name == HERE,
            name != prefer,
            runs.get(name).copied().unwrap_or(0),
        )
    });
    spots
}

/// How long a computer that was asked may say nothing at all before the next one
/// is asked too: one that went to sleep still counts as connected for a while.
pub(crate) const ANSWERS_IN: Duration = Duration::from_secs(3);

/// The computers a command may still go to, by index.
struct Field<S> {
    left: VecDeque<usize>,
    open: Vec<usize>,
    /// Another one was wanted when none was left.
    wanting: bool,
    /// The last one asked and when, until it says something.
    silent: Option<(usize, Instant)>,
    start: S,
}

impl<S: FnMut(usize)> Field<S> {
    fn step(&mut self) -> bool {
        let Some(spot) = self.left.pop_front() else {
            self.wanting = true;
            return false;
        };
        self.wanting = false;
        self.open.push(spot);
        self.silent = Some((spot, Instant::now()));
        (self.start)(spot);
        true
    }

    fn drop_out(&mut self, spot: usize) {
        self.open.retain(|s| *s != spot);
        self.left.retain(|s| *s != spot);
    }

    fn heard_from(&mut self, spot: usize) {
        self.silent.take_if(|(asked, _)| *asked == spot);
    }

    /// How long the last one asked may still say nothing.
    fn may_wait(&self, silence: Duration) -> Option<Duration> {
        self.silent
            .map(|(_, at)| silence.saturating_sub(at.elapsed()))
    }

    /// Whether one of them still may take it, the next one tried if need be.
    fn goes_on(&mut self) -> bool {
        !self.open.is_empty() || self.step()
    }
}

/// Stand in line at the `spots`, the next one once those before it are busy, say
/// nothing for `silence`, or a question about one has been open for `patience`,
/// until one is free. `say` passes a `PROGRESS` word on.
pub(crate) fn race<R>(
    spots: Vec<usize>,
    events: &Receiver<(usize, Event<R>)>,
    (silence, patience): (Duration, Duration),
    start: impl FnMut(usize),
    mut say: impl FnMut(&str) -> std::io::Result<()>,
) -> Result<(usize, R), String> {
    let mut field = Field {
        left: spots.into(),
        open: Vec::new(),
        wanting: false,
        silent: None,
        start,
    };
    field.step();
    let mut told = false;
    let mut asked: Option<Instant> = None;
    loop {
        if asked.is_some_and(|at| at.elapsed() >= patience) {
            asked = None;
            field.step();
        }
        let left = field.may_wait(silence);
        if left.is_some_and(|left| left.is_zero()) {
            field.silent = None;
            field.step();
            continue;
        }
        let event = events.recv_timeout(left.map_or(TICK, |left| left.min(TICK)));
        if let Ok((spot, _)) = &event {
            field.heard_from(*spot);
        }
        let word = match event {
            Err(RecvTimeoutError::Timeout) => "tick",
            Err(RecvTimeoutError::Disconnected) => return Err("the command was lost".into()),
            Ok((_, Event::Stopped)) => return Err(crate::workruns::STOPPED.into()),
            Ok((spot, Event::Joined)) => {
                field.left.push_back(spot);
                if field.wanting {
                    field.step();
                }
                continue;
            }
            Ok((spot, Event::Left)) => {
                field.drop_out(spot);
                if !field.goes_on() {
                    return Err(NONE_ON.into());
                }
                continue;
            }
            Ok((spot, _)) if !field.open.contains(&spot) => continue,
            Ok((spot, Event::Won(turn))) => return Ok((spot, turn)),
            Ok((_, Event::Denied)) => return Err(DENIED.into()),
            Ok((_, Event::Asking)) => {
                asked.get_or_insert_with(Instant::now);
                "waiting"
            }
            Ok((_, Event::Busy)) => {
                if field.step() || std::mem::replace(&mut told, true) {
                    continue;
                }
                "busy"
            }
            Ok((spot, Event::Lost(why))) => {
                field.drop_out(spot);
                if !field.step() && field.open.is_empty() {
                    return Err(why);
                }
                if std::mem::replace(&mut told, true) {
                    continue;
                }
                "busy"
            }
        };
        say(word).map_err(|_| STOPPED)?;
    }
}

#[cfg(test)]
#[path = "agentrace_tests.rs"]
mod tests;
