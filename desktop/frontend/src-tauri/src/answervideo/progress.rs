//! How far a video has got, read from the folder explaincast makes it in: the
//! script comes first, then a clip per line, the page they're drawn on, and the
//! recording.
use crate::detect::node::read_json;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

/// What the strip under the answer names, in order.
pub(super) const STEPS: [&str; 4] = [
    "writing the script",
    "recording the voice",
    "drawing the scenes",
    "putting it together",
];
/// A folder's clock and the run's own start can differ a little.
const SLACK: Duration = Duration::from_secs(2);

/// The folder a run started at `since` makes its video in: one made since then
/// that its output names, the newest when it began again in another. The output
/// grows long, so it's read only once there is a folder to look for in it.
pub(super) fn folder<S: AsRef<str>>(
    videos: &Path,
    output: impl FnOnce() -> S,
    since: SystemTime,
) -> Option<PathBuf> {
    let since = since.checked_sub(SLACK)?;
    let recent: Vec<_> = std::fs::read_dir(videos)
        .ok()?
        .flatten()
        .filter_map(|entry| {
            let slug = entry.file_name().into_string().ok()?;
            let made = entry
                .metadata()
                .ok()
                .filter(|m| m.is_dir())?
                .created()
                .or_else(|_| entry.metadata()?.modified())
                .ok()?;
            let recent = made >= since && !slug.starts_with(['_', '.']);
            recent.then(|| (made, slug, entry.path()))
        })
        .collect();
    if recent.is_empty() {
        return None;
    }
    let output = output();
    recent
        .into_iter()
        .filter(|(_, slug, _)| names(output.as_ref(), slug))
        .max_by_key(|(made, ..)| *made)
        .map(|(.., path)| path)
}

/// Whether `output` names the folder `slug`, and not only one it starts.
fn names(output: &str, slug: &str) -> bool {
    output.match_indices(slug).any(|(at, _)| {
        let next = output[at + slug.len()..].chars().next();
        output[..at].ends_with(['/', '\\'])
            && next.is_none_or(|c| !(c.is_alphanumeric() || c == '-' || c == '_'))
    })
}

pub(super) fn step(folder: &Path) -> usize {
    let there = |name: &str| folder.join(name).exists();
    if there("record.mkv") || recorded(folder) {
        3
    } else if there("_takes") || voiced(folder) {
        2
    } else {
        usize::from(there("audio"))
    }
}

/// It's being recorded for good: a take that isn't a rehearsal, whose folder
/// says so (`002-…-dry`).
fn recorded(folder: &Path) -> bool {
    std::fs::read_dir(folder.join("_takes"))
        .into_iter()
        .flatten()
        .flatten()
        .any(|take| !take.file_name().to_string_lossy().contains("-dry"))
}

/// Every line of the script has its clip.
fn voiced(folder: &Path) -> bool {
    let Some(lines) = script(folder) else {
        return false;
    };
    let clips: HashSet<String> = std::fs::read_dir(folder.join("audio"))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| e.file_name().into_string().ok())
        .filter_map(|name| name.strip_suffix(".words.json").map(str::to_string))
        .collect();
    let mut spoken = lines
        .iter()
        .filter(|line| line.get("text").is_some())
        .filter_map(|line| line.get("id")?.as_str())
        .peekable();
    spoken.peek().is_some() && spoken.all(|id| clips.contains(id))
}

fn script(folder: &Path) -> Option<Vec<Value>> {
    match read_json(&folder.join("video.json"))?
        .get_mut("narration")?
        .take()
    {
        Value::Array(lines) => Some(lines),
        _ => None,
    }
}

/// The finished MP4 in `folder`.
pub(crate) fn video(folder: &Path) -> Option<PathBuf> {
    let slug = folder.file_name()?.to_str()?;
    let mp4 = folder.join(format!("{slug}.mp4"));
    mp4.is_file().then_some(mp4)
}

pub(crate) fn title(folder: &Path) -> Option<String> {
    said(folder, "title")
}

pub(crate) fn quality(folder: &Path) -> Option<String> {
    said(folder, "quality")
}

fn said(folder: &Path, field: &str) -> Option<String> {
    let video = read_json(&folder.join("video.json"))?;
    let said = video.get(field)?.as_str()?.trim();
    (!said.is_empty()).then(|| said.to_string())
}

/// One line of what the video says, from `at` seconds in.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Line {
    pub(super) at: f64,
    pub(super) text: String,
}

/// What the video in `folder` says, in order.
pub(super) fn lines(folder: &Path) -> Vec<Line> {
    let starts =
        read_json(&folder.join("timeline.json")).and_then(|mut t| Some(t.get_mut("lines")?.take()));
    let Some(Value::Array(starts)) = starts else {
        return Vec::new();
    };
    let spoken = script(folder).unwrap_or_default();
    let line = |line: &Value| {
        let start = starts.iter().find(|s| s.get("id") == line.get("id"))?;
        Some(Line {
            at: start.get("startMs")?.as_f64()? / 1000.0,
            text: line.get("text")?.as_str()?.trim().to_string(),
        })
    };
    spoken.iter().filter_map(line).collect()
}

/// A picture from halfway through: a video made for one person comes without a
/// thumbnail, and its first scene is still filling in.
pub(crate) fn still(folder: &Path) -> Option<String> {
    let mut stills: Vec<_> = std::fs::read_dir(folder.join("frames"))
        .ok()?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "jpg"))
        .collect();
    stills.sort();
    let middle = stills.get(stills.len() / 2)?;
    Some(middle.to_string_lossy().into_owned())
}

/// The video's chapters as explaincast writes them for a public one. A video
/// made for one person comes without the file.
pub(super) fn chapters(folder: &Path) -> Option<String> {
    let lines = script(folder)?;
    let timeline = read_json(&folder.join("timeline.json"))?;
    let starts = timeline.get("lines")?.as_array()?;
    let mut out: Vec<String> = Vec::new();
    for line in &lines {
        let Some(name) = line.get("chapter").and_then(Value::as_str) else {
            continue;
        };
        let start = starts.iter().find(|s| s.get("id") == line.get("id"))?;
        let secs = match out.is_empty() {
            true => 0,
            false => start.get("startMs")?.as_f64()? as u64 / 1000,
        };
        out.push(format!("{}:{:02} {}", secs / 60, secs % 60, name.trim()));
    }
    (out.len() > 1).then(|| out.join("\n") + "\n")
}

#[cfg(test)]
#[path = "progress_tests.rs"]
mod tests;
