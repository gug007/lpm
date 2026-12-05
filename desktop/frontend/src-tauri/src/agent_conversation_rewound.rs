//! Where a Claude Code conversation was rewound to, and the prompts Claude handed
//! back as it stopped before answering. Claude writes nothing when it goes back,
//! and the next prompt doesn't always leave the abandoned one behind in its
//! transcript: a session's first prompt stays the parent of the one sent after
//! it, though Claude no longer sends it. So the conversation leaves out each
//! such prompt and what followed it, up to the first prompt written since.
use crate::agent_conversation::{Body, Item};
use crate::remote_answers::AgentSession;
use crate::status::now_millis;
use std::borrow::Cow;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex};

/// How many a session keeps: one per stop or rewind, which a long session can
/// pile up, while only the last few still name entries it shows.
const MARKS: usize = 16;

struct Rewound {
    item: String,
    at: i64,
}

static REWOUND: LazyLock<Mutex<HashMap<(String, String), Vec<Rewound>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
static REWINDS: AtomicU64 = AtomicU64::new(0);

fn key(session: &AgentSession) -> (String, String) {
    (session.provider.clone(), session.session_id.clone())
}

/// `session` went back to before its prompt `item`.
pub(crate) fn rewound(session: &AgentSession, item: &str) {
    let mut rewound = REWOUND.lock().unwrap();
    let marks = rewound.entry(key(session)).or_default();
    marks.retain(|mark| mark.item != item);
    marks.push(Rewound {
        item: item.to_string(),
        at: now_millis(),
    });
    if marks.len() > MARKS {
        marks.remove(0);
    }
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
    let rewound = REWOUND.lock().unwrap();
    let gone: Vec<(usize, usize)> = rewound
        .get(&key(session))
        .into_iter()
        .flatten()
        .filter_map(|mark| went_over(items, mark))
        .collect();
    match gone.as_slice() {
        [] => Cow::Borrowed(items),
        [(from, to)] if *to == items.len() => Cow::Borrowed(&items[..*from]),
        _ => Cow::Owned(
            items
                .iter()
                .enumerate()
                .filter(|(at, _)| !gone.iter().any(|(from, to)| (*from..*to).contains(at)))
                .map(|(_, item)| item.clone())
                .collect(),
        ),
    }
}

/// Where the entries `mark` went back over start and end: its prompt, up to the
/// first prompt written after it.
fn went_over(items: &[Item], mark: &Rewound) -> Option<(usize, usize)> {
    let from = items.iter().position(|item| item.id == mark.item)?;
    let to = items[from + 1..]
        .iter()
        .position(|item| {
            matches!(item.body, Body::Prompt { .. })
                && item.at.is_some_and(|written| written > mark.at)
        })
        .map_or(items.len(), |after| from + 1 + after);
    Some((from, to))
}
