//! One answer at a time on each terminal. Two of them sent together, from a phone
//! and a watch or by a double press, each found the same question still drawn, and
//! the second one's key answered the question that came up behind it.
use crate::nextask::{answered_at, REDRAW_MS};
use crate::status::now_millis;
use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;

static TURNS: LazyLock<Mutex<HashMap<String, Arc<Mutex<()>>>>> = LazyLock::new(Default::default);

/// Runs `answer` once every other answer to `terminal` is in, and the screen had
/// time to show what the last key that can answer a question did.
pub(super) fn in_turn<T>(terminal: &str, answer: impl FnOnce() -> T) -> T {
    after_last(terminal, || answered_at(terminal), answer)
}

pub(super) fn forget(terminal: &str) {
    TURNS.lock().unwrap().remove(terminal);
}

fn after_last<T>(terminal: &str, last_key: impl FnOnce() -> i64, answer: impl FnOnce() -> T) -> T {
    let turn = TURNS
        .lock()
        .unwrap()
        .entry(terminal.to_string())
        .or_default()
        .clone();
    let _turn = turn.lock().unwrap_or_else(|held| held.into_inner());
    let since = now_millis() - last_key();
    if (0..REDRAW_MS).contains(&since) {
        std::thread::sleep(Duration::from_millis((REDRAW_MS - since) as u64));
    }
    answer()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicI64, Ordering::SeqCst};

    /// Claude asking one question after another: a key answers the one that is up,
    /// and the next is drawn a moment later.
    #[derive(Default)]
    struct Screen {
        asked: AtomicI64,
        keyed: AtomicI64,
    }

    impl Screen {
        fn shown(&self) -> i64 {
            let drawn = now_millis() - self.keyed.load(SeqCst) >= 100;
            self.asked.load(SeqCst) - i64::from(!drawn)
        }

        fn answer(&self, question: i64) -> bool {
            let still_shown = self.shown() == question;
            if still_shown {
                self.asked.fetch_add(1, SeqCst);
                self.keyed.store(now_millis(), SeqCst);
            }
            still_shown
        }
    }

    #[test]
    fn of_two_answers_sent_together_one_goes_in() {
        let screen = Screen::default();
        let answers: Vec<bool> = std::thread::scope(|s| {
            let sent: Vec<_> = (0..2)
                .map(|_| {
                    s.spawn(|| {
                        let last_key = || screen.keyed.load(SeqCst);
                        after_last("one-answer", last_key, || screen.answer(0))
                    })
                })
                .collect();
            sent.into_iter().map(|a| a.join().unwrap()).collect()
        });
        assert_eq!(answers.iter().filter(|went_in| **went_in).count(), 1);
        assert_eq!(screen.asked.load(SeqCst), 1);
    }

    #[test]
    fn an_answer_with_no_key_before_it_goes_in_at_once() {
        let start = std::time::Instant::now();
        assert_eq!(after_last("one-answer-alone", || 0, || 7), 7);
        assert!(start.elapsed() < Duration::from_millis(REDRAW_MS as u64));
    }
}
