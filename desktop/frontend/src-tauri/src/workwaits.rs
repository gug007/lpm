//! How a command of `lpm exec` was sent, and what kept it waiting on each
//! computer, for its record (worksaved.rs). With `--on any` it stands in several
//! lines at once, so the times of different computers overlap.
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use std::time::{Duration, Instant};

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Why {
    /// Another command ran there.
    Busy,
    /// It was short of memory, or made room on its disk.
    Room,
    /// A person had to allow it first.
    Answer,
}

/// Computer (its slug, or "here") → milliseconds by reason.
pub(crate) type Times = BTreeMap<String, BTreeMap<Why, i64>>;

/// What `lpm exec` was told with `--on` and `--prefer`: "any", "here" or a slug.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub(crate) struct SentTo {
    pub(crate) on: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub(crate) prefer: String,
}

#[derive(Default)]
pub(crate) struct Waits {
    now: HashMap<String, (Why, Instant)>,
    been: BTreeMap<String, BTreeMap<Why, Duration>>,
}

impl Waits {
    /// `computer` keeps it waiting for `why` from now, or, with None, no longer does.
    pub(crate) fn set(&mut self, computer: &str, why: Option<Why>) {
        if self.now.get(computer).map(|(why, _)| *why) == why {
            return;
        }
        if let Some((was, since)) = self.now.remove(computer) {
            let been = self.been.entry(computer.to_string()).or_default();
            *been.entry(was).or_default() += since.elapsed();
        }
        if let Some(why) = why {
            let since = (why, Instant::now());
            self.now.insert(computer.to_string(), since);
        }
    }

    /// It waits nowhere any more.
    pub(crate) fn over(&mut self) {
        let computers: Vec<String> = self.now.keys().cloned().collect();
        computers.iter().for_each(|c| self.set(c, None));
    }

    pub(crate) fn times(&self) -> Times {
        let mut all = self.been.clone();
        for (computer, (why, since)) in &self.now {
            let been = all.entry(computer.clone()).or_default();
            *been.entry(*why).or_default() += since.elapsed();
        }
        let ms = |by: BTreeMap<Why, Duration>| {
            let each = by.into_iter();
            each.map(|(why, t)| (why, t.as_millis() as i64)).collect()
        };
        all.into_iter().map(|(c, by)| (c, ms(by))).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_computer_counts_each_reason_until_it_waits_there_no_more() {
        let pause = || std::thread::sleep(Duration::from_millis(30));
        let mut waits = Waits::default();
        waits.set("here", Some(Why::Busy));
        waits.set("studio", Some(Why::Answer));
        pause();
        waits.set("here", Some(Why::Busy));
        waits.set("studio", Some(Why::Room));
        pause();
        let times = waits.times();
        assert!(times["here"][&Why::Busy] >= 60, "said twice, counted on");
        assert!(times["studio"][&Why::Answer] >= 30);
        assert!(times["studio"][&Why::Room] >= 30, "it still waits");
        waits.over();
        let ended = waits.times();
        pause();
        assert_eq!(waits.times(), ended);
    }

    #[test]
    fn the_record_names_them_in_plain_words() {
        let times: Times = [("here".to_string(), [(Why::Busy, 5)].into())].into();
        let written = serde_json::to_string(&times).unwrap();
        assert_eq!(written, r#"{"here":{"busy":5}}"#);
        assert_eq!(serde_json::from_str::<Times>(&written).unwrap(), times);
    }
}
