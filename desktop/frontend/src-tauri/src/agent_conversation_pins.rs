//! The messages a reader pinned in an agent's conversation, to come back to from
//! the bar over it. Kept in ~/.lpm by session, so every window, connected
//! computer and phone showing the conversation has the same ones. Each keeps the
//! start of its message, since one far back isn't loaded with the conversation.
use crate::remote_answers::AgentSession;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{LazyLock, Mutex};

/// The phone may send `conversationPin` and `conversationUnpin`, and
/// `conversationPage` with `until`.
pub(crate) const FEATURE: &str = "conversationPins";

const KEEP_SESSIONS: usize = 1_000;
const KEEP_PINS: usize = 50;
const LABEL_CHARS: usize = 120;
const PREVIEW_CHARS: usize = 160;
/// A first line this long says more than a name, so its first sentence stands in.
const LONG_LINE: usize = 60;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Pin {
    /// The entry's.
    id: String,
    /// The entry's, in ms since the epoch.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    at: Option<i64>,
    /// How the message starts, and how it goes on.
    label: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    preview: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Pinned {
    /// "provider/session".
    session: String,
    pins: Vec<Pin>,
}

/// Sessions, the last one changed at the end.
static PINNED: LazyLock<Mutex<Option<Vec<Pinned>>>> = LazyLock::new(|| Mutex::new(None));

fn path() -> PathBuf {
    crate::config::lpm_dir().join("chat-pins.json")
}

fn load() -> Vec<Pinned> {
    if cfg!(test) {
        return Vec::new();
    }
    std::fs::read(path())
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn save(pinned: &[Pinned]) -> Result<(), String> {
    if cfg!(test) {
        return Ok(());
    }
    let bytes = serde_json::to_vec(pinned).map_err(|e| e.to_string())?;
    crate::fsatomic::write(&path(), &bytes, crate::fsatomic::Mode::Exact(0o600))
        .map_err(|e| format!("Couldn't save the pin: {e}"))
}

fn key(session: &AgentSession) -> String {
    format!("{}/{}", session.provider, session.session_id)
}

/// The session's pins, oldest message first.
pub(crate) fn of(session: &AgentSession) -> Vec<Pin> {
    let key = key(session);
    let mut kept = PINNED.lock().unwrap();
    kept.get_or_insert_with(load)
        .iter()
        .find(|p| p.session == key)
        .map(|p| p.pins.clone())
        .unwrap_or_default()
}

/// Pins entry `id`, which says `text`, and gives back the session's pins.
pub(crate) fn pin(
    session: &AgentSession,
    id: &str,
    at: Option<i64>,
    text: &str,
) -> Result<Vec<Pin>, String> {
    if id.is_empty() {
        return Err("Nothing to pin.".into());
    }
    let (label, preview) = said(text);
    let pin = Pin {
        id: id.to_string(),
        at,
        label,
        preview,
    };
    change(session, |pins| {
        pins.retain(|p| p.id != pin.id);
        if pins.len() >= KEEP_PINS {
            return Err(format!(
                "This chat already has {KEEP_PINS} pins. Unpin one first."
            ));
        }
        pins.push(pin);
        pins.sort_by_key(|p| p.at.unwrap_or(i64::MAX));
        Ok(())
    })
}

pub(crate) fn unpin(session: &AgentSession, id: &str) -> Result<Vec<Pin>, String> {
    change(session, |pins| {
        pins.retain(|p| p.id != id);
        Ok(())
    })
}

fn change(
    session: &AgentSession,
    f: impl FnOnce(&mut Vec<Pin>) -> Result<(), String>,
) -> Result<Vec<Pin>, String> {
    let key = key(session);
    let mut kept = PINNED.lock().unwrap();
    let pinned = kept.get_or_insert_with(load);
    let mut next = pinned.clone();
    let at = next.iter().position(|p| p.session == key);
    let mut pins = at.map_or_else(Vec::new, |at| next.remove(at).pins);
    f(&mut pins)?;
    if !pins.is_empty() {
        next.push(Pinned {
            session: key,
            pins: pins.clone(),
        });
        let over = next.len().saturating_sub(KEEP_SESSIONS);
        next.drain(..over);
    }
    save(&next)?;
    *pinned = next;
    Ok(pins)
}

/// A message as its first line and what follows it, without its Markdown or the
/// lines it quotes. A long first line is split after its first sentence.
fn said(text: &str) -> (String, String) {
    let own: Vec<&str> = text
        .lines()
        .filter(|line| !line.trim_start().starts_with('>'))
        .collect();
    let own = own.join("\n");
    let plain = crate::notes_plain::plain(if own.trim().is_empty() { text } else { &own });
    let mut lines = plain
        .lines()
        .map(|line| line.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|line| line.chars().any(char::is_alphanumeric));
    let first = lines.next().unwrap_or_default();
    let (label, rest) = match sentence_end(&first) {
        Some(end) if first.chars().count() > LONG_LINE => first.split_at(end),
        _ => (first.as_str(), ""),
    };
    let mut preview = rest.trim().to_string();
    for line in lines {
        if preview.chars().count() >= PREVIEW_CHARS {
            break;
        }
        if !preview.is_empty() {
            preview.push(' ');
        }
        preview.push_str(&line);
    }
    let label = if label.is_empty() { "Message" } else { label };
    (clip(label, LABEL_CHARS), clip(&preview, PREVIEW_CHARS))
}

/// Where the first sentence of `line` ends, when more comes after it.
fn sentence_end(line: &str) -> Option<usize> {
    line.char_indices()
        .zip(line.chars().skip(1))
        .find(|((_, c), next)| matches!(c, '.' | '?' | '!' | ':') && *next == ' ')
        .map(|((at, c), _)| at + c.len_utf8())
}

fn clip(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        return text.to_string();
    }
    let cut: String = text.chars().take(max - 1).collect();
    format!("{}…", cut.trim_end())
}

#[cfg(test)]
#[path = "agent_conversation_pins_tests.rs"]
mod tests;
