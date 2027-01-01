//! What a fork is about: the first thing asked in it, since it shares the name
//! of the conversation it branched from.
use crate::agent_conversation::{locate, Body, Item};
use crate::agent_conversation_feed::whole;
use crate::agent_session_titles::compact_fallback;
use crate::remote_answers::AgentSession;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use std::time::SystemTime;

const MAX_CHARS: usize = 44;

/// Forks nothing was asked in yet, as their transcripts were then: one that
/// hasn't changed isn't read again.
static UNASKED: LazyLock<Mutex<HashMap<String, (SystemTime, u64)>>> = LazyLock::new(Mutex::default);

/// A name for the fork made at `since`, in ms, from its first prompt; `None`
/// while there's none.
#[tauri::command(async)]
pub fn agent_fork_title(
    project_name: String,
    provider: String,
    session_id: String,
    since: i64,
) -> Result<Option<String>, String> {
    let Some(transcript) = locate(&project_name, &provider, &session_id)? else {
        return Ok(None);
    };
    let stat = std::fs::metadata(&transcript.path)
        .ok()
        .and_then(|meta| Some((meta.modified().ok()?, meta.len())));
    if stat.is_some() && UNASKED.lock().unwrap().get(&session_id) == stat.as_ref() {
        return Ok(None);
    }
    let session = AgentSession {
        provider,
        session_id,
    };
    let title = whole(&project_name, &session, |items| first_asked(items, since))?;
    let mut unasked = UNASKED.lock().unwrap();
    match stat.filter(|_| title.is_none()) {
        Some(stat) => unasked.insert(session.session_id, stat),
        None => unasked.remove(&session.session_id),
    };
    Ok(title)
}

fn first_asked(items: &[Item], since: i64) -> Option<String> {
    items
        .iter()
        .filter(|item| item.at.is_some_and(|at| at > since))
        .find_map(|item| match &item.body {
            Body::Prompt { text, .. } if !is_command(text) => name(text),
            _ => None,
        })
}

/// "/compact", and not a path a prompt starts with.
fn is_command(text: &str) -> bool {
    let first = text.split_whitespace().next().unwrap_or_default();
    first
        .strip_prefix('/')
        .is_some_and(|rest| !rest.contains('/'))
}

/// The prompt's first sentence, cut to a few words. What it quotes of the chat
/// it came from says nothing of what it asks.
fn name(prompt: &str) -> Option<String> {
    let line = prompt
        .lines()
        .filter(|line| !line.trim_start().starts_with('>'))
        .filter_map(compact_fallback)
        .find(|line| !line.starts_with("[Image #"))?;
    let sentence = line
        .match_indices(['.', '?', '!', ':', ';'])
        .find(|(at, mark)| line[at + mark.len()..].starts_with(' '))
        .map_or(line.as_str(), |(at, mark)| &line[..at + mark.len()]);
    let words = sentence.trim_end_matches(['.', ':', ';', ',']);
    Some(cut_at_word(words))
}

fn cut_at_word(words: &str) -> String {
    if words.chars().count() <= MAX_CHARS {
        return words.to_string();
    }
    let start: String = words.chars().take(MAX_CHARS).collect();
    let end = start.rfind(' ').unwrap_or(start.len());
    format!("{}…", start[..end].trim_end_matches([',', ' ']))
}

#[cfg(test)]
#[path = "agent_fork_title_tests.rs"]
mod tests;
