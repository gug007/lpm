//! What agents asked for and nobody answered in time, each kept until the person
//! closes its notice.
use std::sync::{Mutex, MutexGuard, PoisonError};

pub(crate) struct MissedList<T>(Mutex<Vec<T>>);

impl<T: Clone> MissedList<T> {
    pub(crate) const fn new() -> Self {
        Self(Mutex::new(Vec::new()))
    }

    fn list(&self) -> MutexGuard<'_, Vec<T>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(crate) fn all(&self) -> Vec<T> {
        self.list().clone()
    }

    /// An agent that asks again leaves one notice, not one for each time.
    pub(crate) fn keep(&self, missed: T, alike: impl Fn(&T, &T) -> bool) {
        let mut list = self.list();
        list.retain(|m| !alike(m, &missed));
        list.push(missed);
    }

    /// Whether any was `gone`.
    pub(crate) fn drop_where(&self, gone: impl Fn(&T) -> bool) -> bool {
        let mut list = self.list();
        let before = list.len();
        list.retain(|m| !gone(m));
        list.len() != before
    }
}
