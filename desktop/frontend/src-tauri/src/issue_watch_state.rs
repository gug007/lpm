// What issue_watch.rs remembers of each tracker between looks: the issues that
// matched each condition (a label, or being assigned to you) and since when it
// has been watching that condition, so that only an issue that comes to match
// later is news.
use crate::jobs::event_issues::{Change, Issue};
use chrono::{DateTime, Utc};
use std::collections::{HashMap, HashSet};

/// What an issue comes to match.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub(crate) enum Condition {
    Label(String),
    Assigned,
}

/// Whether whoever made an issue match may start a run.
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum Trust {
    Yes,
    No,
    /// If this GitHub login can push to the repository.
    IfCanWrite(String),
}

/// An issue that matches a condition now, as a look found it.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Found {
    pub(crate) url: String,
    pub(crate) issue: Issue,
    /// When it came to match, where the tracker says.
    pub(crate) at: Option<String>,
    pub(crate) trust: Trust,
    /// Linear's id for it, to read its text by.
    pub(crate) linear_id: String,
}

/// Each condition with what matches it now.
pub(crate) type Looked = Vec<(Condition, Vec<Found>)>;

/// An issue that came to match.
#[derive(Debug, PartialEq)]
pub(crate) struct News {
    pub(crate) found: Found,
    pub(crate) change: Change,
    pub(crate) at: String,
}

struct Watching {
    since: DateTime<Utc>,
    urls: HashSet<String>,
}

#[derive(Default)]
pub(crate) struct Seen {
    conditions: HashMap<Condition, Watching>,
}

impl Seen {
    /// The issues that match `condition` now and didn't at the last look. The
    /// first look only takes stock.
    fn take_in(
        &mut self,
        condition: &Condition,
        found: &[Found],
        now: DateTime<Utc>,
    ) -> Vec<Found> {
        let urls: HashSet<String> = found.iter().map(|f| f.url.clone()).collect();
        match self.conditions.get_mut(condition) {
            None => {
                self.conditions
                    .insert(condition.clone(), Watching { since: now, urls });
                Vec::new()
            }
            Some(c) => {
                let fresh = found
                    .iter()
                    .filter(|f| !c.urls.contains(&f.url))
                    .cloned()
                    .collect();
                c.urls = urls;
                fresh
            }
        }
    }

    /// Looked at again next time, for an issue whose news couldn't be read.
    fn forget(&mut self, condition: &Condition, url: &str) {
        if let Some(c) = self.conditions.get_mut(condition) {
            c.urls.remove(url);
        }
    }
}

/// Whether `at` is after `since`; a time the tracker wrote oddly counts.
fn after(at: &str, since: DateTime<Utc>) -> bool {
    DateTime::parse_from_rfc3339(at).map_or(true, |t| t.with_timezone(&Utc) > since)
}

/// What this look found that the last didn't: one piece of news for each issue
/// that got labels some job listens for, and one for each assigned to you.
/// `confirm` says when an issue came to match and whether that counts, None
/// when the tracker couldn't tell.
pub(crate) fn fresh_news(
    seen: &mut Seen,
    looked: Looked,
    now: DateTime<Utc>,
    confirm: impl Fn(&Condition, &Found) -> Option<(String, bool)>,
) -> Vec<News> {
    let asked: HashSet<&Condition> = looked.iter().map(|(c, _)| c).collect();
    seen.conditions.retain(|c, _| asked.contains(c));
    let mut news: Vec<News> = Vec::new();
    for (condition, found) in &looked {
        let since = seen.conditions.get(condition).map(|c| c.since);
        for f in seen.take_in(condition, found, now) {
            let Some(since) = since else { continue };
            let Some((at, trusted)) = confirm(condition, &f) else {
                seen.forget(condition, &f.url);
                continue;
            };
            if !trusted || !after(&at, since) {
                continue;
            }
            let label = match condition {
                Condition::Assigned => {
                    news.push(News {
                        found: f,
                        change: Change::Assigned,
                        at,
                    });
                    continue;
                }
                Condition::Label(label) => label.clone(),
            };
            let same_issue = news.iter_mut().find_map(|n| match &mut n.change {
                Change::Labeled(labels) if n.found.url == f.url => Some((labels, &mut n.at)),
                _ => None,
            });
            match same_issue {
                Some((labels, newest)) => {
                    labels.push(label);
                    *newest = newest.clone().max(at);
                }
                None => news.push(News {
                    found: f,
                    change: Change::Labeled(vec![label]),
                    at,
                }),
            }
        }
    }
    news
}

#[cfg(test)]
#[path = "issue_watch_state_tests.rs"]
mod tests;
