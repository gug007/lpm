//! The line for this computer's heavy work: runs that paired computers' agents
//! send here with their code (`lpm exec --with-changes`), and the ones its own
//! agents run here through `--on any` (agentany.rs). They are builds and tests,
//! and two sets of simulators at once would leave this machine short of memory.
//! First come, first served.
use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};

/// A turn went with the connection that waited for it.
pub(crate) const TURN_GONE: &str = "its turn there is gone. Run it again";

/// How often a computer short of memory looks again.
const LOOK_AGAIN: Duration = Duration::from_secs(2);
/// How long one keeps a run off while it is short of memory. Past this they may
/// all be, and the run goes ahead rather than never.
const HOLD_OFF: Duration = Duration::from_secs(15 * 60);

struct Place {
    id: u64,
    what: String,
}

pub(crate) struct Line {
    places: Mutex<VecDeque<Place>>,
    moved: Condvar,
}

pub(crate) static HEAVY: Line = Line::new();

/// The front of the line, until dropped.
pub(crate) struct Turn {
    line: &'static Line,
    id: u64,
}

impl Drop for Turn {
    fn drop(&mut self) {
        self.line.leave(self.id);
    }
}

impl Line {
    pub(crate) const fn new() -> Self {
        Line {
            places: Mutex::new(VecDeque::new()),
            moved: Condvar::new(),
        }
    }

    fn places(&self) -> MutexGuard<'_, VecDeque<Place>> {
        self.places.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn leave(&self, id: u64) {
        self.places().retain(|p| p.id != id);
        self.moved.notify_all();
    }

    /// Wait for `what`'s turn, telling `behind` what runs now each time that
    /// changes. None once it is no longer `wanted`; [`Line::recheck`] makes a
    /// waiting one look again.
    pub(crate) fn turn(
        &'static self,
        what: &str,
        wanted: &dyn Fn() -> bool,
        mut behind: impl FnMut(&str),
    ) -> Option<Turn> {
        static NEXT: AtomicU64 = AtomicU64::new(1);
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        let turn = Turn { line: self, id };
        let mut places = self.places();
        places.push_back(Place {
            id,
            what: what.to_string(),
        });
        let mut told = None;
        loop {
            if !wanted() {
                drop(places);
                return None;
            }
            let Some(front) = places.front().filter(|p| p.id != id) else {
                return Some(turn);
            };
            if told != Some(front.id) {
                told = Some(front.id);
                let what = front.what.clone();
                drop(places);
                behind(&what);
                places = self.places();
                continue;
            }
            places = self.moved.wait(places).unwrap_or_else(|e| e.into_inner());
        }
    }

    /// [`Line::turn`] for a run that another computer could take as well: not
    /// while this one is `short` of memory, which `behind` hears as None.
    pub(crate) fn spare_turn(
        &'static self,
        what: &str,
        short: &dyn Fn() -> bool,
        wanted: &dyn Fn() -> bool,
        mut behind: impl FnMut(Option<&str>),
    ) -> Option<Turn> {
        let until = Instant::now() + HOLD_OFF;
        let holds_off = || short() && Instant::now() < until;
        loop {
            if holds_off() {
                behind(None);
            }
            while holds_off() {
                let places = self.places();
                if !wanted() {
                    return None;
                }
                drop(self.moved.wait_timeout(places, LOOK_AGAIN));
            }
            let turn = self.turn(what, wanted, |ahead| behind(Some(ahead)))?;
            if !holds_off() {
                return Some(turn);
            }
        }
    }

    pub(crate) fn recheck(&self) {
        let _places = self.places();
        self.moved.notify_all();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicBool;
    use std::sync::mpsc::channel;
    use std::sync::Arc;
    use std::time::Duration;

    fn line() -> &'static Line {
        Box::leak(Box::new(Line::new()))
    }

    #[test]
    fn the_next_run_waits_for_the_one_before_it_and_hears_what_that_is() {
        let line = line();
        let first = line.turn("gradlew check", &|| true, |_| panic!("nothing is ahead"));
        let (tx, rx) = channel();
        let waiting = std::thread::spawn(move || {
            let told = tx.clone();
            let turn = line.turn("parity test", &|| true, |what| {
                told.send(what.to_string()).unwrap();
            });
            tx.send("started".into()).unwrap();
            drop(turn);
        });
        let wait = Duration::from_secs(5);
        assert_eq!(rx.recv_timeout(wait).unwrap(), "gradlew check");
        assert!(rx.recv_timeout(Duration::from_millis(100)).is_err());
        drop(first);
        assert_eq!(rx.recv_timeout(wait).unwrap(), "started");
        waiting.join().unwrap();
        assert!(line.places().is_empty());
    }

    #[test]
    fn a_computer_short_of_memory_takes_a_run_only_once_it_has_room() {
        let line = line();
        let short = Arc::new(AtomicBool::new(true));
        let (tx, rx) = channel();
        let is_short = short.clone();
        let waiting = std::thread::spawn(move || {
            let short = || is_short.load(Ordering::SeqCst);
            line.spare_turn("a", &short, &|| true, |_| tx.send(()).unwrap())
                .is_some()
        });
        rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert!(
            line.turn("b", &|| true, |_| panic!("nothing is ahead"))
                .is_some(),
            "it holds no place meanwhile"
        );
        short.store(false, Ordering::SeqCst);
        line.recheck();
        assert!(waiting.join().unwrap());
    }

    #[test]
    fn a_run_no_longer_wanted_stops_waiting_for_memory() {
        let line = line();
        assert!(line.spare_turn("a", &|| true, &|| false, |_| {}).is_none());
    }

    #[test]
    fn a_run_stopped_while_it_waits_gives_up_its_place() {
        let line = line();
        let first = line.turn("a", &|| true, |_| {});
        let wanted = Arc::new(AtomicBool::new(true));
        let (tx, rx) = channel();
        let asks = wanted.clone();
        let waiting = std::thread::spawn(move || {
            line.turn("b", &|| asks.load(Ordering::SeqCst), |_| {
                tx.send(()).unwrap();
            })
            .is_some()
        });
        rx.recv_timeout(Duration::from_secs(5)).unwrap();
        wanted.store(false, Ordering::SeqCst);
        line.recheck();
        assert!(!waiting.join().unwrap());
        drop(first);
        assert!(line.turn("c", &|| true, |_| panic!("b is gone")).is_some());
    }
}
