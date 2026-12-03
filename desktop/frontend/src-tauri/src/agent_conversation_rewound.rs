//! Where a Claude Code conversation was rewound to. Claude writes nothing when it
//! goes back: its transcript drops the later turns only once the next prompt is
//! sent from there. Until then the conversation stops short of that prompt here.
use crate::agent_conversation::Item;
use crate::remote_answers::AgentSession;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex};

static REWOUND: LazyLock<Mutex<HashMap<(String, String), String>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
static REWINDS: AtomicU64 = AtomicU64::new(0);

fn key(session: &AgentSession) -> (String, String) {
    (session.provider.clone(), session.session_id.clone())
}

/// `session` went back to before its prompt `item`.
pub(crate) fn rewound(session: &AgentSession, item: &str) {
    REWOUND
        .lock()
        .unwrap()
        .insert(key(session), item.to_string());
    REWINDS.fetch_add(1, Ordering::Relaxed);
}

/// Grows with every rewind, so a feed knows to send its list again.
pub(crate) fn rewinds() -> u64 {
    REWINDS.load(Ordering::Relaxed)
}

/// `items` without the turns `session` went back over.
pub(crate) fn kept<'a>(session: Option<&AgentSession>, items: &'a [Item]) -> &'a [Item] {
    let Some(session) = session else {
        return items;
    };
    let rewound = REWOUND.lock().unwrap();
    match rewound
        .get(&key(session))
        .and_then(|prompt| items.iter().position(|item| item.id == *prompt))
    {
        Some(at) => &items[..at],
        None => items,
    }
}
