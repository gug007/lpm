//! The line for this computer's heavy work: runs that paired computers' agents
//! send here with their code (`lpm exec --with-changes`), and the ones its own
//! agents run here through `--on any` (agentany.rs). They are builds and tests,
//! and two sets of simulators at once would leave this machine short of memory.
//! First come, first served, except that a run another computer could take as
//! well lets others by while this one is short of memory.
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
    /// Another computer could take it as well, so it lets the ones behind it by
    /// while this one is short of memory. Its own run keeps this up to date.
    spare: bool,
    runs: bool,
}

pub(crate) struct Line {
    places: Mutex<VecDeque<Place>>,
    moved: Condvar,
    /// Whether this computer is short of memory.
    short: &'static (dyn Fn() -> bool + Sync),
}

pub(crate) static HEAVY: Line = Line::new(&crate::memroom::short);

/// The run that goes now, until dropped.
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
    pub(crate) const fn new(short: &'static (dyn Fn() -> bool + Sync)) -> Self {
        Line {
            places: Mutex::new(VecDeque::new()),
            moved: Condvar::new(),
            short,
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
        self.wait(what, &|| false, wanted, |ahead| {
            ahead.into_iter().for_each(&mut behind)
        })
    }

    /// [`Line::turn`] for a run that, while it is `spare`, another computer could
    /// take as well: not while this one is short of memory, which `behind` hears
    /// as None.
    pub(crate) fn spare_turn(
        &'static self,
        what: &str,
        spare: &dyn Fn() -> bool,
        wanted: &dyn Fn() -> bool,
        behind: impl FnMut(Option<&str>),
    ) -> Option<Turn> {
        let until = Instant::now() + HOLD_OFF;
        let spare = || Instant::now() < until && spare();
        self.wait(what, &spare, wanted, behind)
    }

    /// The run that goes now. Whoever looks picks it for all of them, so they go
    /// in the order they came whichever of them wakes first. None while each of
    /// them waits for memory.
    fn next<'a>(&self, places: &'a mut VecDeque<Place>) -> Option<&'a Place> {
        if let Some(runs) = places.iter().position(|p| p.runs) {
            return places.get(runs);
        }
        let next = places.iter_mut().find(|p| !p.spare || !(self.short)())?;
        next.runs = true;
        self.moved.notify_all();
        Some(next)
    }

    fn wait(
        &'static self,
        what: &str,
        spare: &dyn Fn() -> bool,
        wanted: &dyn Fn() -> bool,
        mut behind: impl FnMut(Option<&str>),
    ) -> Option<Turn> {
        static NEXT: AtomicU64 = AtomicU64::new(1);
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        let turn = Turn { line: self, id };
        let mut places = self.places();
        places.push_back(Place {
            id,
            what: what.to_string(),
            spare: false,
            runs: false,
        });
        let mut told = None;
        loop {
            if !wanted() {
                drop(places);
                return None;
            }
            if let Some(own) = places.iter_mut().find(|p| p.id == id) {
                own.spare = spare();
            }
            let ahead = self.next(&mut places).map(|p| (p.id, p.what.clone()));
            let now = ahead.as_ref().map(|(id, _)| *id);
            if now == Some(id) {
                return Some(turn);
            }
            if told != Some(now) {
                told = Some(now);
                drop(places);
                behind(ahead.as_ref().map(|(_, what)| what.as_str()));
                places = self.places();
                continue;
            }
            places = if now.is_none() {
                let waited = self.moved.wait_timeout(places, LOOK_AGAIN);
                waited.unwrap_or_else(|e| e.into_inner()).0
            } else {
                self.moved.wait(places).unwrap_or_else(|e| e.into_inner())
            };
        }
    }

    /// Whether nothing runs here or waits to.
    pub(crate) fn is_empty(&self) -> bool {
        self.places().is_empty()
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
        line_with(&Arc::default())
    }

    /// One on a computer that is `short` of memory while that is set.
    fn line_with(short: &Arc<AtomicBool>) -> &'static Line {
        let short = short.clone();
        let short = Box::leak(Box::new(move || short.load(Ordering::SeqCst)));
        Box::leak(Box::new(Line::new(short)))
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
    fn runs_that_wait_for_memory_go_in_the_order_they_came() {
        let short = Arc::new(AtomicBool::new(false));
        let line = line_with(&short);
        let first = line.turn("first", &|| true, |_| {});
        let (went, order) = channel();
        let (says, said) = channel();
        let wait = Duration::from_secs(5);
        let mut runs = Vec::new();
        for name in ["a", "b", "c"] {
            let (went, says) = (went.clone(), says.clone());
            runs.push(std::thread::spawn(move || {
                let behind = |ahead: Option<&str>| says.send(ahead.is_none()).unwrap();
                let turn = line.spare_turn(name, &|| true, &|| true, behind);
                went.send(name).unwrap();
                drop(turn);
            }));
            assert!(!said.recv_timeout(wait).unwrap(), "behind the first run");
        }
        short.store(true, Ordering::SeqCst);
        drop(first);
        for _ in 0..3 {
            while !said.recv_timeout(wait).unwrap() {}
        }
        assert!(order.try_recv().is_err(), "none runs without room");
        short.store(false, Ordering::SeqCst);
        let went: Vec<_> = (0..3).map(|_| order.recv_timeout(wait).unwrap()).collect();
        assert_eq!(went, ["a", "b", "c"]);
        runs.into_iter().for_each(|run| run.join().unwrap());
        assert!(line.places().is_empty());
    }

    #[test]
    fn a_run_that_was_let_by_keeps_its_turn() {
        let short = Arc::new(AtomicBool::new(true));
        let line = line_with(&short);
        let (tx, rx) = channel();
        let waiting = std::thread::spawn(move || {
            let behind = |ahead: Option<&str>| tx.send(ahead.map(str::to_string)).unwrap();
            line.spare_turn("a", &|| true, &|| true, behind).is_some()
        });
        let wait = Duration::from_secs(5);
        assert_eq!(rx.recv_timeout(wait).unwrap(), None);
        let by = line.turn("b", &|| true, |_| panic!("nothing is ahead"));
        short.store(false, Ordering::SeqCst);
        line.recheck();
        assert_eq!(rx.recv_timeout(wait).unwrap().as_deref(), Some("b"));
        drop(by);
        assert!(waiting.join().unwrap());
    }

    #[test]
    fn a_run_no_longer_wanted_stops_waiting_for_memory() {
        let line = line_with(&Arc::new(AtomicBool::new(true)));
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
