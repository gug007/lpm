// How a paired computer's link is doing between connect and drop: how long its
// last ping took to come back, and whether one is going unanswered. The read
// loop only calls a link dead after SILENCE_LIMIT, so this is what lets a slow
// or silent machine show as such well before then.
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicU8, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// A round trip this long is slow enough that typing in its terminals lags.
const SLOW_MS: u64 = 1_000;
/// A ping unanswered this long, with nothing else heard either, means the
/// machine has stopped responding.
const SILENT_AFTER: Duration = Duration::from_secs(8);
/// Replies in a row it takes to call the link slow, or quick again: one odd
/// reply on a weak network says nothing about the next.
const AGREE: u8 = 2;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Health {
    Ok = 0,
    Slow = 1,
    Silent = 2,
}

impl Health {
    fn as_str(self) -> &'static str {
        match self {
            Health::Ok => "ok",
            Health::Slow => "slow",
            Health::Silent => "silent",
        }
    }
}

/// Coarse steps of the round trip, so the UI hears about a real change in
/// speed and not about every ping.
fn band(ms: u64) -> u8 {
    match ms {
        0 => 0,
        1..=49 => 1,
        50..=149 => 2,
        150..=399 => 3,
        400..=999 => 4,
        _ => 5,
    }
}

#[derive(Default)]
pub(crate) struct LinkHealth {
    ping_sent: Mutex<Option<Instant>>,
    /// The last round trip that matches `slow`, so the time shown never
    /// contradicts the state beside it.
    rtt_ms: AtomicU64,
    slow: AtomicBool,
    /// Replies in a row that disagree with `slow`.
    against: AtomicU8,
    silent: AtomicBool,
    shown: AtomicU8,
}

impl LinkHealth {
    pub(crate) fn reset(&self) {
        *self.ping_sent.lock().unwrap() = None;
        self.rtt_ms.store(0, Ordering::Relaxed);
        self.slow.store(false, Ordering::Relaxed);
        self.against.store(0, Ordering::Relaxed);
        self.silent.store(false, Ordering::Relaxed);
        self.shown.store(0, Ordering::Relaxed);
    }

    /// A ping went out. An unanswered one keeps its time, so the wait counts
    /// from the first ping that went unanswered.
    pub(crate) fn pinged(&self) {
        self.ping_sent
            .lock()
            .unwrap()
            .get_or_insert_with(Instant::now);
    }

    pub(crate) fn ponged(&self) {
        if let Some(sent) = self.ping_sent.lock().unwrap().take() {
            self.answered(sent.elapsed());
        }
    }

    fn answered(&self, took: Duration) {
        let ms = (took.as_millis() as u64).max(1);
        let slow = ms >= SLOW_MS;
        if slow != self.slow.load(Ordering::Relaxed) {
            let against = self.against.load(Ordering::Relaxed) + 1;
            // One that took long enough to read as silence settles it alone:
            // going straight back to "fine" would only flash the warning.
            if against < AGREE && took < SILENT_AFTER {
                self.against.store(against, Ordering::Relaxed);
                return;
            }
            self.slow.store(slow, Ordering::Relaxed);
        }
        self.against.store(0, Ordering::Relaxed);
        self.rtt_ms.store(ms, Ordering::Relaxed);
    }

    fn waiting(&self) -> Option<Duration> {
        self.ping_sent.lock().unwrap().map(|t| t.elapsed())
    }

    pub(crate) fn health(&self) -> Health {
        if self.silent.load(Ordering::Relaxed) {
            Health::Silent
        } else if self.slow.load(Ordering::Relaxed) {
            Health::Slow
        } else {
            Health::Ok
        }
    }

    /// Whether what the UI shows is out of date: the health changed, or the
    /// round trip moved to another band. `quiet` is how long ago the machine was
    /// last heard, whatever it sent: one still streaming output is responding,
    /// however late its answer to a ping.
    pub(crate) fn changed(&self, quiet: Duration) -> bool {
        let silent = quiet >= SILENT_AFTER && self.waiting().is_some_and(|w| w >= SILENT_AFTER);
        self.silent.store(silent, Ordering::Relaxed);
        let now = ((self.health() as u8) << 4) | band(self.rtt_ms.load(Ordering::Relaxed));
        self.shown.swap(now, Ordering::Relaxed) != now
    }

    pub(crate) fn json(&self) -> Value {
        let rtt = self.rtt_ms.load(Ordering::Relaxed);
        json!({
            "health": self.health().as_str(),
            "rttMs": (rtt > 0).then_some(rtt),
            "waitingSecs": self.waiting().map(|w| w.as_secs()),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: Duration = Duration::ZERO;

    fn answered(link: &LinkHealth, ms: u64) {
        link.answered(Duration::from_millis(ms));
    }

    fn waited(link: &LinkHealth, secs: u64) {
        *link.ping_sent.lock().unwrap() = Instant::now().checked_sub(Duration::from_secs(secs));
    }

    #[test]
    fn a_pong_times_the_ping_that_was_waiting() {
        let link = LinkHealth::default();
        assert_eq!(link.json()["rttMs"], Value::Null);
        link.pinged();
        std::thread::sleep(Duration::from_millis(5));
        link.pinged();
        link.ponged();
        assert!(link.rtt_ms.load(Ordering::Relaxed) >= 5);
        assert_eq!(link.health(), Health::Ok);
        assert_eq!(link.json()["waitingSecs"], Value::Null);
    }

    #[test]
    fn one_slow_reply_says_nothing_and_two_do() {
        let link = LinkHealth::default();
        answered(&link, 40);
        assert!(link.changed(NOW));
        answered(&link, 1_400);
        assert!(!link.changed(NOW));
        assert_eq!(link.json()["rttMs"], 40);
        answered(&link, 40);
        answered(&link, 1_400);
        assert!(!link.changed(NOW));
        answered(&link, 1_600);
        assert!(link.changed(NOW));
        assert_eq!(link.health(), Health::Slow);
        assert_eq!(link.json()["rttMs"], 1_600);
    }

    #[test]
    fn a_slow_link_takes_two_quick_replies_to_read_as_fine() {
        let link = LinkHealth::default();
        answered(&link, 1_200);
        answered(&link, 1_200);
        assert!(link.changed(NOW));
        answered(&link, 40);
        assert_eq!(link.health(), Health::Slow);
        assert_eq!(link.json()["rttMs"], 1_200);
        assert!(!link.changed(NOW));
        answered(&link, 40);
        assert!(link.changed(NOW));
        assert_eq!(link.health(), Health::Ok);
        assert_eq!(link.json()["rttMs"], 40);
    }

    #[test]
    fn a_machine_that_says_nothing_is_silent_until_it_answers() {
        let link = LinkHealth::default();
        waited(&link, 9);
        assert!(link.changed(Duration::from_secs(9)));
        assert_eq!(link.health(), Health::Silent);
        assert_eq!(link.json()["health"], "silent");
        link.ponged();
        assert!(link.changed(NOW));
        assert_eq!(link.health(), Health::Slow);
    }

    #[test]
    fn a_machine_still_sending_is_not_silent() {
        let link = LinkHealth::default();
        waited(&link, 9);
        assert!(!link.changed(Duration::from_secs(1)));
        assert_eq!(link.health(), Health::Ok);
    }

    #[test]
    fn the_ui_hears_only_about_real_changes() {
        let link = LinkHealth::default();
        assert!(!link.changed(NOW));
        answered(&link, 30);
        assert!(link.changed(NOW));
        answered(&link, 42);
        assert!(!link.changed(NOW));
        answered(&link, 180);
        assert!(link.changed(NOW));
        assert!(!link.changed(NOW));
    }

    #[test]
    fn a_new_connection_starts_fresh() {
        let link = LinkHealth::default();
        answered(&link, 1_200);
        answered(&link, 1_200);
        link.reset();
        assert_eq!(link.health(), Health::Ok);
        assert_eq!(link.json()["rttMs"], Value::Null);
    }
}
