//! Where a Claude Code conversation was rewound to, and the prompts Claude handed
//! back as it stopped before answering. Claude writes nothing when it goes back,
//! and the next prompt doesn't always leave the abandoned one behind in its
//! transcript: a session's first prompt stays the parent of the one sent after
//! it, though Claude no longer sends it. So the conversation leaves out each
//! such prompt and what followed it, up to the first prompt written since. Kept
//! in ~/.lpm by session, so they stay out once lpm starts again.
use crate::agent_conversation::{Body, Item};
use crate::remote_answers::AgentSession;
use crate::status::now_millis;
use serde::{Deserialize, Serialize};
use std::borrow::Cow;
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex};

/// How many a session keeps, one per stop or rewind: a page can go back to its
/// start, where the first of them still names entries to leave out.
const KEEP_MARKS: usize = 100;
const KEEP_SESSIONS: usize = 500;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Rewound {
    item: String,
    at: i64,
    /// When the first prompt asked since was written, once seen: what's left out
    /// ends there.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    until: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Session {
    /// "provider/session".
    session: String,
    marks: Vec<Rewound>,
}

/// Sessions, the last one that went back at the end.
#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(transparent)]
struct Sessions(Vec<Session>);

static REWOUND: LazyLock<Mutex<Option<Sessions>>> = LazyLock::new(|| Mutex::new(None));
static REWINDS: AtomicU64 = AtomicU64::new(0);

fn path() -> PathBuf {
    crate::config::lpm_dir().join("chat-rewinds.json")
}

fn load() -> Sessions {
    if cfg!(test) {
        return Sessions::default();
    }
    Sessions::read(&path())
}

/// `session` went back to before its prompt `item`.
pub(crate) fn rewound(session: &AgentSession, item: &str) {
    let mut rewound = REWOUND.lock().unwrap();
    let sessions = rewound.get_or_insert_with(load);
    sessions.note(session, item, now_millis());
    save(sessions);
    REWINDS.fetch_add(1, Ordering::Relaxed);
}

/// Grows with every rewind, so a feed knows to send its list again.
pub(crate) fn rewinds() -> u64 {
    REWINDS.load(Ordering::Relaxed)
}

/// `items` without the turns `session` went back over.
pub(crate) fn kept<'a>(session: Option<&AgentSession>, items: &'a [Item]) -> Cow<'a, [Item]> {
    let Some(session) = session else {
        return Cow::Borrowed(items);
    };
    let mut rewound = REWOUND.lock().unwrap();
    rewound.get_or_insert_with(load).kept(session, items)
}

/// Whether `end`, the last of `session`'s entries, can start inside a turn it went
/// back over: only the whole conversation says so.
pub(crate) fn may_start_inside(session: Option<&AgentSession>, end: &[Item]) -> bool {
    let Some(session) = session else {
        return false;
    };
    let mut rewound = REWOUND.lock().unwrap();
    let sessions = rewound.get_or_insert_with(load);
    sessions.may_start_inside(session, end)
}

/// Whether `end` does, going by `whole`, all of `session`'s entries. Where each such
/// turn ended is remembered, so a later end is told from it without them.
pub(crate) fn starts_inside(session: Option<&AgentSession>, whole: &[Item], end: &[Item]) -> bool {
    let Some(session) = session else {
        return false;
    };
    let mut rewound = REWOUND.lock().unwrap();
    let sessions = rewound.get_or_insert_with(load);
    if sessions.settle(session, whole) {
        save(sessions);
    }
    let first = end.first();
    !first.is_some_and(|first| {
        sessions
            .kept(session, whole)
            .iter()
            .any(|i| i.id == first.id)
    })
}

fn save(sessions: &Sessions) {
    if cfg!(test) {
        return;
    }
    if let Err(e) = sessions.write(&path()) {
        eprintln!("warning: could not save where a conversation was rewound to: {e}");
    }
}

impl Sessions {
    fn read(path: &Path) -> Self {
        std::fs::read(path)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    }

    fn write(&self, path: &Path) -> std::io::Result<()> {
        let bytes = serde_json::to_vec(self)?;
        crate::fsatomic::write(path, &bytes, crate::fsatomic::Mode::Exact(0o600))
    }

    fn note(&mut self, session: &AgentSession, item: &str, at: i64) {
        let key = session.key();
        let known = self.0.iter().position(|s| s.session == key);
        let mut marks = known.map_or_else(Vec::new, |known| self.0.remove(known).marks);
        marks.retain(|mark| mark.item != item);
        marks.push(Rewound {
            item: item.to_string(),
            at,
            until: None,
        });
        marks.drain(..marks.len().saturating_sub(KEEP_MARKS));
        self.0.push(Session {
            session: key,
            marks,
        });
        self.0.drain(..self.0.len().saturating_sub(KEEP_SESSIONS));
    }

    fn may_start_inside(&self, session: &AgentSession, end: &[Item]) -> bool {
        let key = session.key();
        let Some(session) = self.0.iter().find(|s| s.session == key) else {
            return false;
        };
        let start = end.iter().find_map(|item| item.at);
        let ids: HashSet<&str> = end.iter().map(|item| item.id.as_str()).collect();
        session.marks.iter().any(|mark| {
            let over = mark.until.zip(start).is_some_and(|(until, at)| at >= until);
            !over && !ids.contains(mark.item.as_str())
        })
    }

    /// Notes the first prompt among `whole` asked after each one gone back over;
    /// whether any is news.
    fn settle(&mut self, session: &AgentSession, whole: &[Item]) -> bool {
        let key = session.key();
        let Some(session) = self.0.iter_mut().find(|s| s.session == key) else {
            return false;
        };
        let mut news = false;
        for mark in session.marks.iter_mut().filter(|m| m.until.is_none()) {
            let next = whole.iter().find(|item| asked_after(item, mark.at));
            mark.until = next.and_then(|item| item.at);
            news |= mark.until.is_some();
        }
        news
    }

    /// Each prompt gone back over goes, with what follows it up to the first
    /// prompt written after that.
    fn kept<'a>(&self, session: &AgentSession, items: &'a [Item]) -> Cow<'a, [Item]> {
        let key = session.key();
        let Some(session) = self.0.iter().find(|s| s.session == key) else {
            return Cow::Borrowed(items);
        };
        let marks: HashMap<&str, i64> = session
            .marks
            .iter()
            .map(|mark| (mark.item.as_str(), mark.at))
            .collect();
        let mut over: Option<i64> = None;
        let stays: Vec<bool> = items
            .iter()
            .map(|item| {
                if over.is_some_and(|at| asked_after(item, at)) {
                    over = None;
                }
                over = over.max(marks.get(item.id.as_str()).copied());
                over.is_none()
            })
            .collect();
        match stays.iter().position(|stays| !stays) {
            None => Cow::Borrowed(items),
            Some(from) if !stays[from..].contains(&true) => Cow::Borrowed(&items[..from]),
            Some(_) => Cow::Owned(
                items
                    .iter()
                    .zip(&stays)
                    .filter(|(_, stays)| **stays)
                    .map(|(item, _)| item.clone())
                    .collect(),
            ),
        }
    }
}

fn asked_after(item: &Item, at: i64) -> bool {
    matches!(item.body, Body::Prompt { .. }) && item.at.is_some_and(|written| written > at)
}

#[cfg(test)]
#[path = "agent_conversation_rewound_tests.rs"]
mod tests;
