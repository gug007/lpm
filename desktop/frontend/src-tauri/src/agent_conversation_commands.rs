//! The desktop's Conversation view: the same feed the phone's watch reads
//! (agent_conversation_feed.rs), asked for by the view on its own cadence. Each
//! open view names a watch, so two panes showing one tab each get every change.
use crate::agent_conversation_detail::PART_CHARS;
use crate::agent_conversation_feed::{detail, image, page, Feed, DEFAULT_LIMIT};
use crate::agent_conversation_kept::Kept;
use crate::agent_conversation_pins::{self as pins, Pin};
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};

/// A watch no view asked about for this long was left behind by a window that
/// closed or reloaded.
const ABANDONED: Duration = Duration::from_secs(60);

struct Watch {
    feed: Arc<Mutex<Feed>>,
    asked: Instant,
}

static WATCHES: LazyLock<Mutex<HashMap<String, Watch>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

fn session(provider: String, session_id: String) -> Option<AgentSession> {
    Some(AgentSession {
        provider,
        session_id,
    })
}

fn feed_for(watch: &str, project: &str, agent: Option<String>) -> Arc<Mutex<Feed>> {
    let mut watches = WATCHES.lock().unwrap();
    watches.retain(|key, kept| key == watch || kept.asked.elapsed() < ABANDONED);
    let entry = watches.entry(watch.to_string()).or_insert_with(|| Watch {
        feed: Arc::new(Mutex::new(
            Feed::new(watch.to_string(), project.to_string(), DEFAULT_LIMIT).of_agent(agent),
        )),
        asked: Instant::now(),
    });
    entry.asked = Instant::now();
    entry.feed.clone()
}

/// What changed in the conversation since this watch last asked: the newest
/// entries the first time, `null` while nothing did. `forked_from` is the
/// session a Claude fork tab branched from. With `agent`, the call that sent a
/// subagent off, it's that subagent's own conversation. `kept` is what the view
/// holds from before the list this watch sent it, to be kept current too.
#[allow(clippy::too_many_arguments)]
#[tauri::command(async)]
pub fn agent_conversation_poll(
    app: AppHandle,
    watch: String,
    project_name: String,
    provider: String,
    session_id: String,
    forked_from: Option<String>,
    agent: Option<String>,
    kept: Option<Kept>,
) -> Option<Value> {
    if let Some(from) = forked_from.filter(|_| provider == "claude") {
        crate::agent_conversation_fork::forked(&session_id, &from);
    }
    let session = session(provider, session_id);
    let own = session.as_ref().filter(|_| agent.is_none());
    let videos = own.map(|session| crate::videomaking::chat::of(&app, session));
    let feed = feed_for(&watch, &project_name, agent);
    let mut feed = feed.lock().unwrap();
    feed.film(videos.unwrap_or_default());
    feed.read(session);
    if let Some(kept) = kept {
        feed.keep(&kept);
    }
    let (frame, sent) = feed.frame()?;
    feed.sent(sent);
    Some(frame)
}

/// Named with the project, so a connected computer's watch is closed where it is.
#[tauri::command]
pub fn agent_conversation_close(watch: String, project_name: String) {
    let _ = project_name;
    WATCHES.lock().unwrap().remove(&watch);
}

/// The tab's Claude Code went back to before its prompt `item`: the conversation
/// stops short of it until the agent's transcript does.
#[tauri::command(async)]
pub fn agent_conversation_rewound(
    project_name: String,
    provider: String,
    session_id: String,
    item: String,
) {
    let _ = project_name;
    let session = AgentSession {
        provider,
        session_id,
    };
    crate::agent_conversation_rewound::rewound(&session, &item);
}

#[tauri::command(async)]
pub fn agent_conversation_page(
    project_name: String,
    provider: String,
    session_id: String,
    before: String,
    agent: Option<String>,
    until: Option<String>,
) -> Result<Value, String> {
    page(
        &project_name,
        session(provider, session_id),
        agent.as_deref(),
        &before,
        until.as_deref(),
        DEFAULT_LIMIT,
    )
}

/// Pins entry `item`, which says `text`, and gives back the conversation's pins.
#[tauri::command(async)]
pub fn agent_conversation_pin(
    project_name: String,
    provider: String,
    session_id: String,
    item: String,
    at: Option<i64>,
    text: String,
) -> Result<Vec<Pin>, String> {
    let _ = project_name;
    let session = AgentSession {
        provider,
        session_id,
    };
    pins::pin(&session, &item, at, &text)
}

#[tauri::command(async)]
pub fn agent_conversation_unpin(
    project_name: String,
    provider: String,
    session_id: String,
    item: String,
) -> Result<Vec<Pin>, String> {
    let _ = project_name;
    let session = AgentSession {
        provider,
        session_id,
    };
    pins::unpin(&session, &item)
}

#[tauri::command(async)]
pub fn agent_conversation_detail(
    project_name: String,
    provider: String,
    session_id: String,
    item: String,
    agent: Option<String>,
    whole: Option<bool>,
) -> Result<Value, String> {
    let room = match whole {
        Some(true) => usize::MAX,
        _ => PART_CHARS,
    };
    detail(
        &project_name,
        session(provider, session_id),
        agent.as_deref(),
        &item,
        room,
    )
}

#[tauri::command(async)]
pub fn agent_conversation_image(
    project_name: String,
    provider: String,
    session_id: String,
    item: String,
    index: usize,
    agent: Option<String>,
) -> Result<Value, String> {
    image(
        &project_name,
        session(provider, session_id),
        agent.as_deref(),
        &item,
        index,
    )
}
