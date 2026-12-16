// What the watchers that ask every repository on a clock share (pr_watch.rs,
// issue_watch.rs): how often each is asked, less often while one can't be
// read, and which local projects are in which repository.
use crate::githost::origin_parts;
use crate::ttl_cache::TtlCache;
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

pub(crate) const TICK: Duration = Duration::from_secs(15);
const POLL_EVERY: Duration = Duration::from_secs(2 * 60);
const MAX_WAIT: Duration = Duration::from_secs(30 * 60);
const PROJECTS_EVERY: Duration = Duration::from_secs(5 * 60);

/// A local project's folder in a repository.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Checkout {
    pub(crate) project: String,
    /// The original it's a copy of, or itself: whose automations react.
    pub(crate) family: String,
    pub(crate) root: String,
}

/// Every local checkout, by the repository its origin names.
pub(crate) type Repos = HashMap<String, Vec<Checkout>>;

/// `read_repos`, read again every five minutes however many watchers ask.
pub(crate) fn local_repos() -> Arc<Repos> {
    static REPOS: TtlCache<(), Arc<Repos>> = TtlCache::new(PROJECTS_EVERY);
    REPOS.get_or((), || Arc::new(read_repos()))
}

fn read_repos() -> Repos {
    let archived = crate::project_archive::hidden_names();
    let mut names = crate::config::project_names();
    names.sort();
    let mut repos = Repos::new();
    for project in names.into_iter().filter(|n| !archived.contains(n)) {
        let Ok((root, false)) = crate::config::project_root(&project) else {
            continue;
        };
        if crate::label_git::locate(&root).is_none() {
            continue;
        }
        let url = crate::git::git_out(&root, &["remote", "get-url", "origin"]).unwrap_or_default();
        let Some((host, path)) = origin_parts(&url) else {
            continue;
        };
        let family = crate::config::peek_parent(&project).unwrap_or_else(|| project.clone());
        repos
            .entry(format!("{host}/{path}").to_lowercase())
            .or_default()
            .push(Checkout {
                project,
                family,
                root,
            });
    }
    repos
}

/// The projects of a repository whose automations react.
pub(crate) fn listeners(checkouts: &[Checkout], wants: impl Fn(&str) -> bool) -> Vec<String> {
    let mut families: Vec<String> = Vec::new();
    for c in checkouts {
        if wants(&c.family) && !families.contains(&c.family) {
            families.push(c.family.clone());
        }
    }
    families
}

/// When something watched is asked next.
pub(crate) struct Turn {
    next: Instant,
    wait: Duration,
}

impl Turn {
    pub(crate) fn new(now: Instant) -> Self {
        Turn {
            next: now,
            wait: POLL_EVERY,
        }
    }

    pub(crate) fn due(&self, now: Instant) -> bool {
        self.next <= now
    }

    pub(crate) fn asked(&mut self, ok: bool, now: Instant) {
        self.wait = if ok {
            POLL_EVERY
        } else {
            (self.wait * 2).min(MAX_WAIT)
        };
        self.next = now + self.wait;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn checkout(project: &str, family: &str) -> Checkout {
        Checkout {
            project: project.into(),
            family: family.into(),
            root: format!("/{project}"),
        }
    }

    #[test]
    fn a_repositorys_originals_listen_once_each() {
        let all = [
            checkout("web", "web"),
            checkout("web-a1", "web"),
            checkout("clone", "clone"),
        ];
        assert_eq!(listeners(&all, |p| p == "web"), vec!["web"]);
        assert!(listeners(&all, |p| p == "other").is_empty());
    }

    #[test]
    fn one_that_cannot_be_read_is_asked_less_and_less_until_it_answers() {
        let mut now = Instant::now();
        let mut turn = Turn::new(now);
        assert!(turn.due(now));
        turn.asked(true, now);
        assert!(!turn.due(now + POLL_EVERY - TICK));
        assert!(turn.due(now + POLL_EVERY));
        for _ in 0..10 {
            turn.asked(false, now);
            now += turn.wait;
        }
        assert_eq!(turn.wait, MAX_WAIT);
        turn.asked(true, now);
        assert_eq!(turn.wait, POLL_EVERY);
    }
}
