//! Where a prompt came from when lpm typed it in for someone: lpm Link, an
//! automation, Send later or dictation. The conversation marks the prompt once
//! the agent writes it down. Only a hash of its words is kept, never the words,
//! beside the session it went to.
use crate::agent_conversation::{Body, Item};
use crate::remote_answers::AgentSession;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Via {
    Phone,
    Automation,
    Later,
    Dictated,
    /// Claude, to an agent it sent off: read from the agent's own transcript.
    Claude,
}

/// What a prompt item says of where it came from. `name` is the automation's,
/// or which Send later it was ("time", "limit", "done").
#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct PromptOrigin {
    pub(crate) via: Via,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) name: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Mark {
    /// "provider/session"; empty when the tab's session wasn't known yet.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    session: String,
    words: u64,
    via: Via,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    name: Option<String>,
    at: i64,
    /// When the prompt it marked was written down. A mark marks only that prompt
    /// from then on, so once it's rewound away or paged out of a read, the same
    /// words sent again from the Mac aren't taken for it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    took: Option<i64>,
}

const KEEP: usize = 400;
const KEEP_MS: i64 = 30 * 24 * 3600 * 1000;
/// The agent writes a prompt down when it takes it, which for one sent while
/// it works can be a while later.
const TAKEN_WITHIN_MS: i64 = 2 * 3600 * 1000;
/// The transcript's clock may run a little ahead of the moment lpm sent it.
const SKEW_MS: i64 = 5_000;
/// Enough of a prompt to tell it apart; a transcript caps a long one.
const WORDS_CHARS: usize = 2_000;
/// The phone pastes a prompt, then presses Return once the agent has drawn it.
const PASTE_TO_RETURN: Duration = Duration::from_secs(10);
const PASTE_OPEN: &str = "\x1b[200~";
const PASTE_CLOSE: &str = "\x1b[201~";

static MARKS: LazyLock<Mutex<Option<Vec<Mark>>>> = LazyLock::new(|| Mutex::new(None));
static NOTED: AtomicU64 = AtomicU64::new(0);
static PASTES: LazyLock<Mutex<HashMap<String, (String, Instant)>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
static IMAGE_TOKEN: LazyLock<regex::Regex> = LazyLock::new(|| {
    regex::Regex::new(r#"\[Image(?: #\d+|: [^\]]*)\]|['"]?(?:[A-Za-z]:)?[/\\]\S*?\.(?i:png|jpe?g|gif|webp|heic|bmp|tiff?)['"]?(?:\s|$)"#)
        .unwrap()
});

fn path() -> PathBuf {
    crate::config::lpm_dir().join("prompt-origins.json")
}

fn session_key(session: Option<&AgentSession>) -> String {
    session.map_or_else(String::new, AgentSession::key)
}

/// A prompt's words, as the agent and lpm both write them: whitespace and
/// attached pictures don't count.
pub(crate) fn words(text: &str) -> u64 {
    let plain = IMAGE_TOKEN.replace_all(text, " ");
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    let mut taken = 0;
    for (i, word) in plain.split_whitespace().enumerate() {
        let gap = if i > 0 { " " } else { "" };
        for c in gap.chars().chain(word.chars()) {
            if taken == WORDS_CHARS {
                return hash;
            }
            let mut buf = [0u8; 4];
            for b in c.encode_utf8(&mut buf).bytes() {
                hash ^= u64::from(b);
                hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
            }
            taken += 1;
        }
    }
    hash
}

fn with_marks<T>(f: impl FnOnce(&mut Vec<Mark>) -> T) -> T {
    let mut kept = MARKS.lock().unwrap();
    let marks = kept.get_or_insert_with(|| {
        std::fs::read(path())
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    });
    f(marks)
}

/// Grows with every prompt noted, so a feed knows to look at its list again.
pub(crate) fn noted() -> u64 {
    NOTED.load(Ordering::Relaxed)
}

pub(crate) fn note(session: Option<&AgentSession>, text: &str, via: Via, name: Option<String>) {
    if text.trim().is_empty() {
        return;
    }
    let at = crate::status::now_millis();
    let mark = Mark {
        session: session_key(session),
        words: words(text),
        via,
        name: name.filter(|n| !n.trim().is_empty()),
        at,
        took: None,
    };
    let saved = with_marks(|marks| {
        marks.retain(|m| at - m.at < KEEP_MS);
        marks.push(mark);
        let over = marks.len().saturating_sub(KEEP);
        marks.drain(..over);
        serde_json::to_vec(marks).unwrap_or_default()
    });
    NOTED.fetch_add(1, Ordering::Relaxed);
    save(&saved);
}

fn save(marks: &[u8]) {
    if let Err(e) = crate::fsatomic::write(&path(), marks, crate::fsatomic::Mode::Exact(0o600)) {
        eprintln!("warning: could not note where a prompt came from: {e}");
    }
}

/// What a phone typed into a terminal: a prompt is a paste, then Return or Control
/// Return on its own (or, where the program takes no pastes, the prompt and Return together).
pub(crate) fn phone_typed(
    terminal: &str,
    data: &str,
    session: impl FnOnce() -> Option<AgentSession>,
) {
    let Some(prompt) = phone_prompt(terminal, data) else {
        return;
    };
    if let Some(session) = session() {
        note(Some(&session), &prompt, Via::Phone, None);
    }
}

/// The prompt `data` finishes sending, if it does.
fn phone_prompt(terminal: &str, data: &str) -> Option<String> {
    if data.starts_with('\0') {
        return None;
    }
    if let Some(body) = data
        .strip_prefix(PASTE_OPEN)
        .and_then(|d| d.strip_suffix(PASTE_CLOSE))
    {
        let mut pastes = PASTES.lock().unwrap();
        pastes.retain(|_, (_, at)| at.elapsed() < PASTE_TO_RETURN);
        pastes.insert(terminal.to_string(), (body.to_string(), Instant::now()));
        return None;
    }
    if data == "\r" || data == crate::remote::SEND_NOW {
        let pasted = PASTES.lock().unwrap().remove(terminal);
        return pasted
            .filter(|(_, at)| at.elapsed() < PASTE_TO_RETURN)
            .map(|(body, _)| body);
    }
    let body = data.strip_suffix('\r')?;
    (!body.contains('\x1b') && body.trim().chars().count() > 1).then(|| body.to_string())
}

/// Marks each prompt in `items` that lpm typed in for someone: the first prompt
/// after a note with its words, in `session` or one not known when it was sent.
pub(crate) fn fill(session: Option<&AgentSession>, items: &mut [Item]) {
    let ats = items.iter().filter_map(|item| match item.body {
        Body::Prompt { .. } => item.at,
        _ => None,
    });
    let Some((first, last)) = ats.fold(None, |span, at| match span {
        None => Some((at, at)),
        Some((first, last)) => Some((at.min(first), at.max(last))),
    }) else {
        return;
    };
    let key = session_key(session);
    let mut marks: Vec<Mark> = with_marks(|marks| {
        marks
            .iter()
            .filter(|m| m.session.is_empty() || m.session == key)
            .filter(|m| m.at - SKEW_MS <= last && m.at + TAKEN_WITHIN_MS >= first)
            .cloned()
            .collect()
    });
    if marks.is_empty() {
        return;
    }
    marks.sort_by_key(|m| m.at);
    let took = mark_prompts(&marks, items);
    if took.is_empty() {
        return;
    }
    let saved = with_marks(|stored| {
        for (mark, at) in &took {
            if let Some(m) = stored
                .iter_mut()
                .find(|m| m.took.is_none() && **m == marks[*mark])
            {
                m.took = Some(*at);
            }
        }
        serde_json::to_vec(stored).unwrap_or_default()
    });
    save(&saved);
}

/// Whether a prompt the agent wrote down at `at` can be the one noted at `noted`.
fn taken_after(noted: i64, at: i64) -> bool {
    at >= noted - SKEW_MS && at - noted <= TAKEN_WITHIN_MS
}

/// Marks the prompts in `items` that `marks` noted, and says which marks took a
/// prompt for the first time: the mark's index, and when its prompt was written.
fn mark_prompts(marks: &[Mark], items: &mut [Item]) -> Vec<(usize, i64)> {
    let prompts: Vec<(usize, i64, u64)> = items
        .iter()
        .enumerate()
        .filter_map(|(i, item)| match (&item.body, item.at) {
            (Body::Prompt { text, .. }, Some(at))
                if marks.iter().any(|m| taken_after(m.at, at)) =>
            {
                Some((i, at, words(text)))
            }
            _ => None,
        })
        .collect();
    let mut taken = vec![false; prompts.len()];
    let mut took = Vec::new();
    let owned = |m: &&Mark| m.took.is_some();
    let order = marks.iter().enumerate().filter(|(_, m)| owned(m));
    for (m, mark) in order.chain(marks.iter().enumerate().filter(|(_, m)| !owned(m))) {
        let found = prompts.iter().enumerate().position(|(p, &(_, at, words))| {
            !taken[p]
                && words == mark.words
                && mark
                    .took
                    .map_or_else(|| taken_after(mark.at, at), |took| took == at)
        });
        let Some(p) = found else {
            continue;
        };
        taken[p] = true;
        if mark.took.is_none() {
            took.push((m, prompts[p].1));
        }
        if let Body::Prompt { origin, .. } = &mut items[prompts[p].0].body {
            *origin = Some(PromptOrigin {
                via: mark.via,
                name: mark.name.clone(),
            });
        }
    }
    took
}

/// A prompt the desktop typed in for someone, from Send later or dictation.
/// The tab's session, when the phone side knows it, keeps the mark to that
/// conversation.
#[tauri::command(async)]
pub fn note_prompt_origin(
    hub: tauri::State<'_, crate::remote::RemoteHub>,
    project_name: String,
    terminal_id: String,
    text: String,
    via: Via,
    name: Option<String>,
) {
    let _ = project_name;
    let session = hub.agent_session(&terminal_id);
    note(session.as_ref(), &text, via, name);
}

#[cfg(test)]
#[path = "prompt_origin_tests.rs"]
mod tests;
