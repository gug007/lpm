//! A picture pasted with a prompt, read when the phone draws it: the list only
//! counts them. Claude Code keeps it in the transcript; Codex names the file it
//! saved it to, or keeps it as a data URL; OpenCode keeps it in its database.
//!
//! It goes out as it was pasted, so one too big for a frame isn't sent at all.
use crate::agent_conversation::{list, str_of, Transcript};
use crate::agent_conversation_claude::is_image as claude_image;
use crate::agent_conversation_codex::is_image as codex_image;
use crate::agent_conversation_detail::{codex_item, each_line_with};
use crate::agent_conversation_opencode::is_image as opencode_image;
use crate::agent_conversation_opencode_detail::message as opencode_message;
use crate::agent_session_titles::AgentProvider;
use base64::Engine as _;
use serde_json::{json, Value};
use std::io;
use std::path::Path;

/// The most a reply carries of one picture.
const MOST_BYTES: u64 = 2 << 20;
const TOO_LARGE: &str = "Too large to show here.";
const UNREADABLE: &str = "This image can't be shown here.";
const NO_FILE: &str = "The image is no longer on this Mac.";

#[derive(Debug, PartialEq)]
pub(crate) struct Picture {
    pub(crate) mime: String,
    /// Its bytes, in base64.
    pub(crate) data: String,
}

/// Picture `index` (from 0) of prompt `id`. `Ok(None)` when the conversation no
/// longer has it; `Err` says why it can't be shown.
pub(crate) fn read(
    transcript: &Transcript,
    id: &str,
    index: usize,
) -> Result<Option<Picture>, String> {
    let block = match transcript.provider {
        AgentProvider::Claude => claude(transcript, id, index),
        AgentProvider::Codex => codex(transcript, id, index),
        AgentProvider::OpenCode => opencode(transcript, id, index),
    };
    block
        .map_err(|e| e.to_string())?
        .map(|block| picture(&block))
        .transpose()
}

fn claude(transcript: &Transcript, id: &str, index: usize) -> io::Result<Option<Value>> {
    let mut found = None;
    each_line_with(transcript, id, |line| {
        let Ok(record) = serde_json::from_str::<Value>(line) else {
            return true;
        };
        if str_of(&record, "uuid") != id {
            return true;
        }
        // A prompt typed while the agent worked is an attachment.
        let blocks = record.get("message").map_or_else(
            || list(record.get("attachment").unwrap_or(&Value::Null), "prompt"),
            |message| list(message, "content"),
        );
        found = blocks.filter(|b| claude_image(b)).nth(index).cloned();
        false
    })?;
    Ok(found)
}

fn codex(transcript: &Transcript, id: &str, index: usize) -> io::Result<Option<Value>> {
    let Some(item) = codex_item(transcript, id)? else {
        return Ok(None);
    };
    let image = list(&item, "content").filter(|b| codex_image(b)).nth(index);
    Ok(image.cloned())
}

/// OpenCode keeps a file sent with a prompt beside it, whatever kind it is.
fn opencode(transcript: &Transcript, id: &str, index: usize) -> io::Result<Option<Value>> {
    let Some(prompt) = opencode_message(&transcript.path, id)? else {
        return Ok(None);
    };
    let image = list(&prompt, "files")
        .filter(|f| opencode_image(f))
        .nth(index);
    Ok(image.map(|file| {
        let (mime, data) = (str_of(file, "mime"), str_of(file, "data"));
        json!({ "source": { "type": "base64", "media_type": mime, "data": data } })
    }))
}

/// `{"source": {"type": "base64", "media_type", "data"}}` from Claude Code;
/// `{"path"}` or `{"image_url": "data:…"}` from Codex.
fn picture(block: &Value) -> Result<Picture, String> {
    if let Some(source) = block.get("source") {
        return match str_of(source, "type") {
            "base64" => inline(str_of(source, "media_type"), str_of(source, "data")),
            _ => Err(UNREADABLE.into()),
        };
    }
    let path = str_of(block, "path");
    if !path.is_empty() {
        return file(Path::new(path));
    }
    let url = str_of(block, "image_url");
    match url
        .strip_prefix("data:")
        .and_then(|url| url.split_once(";base64,"))
    {
        Some((mime, data)) => inline(mime, data),
        None => Err(UNREADABLE.into()),
    }
}

fn inline(mime: &str, data: &str) -> Result<Picture, String> {
    if data.is_empty() || mime.is_empty() {
        return Err(UNREADABLE.into());
    }
    if data.len() as u64 / 4 * 3 > MOST_BYTES {
        return Err(TOO_LARGE.into());
    }
    Ok(Picture {
        mime: mime.to_string(),
        data: data.to_string(),
    })
}

fn file(path: &Path) -> Result<Picture, String> {
    let failed = |e: io::Error| match e.kind() {
        io::ErrorKind::NotFound => NO_FILE.to_string(),
        _ => e.to_string(),
    };
    if std::fs::metadata(path).map_err(failed)?.len() > MOST_BYTES {
        return Err(TOO_LARGE.into());
    }
    let bytes = std::fs::read(path).map_err(failed)?;
    let mime = mime_guess::from_path(path).first_or_octet_stream();
    Ok(Picture {
        mime: mime.essence_str().to_string(),
        data: base64::engine::general_purpose::STANDARD.encode(bytes),
    })
}

#[cfg(test)]
#[path = "agent_conversation_image_tests.rs"]
mod tests;
