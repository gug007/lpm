//! The videos made of answers, kept in ~/.lpm by the session each answer is in,
//! so every window, connected computer and phone showing the chat has them.
use super::ask::Depth;
use super::progress::{self, Line};
use crate::agent_conversation_media::{video, Media};
use crate::remote_answers::AgentSession;
use serde::{Deserialize, Serialize};
use std::cell::OnceCell;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};

const KEEP: usize = 500;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Stage {
    Making,
    Ready,
    Failed,
}

/// The process making a video, told from a later one with its number by when
/// it started, so lpm finds it again after a restart.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub(super) struct Run {
    pub(super) pid: u32,
    pub(super) start: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub(super) struct Kept {
    pub(super) id: String,
    /// "provider/session".
    pub(super) session: String,
    pub(super) project: String,
    /// The answer's entry.
    pub(super) item: String,
    pub(super) depth: Depth,
    pub(super) stage: Stage,
    /// Which of progress::STEPS it's on, or stopped at.
    #[serde(default)]
    pub(super) step: usize,
    /// In ms since the epoch.
    pub(super) started: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) run: Option<Run>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) folder: Option<PathBuf>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) path: Option<PathBuf>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) error: Option<String>,
    /// The phone that asked for it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) device: Option<String>,
}

/// A video as a chat shows it under its answer.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnswerVideo {
    pub(super) id: String,
    pub(super) item: String,
    pub(super) depth: Depth,
    pub(super) stage: Stage,
    pub(super) step: usize,
    pub(super) started_at: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) media: Option<Media>,
    /// What it says, to be read under it and quoted from.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub(super) lines: Vec<Line>,
}

/// Its file's details are read once, when first asked for: a chat on screen asks
/// for its videos twice a second, and lpm starts without needing any.
struct Row {
    kept: Kept,
    details: OnceCell<Details>,
}

struct Details {
    media: Option<Media>,
    lines: Vec<Line>,
}

impl Details {
    fn read(kept: &Kept) -> Self {
        let folder = kept.path.as_ref().and_then(|path| path.parent());
        let media = kept
            .path
            .as_ref()
            .filter(|path| path.is_file())
            .map(|path| {
                let mut media = video(path, path.to_string_lossy().into_owned());
                media.poster = media.poster.or_else(|| progress::still(folder?));
                media
            });
        let lines = folder.map(progress::lines).unwrap_or_default();
        Self { media, lines }
    }
}

impl Row {
    fn new(kept: Kept) -> Self {
        Self {
            kept,
            details: OnceCell::new(),
        }
    }

    fn details(&self) -> &Details {
        self.details.get_or_init(|| Details::read(&self.kept))
    }

    /// None once its file is gone: moved to the Trash from the Gallery.
    fn shown(&self) -> Option<AnswerVideo> {
        let there = |media: &Media| Path::new(&media.path).is_file();
        let Details { media, lines } = self.details();
        if self.kept.stage == Stage::Ready && !media.as_ref().is_some_and(there) {
            return None;
        }
        let kept = &self.kept;
        Some(AnswerVideo {
            id: kept.id.clone(),
            item: kept.item.clone(),
            depth: kept.depth,
            stage: kept.stage,
            step: kept.step,
            started_at: kept.started,
            title: kept.title.clone(),
            error: kept.error.clone(),
            media: media.clone(),
            lines: lines.clone(),
        })
    }
}

static ROWS: LazyLock<Mutex<Option<Vec<Row>>>> = LazyLock::new(|| Mutex::new(None));

fn path() -> PathBuf {
    crate::config::lpm_dir().join("answer-videos.json")
}

fn load() -> Vec<Row> {
    if cfg!(test) {
        return Vec::new();
    }
    std::fs::read(path())
        .ok()
        .and_then(|bytes| serde_json::from_slice::<Vec<Kept>>(&bytes).ok())
        .unwrap_or_default()
        .into_iter()
        .map(Row::new)
        .collect()
}

fn save(rows: &[Row]) {
    if cfg!(test) {
        return;
    }
    let kept: Vec<&Kept> = rows.iter().map(|row| &row.kept).collect();
    let saved = serde_json::to_vec(&kept)
        .map_err(|e| e.to_string())
        .and_then(|bytes| {
            crate::fsatomic::write(&path(), &bytes, crate::fsatomic::Mode::Exact(0o600))
                .map_err(|e| e.to_string())
        });
    if let Err(e) = saved {
        eprintln!("warning: couldn't save the videos made of answers: {e}");
    }
}

fn with<T>(f: impl FnOnce(&mut Vec<Row>) -> T) -> T {
    f(ROWS.lock().unwrap().get_or_insert_with(load))
}

pub(super) fn of(session: &AgentSession) -> Vec<AnswerVideo> {
    let key = session.key();
    with(|rows| {
        rows.iter()
            .filter(|row| row.kept.session == key)
            .filter_map(Row::shown)
            .collect()
    })
}

/// Adds a video, in place of the last one of its answer. Not while that one is
/// still being made.
pub(super) fn add(kept: Kept) -> Result<(), String> {
    with(|rows| {
        let same = |row: &Row| row.kept.session == kept.session && row.kept.item == kept.item;
        if rows
            .iter()
            .any(|row| same(row) && row.kept.stage == Stage::Making)
        {
            return Err("A video of this answer is already being made.".into());
        }
        rows.retain(|row| !same(row));
        rows.push(Row::new(kept));
        let over = rows.len().saturating_sub(KEEP);
        rows.drain(..over);
        save(rows);
        Ok(())
    })
}

/// Changes video `id`; false once it was stopped or removed.
pub(super) fn change(id: &str, f: impl FnOnce(&mut Kept)) -> bool {
    with(|rows| {
        let Some(row) = rows.iter_mut().find(|row| row.kept.id == id) else {
            return false;
        };
        let mut next = row.kept.clone();
        f(&mut next);
        if next != row.kept {
            *row = Row::new(next);
            save(rows);
        }
        true
    })
}

pub(super) fn get(id: &str) -> Option<Kept> {
    with(|rows| {
        rows.iter()
            .find(|row| row.kept.id == id)
            .map(|row| row.kept.clone())
    })
}

/// How long the finished video `id` is, in seconds.
pub(super) fn length(id: &str) -> Option<f64> {
    with(|rows| {
        let row = rows.iter().find(|row| row.kept.id == id)?;
        row.details().media.as_ref()?.duration
    })
}

pub(super) fn remove(session: &AgentSession, id: &str) -> Option<Kept> {
    let key = session.key();
    with(|rows| {
        let at = rows
            .iter()
            .position(|row| row.kept.id == id && row.kept.session == key)?;
        let gone = rows.remove(at).kept;
        save(rows);
        Some(gone)
    })
}

pub(super) fn forget(id: &str) {
    with(|rows| {
        rows.retain(|row| row.kept.id != id);
        save(rows);
    });
}

/// The ones being made when lpm last closed.
pub(super) fn making() -> Vec<Kept> {
    with(|rows| {
        rows.iter()
            .filter(|row| row.kept.stage == Stage::Making)
            .map(|row| row.kept.clone())
            .collect()
    })
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
