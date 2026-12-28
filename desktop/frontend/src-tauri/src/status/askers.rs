//! Who a Waiting waits for, in the order an agent shows their questions: each
//! comes up once the one before it is answered (statusask.rs, nextask.rs).
use super::{now_millis, StatusEntry, StatusStore, STATUS_WAITING};

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Asker {
    /// `main`, or the id of the sub-agent that asked.
    pub id: String,
    /// Its question's `StatusEntry::form` and `StatusEntry::held`, which are
    /// the entry's while it's the one on screen.
    pub form: bool,
    pub held: bool,
}

impl From<&str> for Asker {
    fn from(id: &str) -> Self {
        Asker {
            id: id.into(),
            ..Default::default()
        }
    }
}

impl StatusEntry {
    pub fn asked_by(&self, id: &str) -> bool {
        self.askers.iter().any(|a| a.id == id)
    }

    /// Waits for `askers` from now on. Whether that brings another's question on
    /// screen, which nobody has been told of yet.
    pub fn wait_for(&mut self, askers: Vec<Asker>) -> bool {
        let next =
            !self.askers.is_empty() && !askers.is_empty() && askers.first() != self.askers.first();
        self.askers = askers;
        if let Some(first) = self.askers.first() {
            self.form = first.form;
            self.held = first.held;
        }
        self.untold |= next;
        next
    }

    /// Whether this is still the wait `seen` was, on the same question.
    pub fn same_question(&self, seen: &StatusEntry) -> bool {
        self.value == STATUS_WAITING
            && seen.value == STATUS_WAITING
            && self.timestamp == seen.timestamp
            && self.askers.first() == seen.askers.first()
    }
}

impl StatusStore {
    /// The question `seen` waits for is over: waits for the one behind it, where
    /// there is one, and returns that wait. An asker that was `stopped` asks
    /// nothing else either.
    pub fn next_in_line(
        &self,
        project: &str,
        seen: &StatusEntry,
        stopped: bool,
    ) -> Option<StatusEntry> {
        let mut m = self.entries.write().unwrap();
        let e = m.get_mut(project)?.get_mut(&seen.key)?;
        if !e.same_question(seen) {
            return None;
        }
        let (first, behind) = e.askers.split_first()?;
        let left: Vec<Asker> = behind
            .iter()
            .filter(|a| !stopped || a.id != first.id)
            .cloned()
            .collect();
        if left.is_empty() {
            return None;
        }
        e.wait_for(left);
        Some(e.clone())
    }

    /// Makes the question `seen` waits for a wait of its own, from now, so it is
    /// told like any other. None once something else happened to that wait.
    pub fn ask_anew(&self, project: &str, seen: &StatusEntry) -> Option<StatusEntry> {
        let mut m = self.entries.write().unwrap();
        let e = m.get_mut(project)?.get_mut(&seen.key)?;
        if !e.same_question(seen) {
            return None;
        }
        e.timestamp = now_millis().max(e.timestamp + 1);
        e.reported_at = e.timestamp;
        e.follows = true;
        e.untold = false;
        Some(e.clone())
    }
}

#[cfg(test)]
#[path = "askers_tests.rs"]
mod tests;
