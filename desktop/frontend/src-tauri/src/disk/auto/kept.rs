//! What automatic cleanup remembers from one start of lpm to the next.
use super::low::LowSpace;
use super::now;
use crate::disk::history::{self, By, Past};
use crate::disk::Group;
use serde::{Deserialize, Serialize};

/// What is kept between starts, in `~/.lpm/disk-cleanup.json`.
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub(super) struct Kept {
    /// When it was turned on, in Unix seconds.
    pub on_since: Option<u64>,
    pub last: Option<Cleanup>,
    /// The latest one before `last` that freed something: one that finds nothing
    /// mustn't take the list of what went from the page.
    pub earlier: Option<Cleanup>,
    pub low: LowSpace,
}

/// One cleanup, however many times someone coming back cut it short.
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub(super) struct Cleanup {
    pub started: u64,
    pub finished: Option<u64>,
    pub cleaned: Vec<Gone>,
    /// The disk was nearly full, so it didn't wait until nobody was around.
    pub urgent: bool,
    /// Its owner turned it on where lpm said that the disk is getting full (asked.rs).
    pub asked: bool,
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
pub(super) struct Gone {
    pub group: Group,
    pub name: String,
    pub freed: u64,
}

impl Kept {
    pub fn is_partway(&self) -> bool {
        self.last
            .as_ref()
            .is_some_and(|last| last.finished.is_none())
    }

    pub fn begin(&mut self) {
        let new = Cleanup {
            started: now(),
            ..Cleanup::default()
        };
        let before = self.last.replace(new);
        self.earlier = before
            .filter(|last| !last.cleaned.is_empty())
            .or(self.earlier.take());
    }
}

impl Cleanup {
    pub fn past(&self) -> Past {
        let gone = |gone: &Gone| history::Gone::new(gone.group, &gone.name, gone.freed);
        Past {
            at: self.started,
            by: By::Lpm,
            cleaned: self.cleaned.iter().map(gone).collect(),
        }
    }
}
