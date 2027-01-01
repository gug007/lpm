// Which reading Phonon speaks for. Jumping ahead or changing the speed starts
// another one while the last still has sentences asked for, and those would
// hold up the first the listener waits to hear.
use std::collections::VecDeque;
use std::sync::{Mutex, MutexGuard, PoisonError};

// A window left paused asks again long after others took over.
const REMEMBERED: usize = 64;

pub(super) struct Turn {
    readings: Mutex<Readings>,
    speaking: Mutex<()>,
}

struct Readings {
    now: String,
    /// Stopped or replaced, oldest first: these never speak again.
    over: VecDeque<String>,
}

impl Turn {
    pub(super) const fn new() -> Turn {
        Turn {
            readings: Mutex::new(Readings {
                now: String::new(),
                over: VecDeque::new(),
            }),
            speaking: Mutex::new(()),
        }
    }

    /// Makes `reading` the one spoken for, unless it's over.
    pub(super) fn take(&self, reading: &str) {
        let mut readings = self.lock();
        if readings.now == reading || readings.over.iter().any(|over| over == reading) {
            return;
        }
        let before = std::mem::replace(&mut readings.now, reading.to_string());
        readings.retire(before);
    }

    /// Ends `reading`, even when its first request has yet to arrive.
    pub(super) fn end(&self, reading: &str) {
        let mut readings = self.lock();
        if readings.now == reading {
            readings.now.clear();
        }
        readings.retire(reading.to_string());
    }

    pub(super) fn is(&self, reading: &str) -> bool {
        self.lock().now == reading
    }

    /// Waits for the sentence before to be done: each loads the model.
    pub(super) fn alone(&self) -> MutexGuard<'_, ()> {
        self.speaking.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn lock(&self) -> MutexGuard<'_, Readings> {
        self.readings.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl Readings {
    fn retire(&mut self, reading: String) {
        if reading.is_empty() || self.over.contains(&reading) {
            return;
        }
        self.over.push_back(reading);
        if self.over.len() > REMEMBERED {
            self.over.pop_front();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_newer_reading_ends_the_one_before_for_good() {
        let turn = Turn::new();
        turn.take("one");
        turn.take("one");
        assert!(turn.is("one"));
        turn.take("two");
        assert!(turn.is("two") && !turn.is("one"));
        turn.take("one");
        assert!(turn.is("two"));
    }

    #[test]
    fn another_windows_old_reading_stays_over_however_often_this_one_jumps() {
        let turn = Turn::new();
        for reading in [
            "their window",
            "ours",
            "ours, further on",
            "ours, back again",
        ] {
            turn.take(reading);
        }
        turn.take("their window");
        assert!(turn.is("ours, back again"));
    }

    #[test]
    fn a_stop_ends_only_its_own_reading() {
        let turn = Turn::new();
        turn.take("one");
        turn.take("two");
        turn.end("one");
        assert!(turn.is("two"));
        turn.end("two");
        turn.take("two");
        assert!(!turn.is("two"));
    }

    #[test]
    fn a_stop_that_overtakes_the_first_sentence_still_counts() {
        let turn = Turn::new();
        turn.end("one");
        turn.take("one");
        assert!(!turn.is("one"));
    }

    #[test]
    fn what_it_remembers_stays_small() {
        let turn = Turn::new();
        for n in 0..1000 {
            turn.take(&n.to_string());
        }
        assert_eq!(turn.lock().over.len(), REMEMBERED);
    }
}
