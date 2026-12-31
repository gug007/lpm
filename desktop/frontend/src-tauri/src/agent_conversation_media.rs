//! The pictures, videos and sounds a reply names, so a conversation shows them
//! and not only their paths. `lpm generate` and explaincast end a reply with the
//! file's path, and an agent names a screenshot it took the same way.
use crate::agent_conversation::{is_false, Body, Item};
use crate::gallery::Chapter;
use crate::image_size::image_size;
use crate::recent_folders::modified_ms;
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::hash::{DefaultHasher, Hash, Hasher};
use std::path::{Path, PathBuf};

/// The most one reply shows.
const MOST: usize = 8;
const VIDEO_EXT: &[&str] = &["mp4", "m4v", "mov", "webm"];
/// What ends a path written inside a sentence.
const BREAKS: &[char] = &[
    '`', '"', '\'', '(', ')', '[', ']', '<', '>', '{', '}', '|', ',', ';', '*',
];

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Kind {
    Image,
    Video,
    Audio,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Media {
    pub(crate) path: String,
    pub(crate) kind: Kind,
    /// When the file was last written, in ms since the epoch: one written again
    /// at the same path is another picture.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) version: Option<i64>,
    /// lpm made it: an image `lpm generate` saved, a video or a sound. It shows
    /// large under the reply's words; anything else shows small.
    #[serde(skip_serializing_if = "is_false")]
    pub(crate) made: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) width: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) height: Option<u32>,
    /// A sound lpm made that isn't at its path anymore.
    #[serde(skip_serializing_if = "is_false")]
    pub(crate) gone: bool,
    /// A video's or a sound's length, in seconds.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) duration: Option<f64>,
    /// The still explaincast keeps beside its video.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) poster: Option<String>,
    /// What a video says, as the WebVTT file beside it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) captions: Option<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub(crate) chapters: Vec<Chapter>,
}

/// What each reply named, kept by entry so a feed that ticks while the agent
/// works doesn't look at the disk again for words it already read.
pub(crate) struct Found {
    project: String,
    /// The project's folder, read once a reply names a relative path.
    root: Option<Option<PathBuf>>,
    by_item: HashMap<String, (u64, Vec<Media>)>,
}

impl Found {
    pub(crate) fn new(project: &str) -> Self {
        Self {
            project: project.to_string(),
            root: None,
            by_item: HashMap::new(),
        }
    }

    /// Gives each reply in `items` what it names.
    pub(crate) fn fill(&mut self, items: &mut [Item]) {
        let mut made: Option<HashSet<String>> = None;
        for item in items.iter_mut() {
            let Body::Text { text, media } = &mut item.body else {
                continue;
            };
            let hash = hash_of(text);
            if let Some((_, known)) = self.by_item.get(&item.id).filter(|(h, _)| *h == hash) {
                media.clone_from(known);
                continue;
            }
            let (project, root) = (&self.project, &mut self.root);
            let mut root_of = || root.get_or_insert_with(|| project_root(project)).clone();
            *media = find(text, &mut root_of, &mut |path| {
                made.get_or_insert_with(made_files).contains(path)
            });
            self.by_item.insert(item.id.clone(), (hash, media.clone()));
        }
    }

    /// Forgets what every reply but those of `items` names.
    pub(crate) fn keep(&mut self, items: &[Item]) {
        let kept: HashSet<&str> = items.iter().map(|item| item.id.as_str()).collect();
        self.by_item.retain(|id, _| kept.contains(id.as_str()));
    }
}

/// What each of `texts` names, a relative path read from `project`'s folder:
/// the answers the phone reads outside a conversation.
pub(crate) fn named_in(project: &str, texts: &[&str]) -> Vec<Vec<Media>> {
    let mut root: Option<Option<PathBuf>> = None;
    let mut made: Option<HashSet<String>> = None;
    texts
        .iter()
        .map(|text| {
            find(
                text,
                &mut || root.get_or_insert_with(|| project_root(project)).clone(),
                &mut |path| made.get_or_insert_with(made_files).contains(path),
            )
        })
        .collect()
}

fn project_root(project: &str) -> Option<PathBuf> {
    let info = crate::config::spawn_info(project).ok()?;
    let root = PathBuf::from(info.root);
    (!info.is_remote && root.is_absolute()).then_some(root)
}

fn hash_of(text: &str) -> u64 {
    let mut hasher = DefaultHasher::new();
    text.hash(&mut hasher);
    hasher.finish()
}

fn made_files() -> HashSet<String> {
    crate::generate::ledger::records()
        .into_iter()
        .map(|r| r.path)
        .collect()
}

/// The pictures, videos and sounds `text` names that are files, in the order it
/// names them, a relative path read from `root`. `made` says whether lpm made
/// the file at a path: a sound it made is named even once it's gone.
pub(crate) fn find(
    text: &str,
    root: &mut dyn FnMut() -> Option<PathBuf>,
    made: &mut dyn FnMut(&str) -> bool,
) -> Vec<Media> {
    let mut found: Vec<Media> = Vec::new();
    let mut read: Vec<String> = Vec::new();
    for raw in written(text) {
        if read.iter().any(|r| r.contains(raw.as_str())) {
            continue;
        }
        let Some((path, kind)) = resolve(&raw, root) else {
            continue;
        };
        let shown = path.to_string_lossy().into_owned();
        let gone = !path.is_file();
        if gone && !(kind == Kind::Audio && made(&shown)) {
            continue;
        }
        read.push(raw);
        if found.iter().any(|m| m.path == shown) {
            continue;
        }
        found.push(match kind {
            Kind::Image => image(&path, shown, made),
            Kind::Video => video(&path, shown),
            Kind::Audio => audio(&path, shown, gone),
        });
        if found.len() == MOST {
            break;
        }
    }
    found
}

/// The paths `text` may write that end in a picture's, video's or sound's extension,
/// most likely first: a line that is one rooted path, spaces and all, a code
/// span, then each word with a slash. A name with spaces also gives its words,
/// which `find` passes over once the whole of it is a file.
pub(crate) fn written(text: &str) -> Vec<String> {
    let mut found: Vec<String> = Vec::new();
    let mut add = |raw: &str| {
        let raw = tidy(raw);
        if kind_of(raw).is_some() && !raw.contains("://") && !found.iter().any(|f| f == raw) {
            found.push(raw.to_string());
        }
    };
    for line in text.lines() {
        let whole = line
            .trim()
            .trim_start_matches(['-', '>', ' '])
            .trim_matches(['`', '"', '\'', '*', '<', '>', ' ']);
        if rooted(tidy(whole)) {
            add(whole);
        }
        for span in line.split('`').skip(1).step_by(2) {
            if span.contains(['/', '\\']) {
                add(span.trim());
            }
        }
        let tokens = line.split(|c: char| c.is_whitespace() || BREAKS.contains(&c));
        for token in tokens.filter(|t| t.contains(['/', '\\'])) {
            add(token);
        }
    }
    found
}

/// Without a `file://` in front, the line and column after it, and the
/// sentence's punctuation.
fn tidy(raw: &str) -> &str {
    let raw = raw.strip_prefix("file://").unwrap_or(raw);
    let mut raw = raw.trim_end_matches(['.', ',', ':', ';', '!', '?']);
    for _ in 0..2 {
        match raw.rsplit_once(':') {
            Some((path, n)) if !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()) => raw = path,
            _ => break,
        }
    }
    raw.trim_end_matches(['.', ',', ':', ';', '!', '?'])
}

fn rooted(path: &str) -> bool {
    let b = path.as_bytes();
    let drive =
        b.len() > 2 && b[0].is_ascii_alphabetic() && b[1] == b':' && matches!(b[2], b'\\' | b'/');
    path.starts_with('/') || path.starts_with("~/") || drive
}

fn kind_of(path: &str) -> Option<Kind> {
    let ext = path.rsplit_once('.')?.1.to_ascii_lowercase();
    if crate::mediaproto::IMAGE_EXT.contains(&ext.as_str()) {
        Some(Kind::Image)
    } else if VIDEO_EXT.contains(&ext.as_str()) {
        Some(Kind::Video)
    } else if crate::mediaproto::AUDIO_EXT.contains(&ext.as_str()) {
        Some(Kind::Audio)
    } else {
        None
    }
}

fn resolve(raw: &str, root: &mut dyn FnMut() -> Option<PathBuf>) -> Option<(PathBuf, Kind)> {
    let kind = kind_of(raw)?;
    let path = PathBuf::from(crate::config::expand_home(raw));
    let path = if path.is_absolute() {
        path
    } else {
        root()?.join(path)
    };
    Some((path, kind))
}

fn image(path: &Path, shown: String, made: &mut dyn FnMut(&str) -> bool) -> Media {
    let size = image_size(path);
    Media {
        made: made(&shown),
        path: shown,
        kind: Kind::Image,
        version: modified_ms(path),
        gone: false,
        width: size.map(|s| s.0),
        height: size.map(|s| s.1),
        duration: None,
        poster: None,
        captions: None,
        chapters: Vec::new(),
    }
}

pub(crate) fn video(path: &Path, shown: String) -> Media {
    let extras = crate::gallery::videos::extras(path);
    Media {
        path: shown,
        kind: Kind::Video,
        version: modified_ms(path),
        made: true,
        gone: false,
        width: None,
        height: None,
        duration: extras.duration,
        poster: extras.poster,
        captions: extras.captions,
        chapters: extras.chapters,
    }
}

fn audio(path: &Path, shown: String, gone: bool) -> Media {
    Media {
        path: shown,
        kind: Kind::Audio,
        version: modified_ms(path),
        made: true,
        gone,
        width: None,
        height: None,
        duration: crate::audio_length::seconds(path),
        poster: None,
        captions: None,
        chapters: Vec::new(),
    }
}

#[cfg(test)]
#[path = "agent_conversation_media_tests.rs"]
mod tests;
