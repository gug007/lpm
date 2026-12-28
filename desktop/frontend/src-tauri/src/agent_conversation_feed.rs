//! A terminal's conversation, kept current for whoever shows it: the phone's
//! Conversation view (remote/conversation.rs) and the desktop's
//! (agent_conversation_commands.rs). Each tick reads what the agent appended
//! and makes a frame of what changed: the newest entries at first, then only
//! the entries that changed or are new.
use crate::agent_conversation::{locate, Body, Item, Polled, Reader, ToolState, Transcript, What};
use crate::agent_conversation_fork as fork;
use crate::agent_conversation_kept::marked;
use crate::agent_conversation_media::Found;
use crate::agent_conversation_pins::{self as pins, Pin};
use crate::agent_conversation_rewound as rewound;
use crate::agent_conversation_subagent::Subagents;
use crate::agent_conversation_usage::Usage;
use crate::agent_conversation_whole::with_whole;
use crate::agent_screen_held::Held;
use crate::agent_screen_mode::ShownMode;
use crate::agent_session_titles::AgentProvider;
use crate::answervideo::AnswerVideo;
use crate::remote_answers::AgentSession;
use crate::videomaking::chat::ChatVideo;
use serde_json::{json, Value};
use std::sync::Arc;
use std::time::{Duration, Instant};

#[path = "agent_conversation_feed_reach.rs"]
mod reach;
use reach::Entries;

/// A transcript that isn't there yet is looked for less often: the search walks
/// every account's folder.
const LOOK_AGAIN: Duration = Duration::from_secs(2);
pub(crate) const DEFAULT_LIMIT: usize = 80;
pub(crate) const MAX_LIMIT: usize = 200;
/// How many entries come along before the one a page goes back to.
const BEFORE_UNTIL: usize = 20;
/// What one frame may carry over a phone's link. The newest entry always goes
/// out, whatever its size.
const FRAME_BUDGET: usize = 512 << 10;

/// What a reader has been sent: the conversation, and its entries from `first` on.
pub(crate) struct Sent {
    session: Option<AgentSession>,
    /// The ones it holds from before `first`. Shared like the list, so a frame that
    /// doesn't touch them copies none.
    older: Arc<Vec<Item>>,
    items: Arc<Vec<Item>>,
    error: Option<String>,
    usage: Option<Usage>,
    held: Option<Held>,
    mode: Option<ShownMode>,
    pins: Option<Vec<Pin>>,
    videos: Option<Vec<AnswerVideo>>,
    agent_videos: Vec<ChatVideo>,
}

/// One terminal's conversation, kept current for one reader.
pub(crate) struct Feed {
    id: String,
    project: String,
    limit: usize,
    session: Option<AgentSession>,
    /// The call that started the subagent whose own conversation this is, in
    /// place of the session's.
    agent: Option<String>,
    reader: Option<Reader>,
    /// The reader stands in for a fork that saved nothing yet, up to this time.
    until: Option<i64>,
    looked: Option<Instant>,
    error: Option<String>,
    /// The entry the list starts at, so a reader that holds more never grows it
    /// backwards. Set when the conversation is first read.
    first: Option<String>,
    /// The oldest entry the reader says it holds from before the list.
    back: Option<String>,
    sent: Option<Sent>,
    /// Something was read since the last frame went out.
    dirty: bool,
    /// It can have changed an entry from before the list too.
    whole: bool,
    /// Prompts were taken back since `first` was last found among what stays.
    regone: bool,
    /// Rewinds seen, from agent_conversation_rewound.
    rewinds: u64,
    /// Prompts noted, from prompt_origin.
    noted: u64,
    /// Checkpoints noted, from agent_checkpoint_store.
    checkpoints: u64,
    subagents: Subagents,
    media: Found,
    /// What holds the agent up now, as its screen says.
    held: Option<Held>,
    /// The permission mode its screen names.
    mode: Option<ShownMode>,
    /// Why no video can be made of its answers, once looked up.
    videos_off: Option<Option<&'static str>>,
    /// The videos its own agent makes.
    agent_videos: Vec<ChatVideo>,
}

impl Feed {
    pub(crate) fn new(id: String, project: String, limit: usize) -> Self {
        Self {
            id,
            media: Found::new(&project),
            project,
            limit,
            session: None,
            agent: None,
            reader: None,
            until: None,
            looked: None,
            error: None,
            first: None,
            back: None,
            sent: None,
            dirty: true,
            whole: true,
            regone: true,
            rewinds: rewound::rewinds(),
            noted: crate::prompt_origin::noted(),
            checkpoints: crate::agent_checkpoint_store::changes(),
            subagents: Subagents::default(),
            held: None,
            mode: None,
            videos_off: None,
            agent_videos: Vec::new(),
        }
    }

    /// The conversation of the subagent `call` started.
    pub(crate) fn of_agent(mut self, call: Option<String>) -> Self {
        self.agent = call;
        self
    }

    pub(crate) fn read(&mut self, session: Option<AgentSession>) {
        if session != self.session {
            self.session = session;
            self.videos_off = None;
            self.close();
        }
        let rewinds = rewound::rewinds();
        if rewinds != self.rewinds {
            self.rewinds = rewinds;
            self.regone = true;
            self.changed();
            self.reach_rewound();
        }
        let noted = crate::prompt_origin::noted();
        if noted != self.noted {
            self.noted = noted;
            self.changed();
        }
        let checkpoints = crate::agent_checkpoint_store::changes();
        if checkpoints != self.checkpoints {
            self.checkpoints = checkpoints;
            self.changed();
        }
        if self.forked_saved() {
            self.close();
        }
        match self.reader.as_mut().map(Reader::poll) {
            Some(Polled::Same) => {}
            Some(Polled::Grown) => self.changed(),
            Some(Polled::Gone) => {
                self.close();
                self.open();
            }
            None => self.open(),
        }
        // What a running command prints and a subagent does aren't in the
        // transcript: they're read again.
        if self.subagents.moved() {
            self.changed();
        }
        match self.runs_in_list() {
            Some(true) => self.dirty = true,
            Some(false) => self.changed(),
            None => {}
        }
    }

    /// The fork stood in for has sent its first prompt, which saved its own
    /// transcript to read from now on.
    fn forked_saved(&mut self) -> bool {
        let Some(session) = self.session.as_ref().filter(|_| self.until.is_some()) else {
            return false;
        };
        if self.looked.is_some_and(|at| at.elapsed() < LOOK_AGAIN) {
            return false;
        }
        self.looked = Some(Instant::now());
        matches!(transcript(&self.project, session), Ok(Some(_)))
    }

    fn close(&mut self) {
        self.reader = None;
        self.until = None;
        self.looked = None;
        self.first = None;
        self.back = None;
        self.error = None;
        self.changed();
    }

    fn open(&mut self) {
        if self.looked.is_some_and(|at| at.elapsed() < LOOK_AGAIN) {
            return;
        }
        let Some(session) = &self.session else {
            return;
        };
        self.looked = Some(Instant::now());
        let opened = located(&self.project, session, self.agent.as_deref()).and_then(|found| {
            let reader = found.map(|found| {
                Reader::open(found.transcript, self.limit).map(|reader| (reader, found.until))
            });
            reader.transpose().map_err(|e| e.to_string())
        });
        self.changed();
        match opened {
            Ok(reader) => {
                (self.reader, self.until) =
                    reader.map_or((None, None), |(r, until)| (Some(r), until));
                self.error = None;
            }
            Err(e) => self.error = Some(e),
        }
        self.reach_rewound();
    }

    /// The last entry read, as the transcript has it.
    pub(crate) fn newest(&self) -> Option<&Item> {
        self.reader.as_ref()?.items().last()
    }

    /// What holds the agent up, read off its screen for a reader without one.
    pub(crate) fn hold(&mut self, held: Option<Held>) {
        self.held = held;
    }

    /// The videos its agent makes, as `videomaking` has them.
    pub(crate) fn film(&mut self, videos: Vec<ChatVideo>) {
        self.agent_videos = videos;
    }

    pub(crate) fn mode(&self) -> Option<ShownMode> {
        self.mode
    }

    pub(crate) fn set_mode(&mut self, mode: Option<ShownMode>) {
        self.mode = mode;
    }

    pub(crate) fn sent(&mut self, sent: Sent) {
        self.sent = Some(sent);
        self.settled();
    }

    fn usage(&self) -> Option<Usage> {
        if self.agent.is_some() {
            return None;
        }
        crate::agent_conversation_usage::of(self.reader.as_ref()?, self.session.as_ref()?)
    }

    /// The session's pinned messages; a subagent's conversation has none.
    fn pins(&self) -> Option<Vec<Pin>> {
        let session = self.session.as_ref().filter(|_| self.agent.is_none())?;
        Some(pins::of(session))
    }

    /// The videos made of the session's answers; none where none can be made.
    fn videos(&mut self) -> Option<Vec<AnswerVideo>> {
        let session = self.session.as_ref().filter(|_| self.agent.is_none())?;
        let project = &self.project;
        let off = self
            .videos_off
            .get_or_insert_with(|| crate::answervideo::off(project, session));
        off.is_none().then(|| crate::answervideo::of(session))
    }

    /// The meter, what the screen says, the pins and the videos, when only they changed.
    fn aside_frame(&mut self, usage: Option<Usage>) -> Option<(Value, Sent)> {
        let videos = self.videos();
        let sent = self.sent.as_ref()?;
        let usage = usage.or_else(|| sent.usage.clone());
        let pins = self.pins();
        if sent.error.is_some()
            || (sent.usage == usage
                && sent.held == self.held
                && sent.mode == self.mode
                && sent.pins == pins
                && sent.videos == videos
                && sent.agent_videos == self.agent_videos)
        {
            return None;
        }
        let mut frame = json!({
            "t": "conversation", "id": self.id, "project": self.project,
            "ok": true, "reset": false, "items": [],
        });
        self.say_aside(&mut frame, &usage);
        if sent.pins != pins {
            frame["pins"] = json!(pins);
        }
        if sent.videos != videos {
            frame["videos"] = json!(videos);
        }
        if sent.agent_videos != self.agent_videos {
            frame["agentVideos"] = json!(self.agent_videos);
        }
        let now = Sent {
            session: sent.session.clone(),
            older: sent.older.clone(),
            items: sent.items.clone(),
            error: None,
            usage,
            held: self.held.clone(),
            mode: self.mode,
            pins,
            videos,
            agent_videos: self.agent_videos.clone(),
        };
        Some((frame, now))
    }

    fn say_aside(&self, frame: &mut Value, usage: &Option<Usage>) {
        if usage.is_some() {
            frame["usage"] = json!(usage);
        }
        if self.held.is_some() {
            frame["held"] = json!(self.held);
        }
        if let Some(mode) = self.mode {
            frame["mode"] = mode.json();
        }
    }

    /// What to send, and what the reader has once it's through; `None` while it
    /// has everything.
    pub(crate) fn frame(&mut self) -> Option<(Value, Sent)> {
        let usage = self.usage();
        if !self.dirty {
            return self.aside_frame(usage);
        }
        let Entries { older, items, .. } = self.entries();
        let sent_older = || self.sent.as_ref().map(|sent| sent.older.clone());
        let older = older.map(Arc::new).or_else(sent_older).unwrap_or_default();
        let videos = self.videos();
        let mut now = Sent {
            session: self.session.clone(),
            older,
            items: Arc::new(items),
            error: self.error.clone(),
            usage: usage.clone(),
            held: self.held.clone(),
            mode: self.mode,
            pins: self.pins(),
            videos,
            agent_videos: self.agent_videos.clone(),
        };
        let mut frame = json!({ "t": "conversation", "id": self.id, "project": self.project });
        if let Some(agent) = &self.agent {
            frame["agent"] = json!(agent);
        }
        if let Some(error) = &now.error {
            if self
                .sent
                .as_ref()
                .is_some_and(|sent| sent.error == now.error)
            {
                self.settled();
                return None;
            }
            frame["ok"] = json!(false);
            frame["error"] = json!(error);
            return Some((frame, now));
        }
        frame["ok"] = json!(true);
        self.say_aside(&mut frame, &usage);
        let repinned = self.sent.as_ref().is_none_or(|s| s.pins != now.pins);
        let refilmed = self.sent.as_ref().is_none_or(|s| s.videos != now.videos);
        let agent_filmed = self
            .sent
            .as_ref()
            .is_none_or(|s| s.agent_videos != now.agent_videos);
        match self.sent.as_ref().and_then(|sent| changes(sent, &now)) {
            // Agents end a turn on records that show nothing.
            Some(items)
                if items.is_empty()
                    && !repinned
                    && !refilmed
                    && !agent_filmed
                    && self.sent.as_ref().is_some_and(|s| {
                        (usage.is_none() || s.usage == usage)
                            && s.held == self.held
                            && s.mode == self.mode
                    }) =>
            {
                self.settled();
                return None;
            }
            Some(items) => {
                frame["reset"] = json!(false);
                frame["items"] = marked(&items);
                if repinned {
                    frame["pins"] = json!(now.pins);
                }
                if refilmed {
                    frame["videos"] = json!(now.videos);
                }
                if agent_filmed {
                    frame["agentVideos"] = json!(now.agent_videos);
                }
            }
            None => {
                // A list sent again holds the newest entries, like the first one.
                self.first = None;
                self.back = None;
                let Entries { items, more, .. } = self.entries();
                frame["reset"] = json!(true);
                frame["items"] = marked(&items);
                frame["more"] = json!(more);
                // Even none: a reader pins only where the host keeps pins.
                if now.pins.is_some() {
                    frame["pins"] = json!(now.pins);
                }
                // The same: a reader offers a video only where one can be made.
                if now.videos.is_some() {
                    frame["videos"] = json!(now.videos);
                } else if let Some(reason) = self.videos_off.flatten() {
                    frame["videosOff"] = json!(reason);
                }
                if !now.agent_videos.is_empty() {
                    frame["agentVideos"] = json!(now.agent_videos);
                }
                now.older = Arc::default();
                now.items = Arc::new(items);
            }
        }
        Some((frame, now))
    }
}

/// The entries of `now` a reader that has `sent` is missing: changed ones and
/// new ones, in order. `None` when it isn't the same list further on (another
/// session, a prompt taken back), which takes sending it all again.
fn changes(sent: &Sent, now: &Sent) -> Option<Vec<Item>> {
    if sent.session != now.session
        || sent.error.is_some()
        || now.older.len() != sent.older.len()
        || now.items.len() < sent.items.len()
    {
        return None;
    }
    let kept: &[Item] = if Arc::ptr_eq(&sent.older, &now.older) {
        &[]
    } else {
        &sent.older
    };
    let both = || {
        let older = kept.iter().zip(now.older.iter());
        older.chain(sent.items.iter().zip(now.items.iter()))
    };
    let same = both().all(|(a, b)| a.id == b.id);
    // An empty list says nothing of whether there were earlier entries.
    if !same || (sent.items.is_empty() && !now.items.is_empty()) {
        return None;
    }
    let changed = both().filter(|(a, b)| a != b).map(|(_, b)| b.clone());
    Some(
        changed
            .chain(now.items[sent.items.len()..].iter().cloned())
            .collect(),
    )
}

/// Gives `items` what their transcript doesn't say: how far the agents still out
/// have got and whether they're over, the files a reply names, and in the
/// `session`'s own conversation, who typed each prompt in and its checkpoint.
/// `rest` is what comes after them.
fn fill(
    transcript: &Transcript,
    session: Option<&AgentSession>,
    subagents: &mut Subagents,
    media: &mut Found,
    items: &mut [Item],
    rest: &[Item],
) {
    if transcript.provider == AgentProvider::Claude {
        subagents.fill(&transcript.path, items);
    }
    media.fill(items);
    if session.is_some() {
        crate::prompt_origin::fill(session, items);
        crate::agent_checkpoint_store::fill(session, items, rest);
    }
}

/// The command the agent is running in its newest turn.
fn running(items: &[Item]) -> Option<usize> {
    for (at, item) in items.iter().enumerate().rev() {
        match &item.body {
            Body::Prompt { .. } | Body::Teammate { .. } => return None,
            Body::Tool(call) if call.what == What::Run && call.state == ToolState::Running => {
                return Some(at)
            }
            _ => {}
        }
    }
    None
}

/// Where the newest `limit` entries start, fewer when they'd go over `budget`.
fn newest(items: &[Item], limit: usize, budget: usize) -> usize {
    let mut used = 0;
    let kept = items
        .iter()
        .rev()
        .take(limit)
        .enumerate()
        .take_while(|(i, item)| {
            used += serde_json::to_string(item).map_or(0, |text| text.len());
            *i == 0 || used <= budget
        })
        .count();
    items.len() - kept
}

/// How many of the newest `items` it takes to have entry `id` and a few before it.
fn back_to(items: &[Item], id: &str) -> Option<usize> {
    let at = items.iter().position(|item| item.id == id)?;
    Some(items.len() - at + BEFORE_UNTIL)
}

/// How many entries a reader asked for, kept in range.
pub(crate) fn limit_of(asked: Option<u64>) -> usize {
    asked
        .map_or(DEFAULT_LIMIT, |n| usize::try_from(n).unwrap_or(MAX_LIMIT))
        .clamp(1, MAX_LIMIT)
}

fn transcript(project: &str, session: &AgentSession) -> Result<Option<Transcript>, String> {
    locate(project, &session.provider, &session.session_id)
}

/// Where a conversation is read from: the session's transcript or what stands
/// in for it, or with `agent`, the transcript of the subagent that call started.
fn located(
    project: &str,
    session: &AgentSession,
    agent: Option<&str>,
) -> Result<Option<fork::Found>, String> {
    let found = fork::find(project, session)?;
    let Some(call) = agent else {
        return Ok(found);
    };
    Ok(found.and_then(|found| {
        let Transcript { provider, path } = found.transcript;
        let path = match provider {
            AgentProvider::OpenCode => {
                crate::agent_conversation_opencode_agents::find(&path, call)?
            }
            AgentProvider::Claude | AgentProvider::Codex => {
                crate::agent_conversation_subagent::find(&path, call)?
            }
        };
        Some(fork::Found {
            transcript: Transcript { provider, path },
            until: None,
        })
    }))
}

/// `read` over every entry of the session's conversation.
pub(crate) fn whole<T>(
    project: &str,
    session: &AgentSession,
    read: impl FnOnce(&[Item]) -> T,
) -> Result<T, String> {
    let transcript = found(project, Some(session.clone()), None, NOT_THERE)?;
    with_whole(transcript, |reader| {
        read(&rewound::kept(Some(session), reader.items()))
    })
    .map_err(|e| e.to_string())
}

/// The conversation's transcript, or `gone` when there's none to read.
fn found(
    project: &str,
    session: Option<AgentSession>,
    agent: Option<&str>,
    gone: &str,
) -> Result<Transcript, String> {
    let session = session.ok_or_else(|| gone.to_string())?;
    let found = located(project, &session, agent)?.ok_or_else(|| gone.to_string())?;
    Ok(found.transcript)
}

/// The entries before `before`, oldest first. With `until`, as many as it takes
/// to go back to that entry, or as fit in one answer.
pub(crate) fn page(
    project: &str,
    session: Option<AgentSession>,
    agent: Option<&str>,
    before: &str,
    until: Option<&str>,
    limit: usize,
) -> Result<Value, String> {
    let own = session.clone().filter(|_| agent.is_none());
    let transcript = found(project, session, agent, MOVED_ON)?;
    page_in(transcript, project, own.as_ref(), before, until, limit)
}

/// The same, with where it's read from and the `session` whose own it is.
fn page_in(
    transcript: Transcript,
    project: &str,
    session: Option<&AgentSession>,
    before: &str,
    until: Option<&str>,
    limit: usize,
) -> Result<Value, String> {
    with_whole(transcript, |reader| {
        let items = rewound::kept(session, reader.items());
        let end = items
            .iter()
            .position(|item| item.id == before)
            .ok_or(MOVED_ON)?;
        let limit = match until {
            Some(id) => back_to(&items[..end], id).ok_or(NOT_THERE)?,
            None => limit,
        };
        let start = newest(&items[..end], limit, FRAME_BUDGET);
        let mut shown = items[start..end].to_vec();
        fill(
            reader.transcript(),
            session,
            &mut Subagents::default(),
            &mut Found::new(project),
            &mut shown,
            &items[end..],
        );
        Ok(json!({ "ok": true, "items": marked(&shown), "more": start > 0 }))
    })
    .map_err(|e| e.to_string())?
}

pub(crate) fn detail(
    project: &str,
    session: Option<AgentSession>,
    agent: Option<&str>,
    item: &str,
    room: usize,
) -> Result<Value, String> {
    let transcript = found(project, session, agent, NOT_THERE)?;
    let parts = crate::agent_conversation_detail::read(&transcript, item, room)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| NOT_THERE.to_string())?;
    Ok(json!({ "ok": true, "item": item, "parts": parts }))
}

/// Picture `index` of prompt `item`, as it was pasted.
pub(crate) fn image(
    project: &str,
    session: Option<AgentSession>,
    agent: Option<&str>,
    item: &str,
    index: usize,
) -> Result<Value, String> {
    let transcript = found(project, session, agent, NOT_THERE)?;
    let picture = crate::agent_conversation_image::read(&transcript, item, index)?
        .ok_or_else(|| NOT_THERE.to_string())?;
    Ok(json!({ "ok": true, "mime": picture.mime, "data": picture.data }))
}

const NOT_THERE: &str = "This isn't in the conversation any more.";
const MOVED_ON: &str = "The conversation has moved on. Open it again.";

#[cfg(test)]
#[path = "agent_conversation_feed_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "agent_conversation_feed_kept_tests.rs"]
mod kept_tests;
