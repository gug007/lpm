// A site a project keeps more than one login for, such as a developer's and a
// tester's: every login its agents may use there, and the one lpm signed in with
// last, which the next request starts on.
use super::{as_agreed, lock, own, serving, shared, shares_with, sites, Found};
use std::collections::BTreeMap;

pub struct Choices {
    /// The project's own first, then the ones shared with it.
    pub all: Vec<Found>,
    /// When lpm last signed an agent in with each, by the login's id.
    pub used: BTreeMap<String, i64>,
}

impl Choices {
    /// The one used last, else the first.
    pub fn first(&self) -> Option<&Found> {
        self.all
            .iter()
            .filter(|f| self.used(f) > 0)
            .max_by_key(|f| self.used(f))
            .or_else(|| self.all.first())
    }

    pub fn used(&self, found: &Found) -> i64 {
        self.used.get(&found.login.id).copied().unwrap_or_default()
    }
}

/// The logins `project`'s agents may use for `host`.
pub fn choices(project: &str, host: &str) -> Choices {
    let Some(owner) = crate::session_memory_scope::valid_owner(project) else {
        return Choices {
            all: Vec::new(),
            used: BTreeMap::new(),
        };
    };
    let _held = lock();
    let found = |shared: bool| {
        let owner = owner.clone();
        move |login| Found {
            login,
            shared,
            owner: owner.clone(),
        }
    };
    let mine = serving(as_agreed(&own(&owner)), host, |_| true).map(found(false));
    let others = serving(as_agreed(&shared()), host, |l| shares_with(l, &owner)).map(found(true));
    let used = sites::read(&owner)
        .into_iter()
        .find(|s| s.site == host)
        .map(|s| s.used)
        .unwrap_or_default();
    Choices {
        all: mine.chain(others).collect(),
        used,
    }
}

/// lpm just signed an agent of `project` in to `host` with the login `id`.
pub fn note_used(project: &str, host: &str, id: &str) {
    if let Some(owner) = crate::session_memory_scope::valid_owner(project) {
        sites::change(&owner, host, true, |s| {
            s.used.insert(id.to_string(), sites::now());
        });
    }
}

#[cfg(test)]
#[path = "choices_tests.rs"]
mod tests;
