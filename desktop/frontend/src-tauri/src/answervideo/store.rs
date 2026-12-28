//! The videos made of answers, kept in ~/.lpm by the session each answer is in,
//! so every window, connected computer and phone showing the chat has them.
use super::ask::Depth;
pub(super) use super::kept::{Kept, Run, Unfinished};
use super::progress::{self, Line};
use super::quality::Quality;
use super::takes;
use crate::agent_conversation_media::{video, Media};
use crate::recent_folders::modified_ms;
use crate::remote_answers::AgentSession;
use crate::videomaking::progress_file::Now;
pub(super) use crate::videomaking::Stage;
use serde::Serialize;
use std::cell::{LazyCell, OnceCell};
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};

const KEEP: usize = 500;

/// A video as a chat shows it under its answer.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnswerVideo {
    pub(super) id: String,
    pub(super) item: String,
    pub(super) depth: Depth,
    /// None where this computer's explaincast can't be asked for one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) quality: Option<Quality>,
    pub(super) stage: Stage,
    pub(super) step: usize,
    pub(super) started_at: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) now: Option<Now>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) title: Option<String>,
    /// A picture of it so far, until it's ready.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) still: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) unfinished: Option<Failure>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(super) media: Option<Media>,
    /// What it says, to be read under it and quoted from.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub(super) lines: Vec<Line>,
}

/// The newer one that didn't finish in its place, as its chat says it.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Failure {
    /// Its own, which dismissing it names.
    pub(super) id: String,
    pub(super) why: String,
}

/// Its file's details are read once, when first asked for: a chat on screen asks
/// for its videos twice a second, and lpm starts without needing any.
struct Row {
    kept: Kept,
    details: OnceCell<Details>,
    live: Live,
}

/// What an lpm that restarts finds out again rather than having it kept.
#[derive(Debug, Clone, Default)]
pub(super) struct Live {
    pub(super) now: Option<Now>,
    pub(super) still: Option<String>,
    /// In ms since the epoch.
    pub(super) ended: Option<i64>,
}

struct Details {
    /// The last there was to see of one that stopped.
    still: Option<String>,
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
        let still = kept.folder.as_deref().filter(|_| kept.stage == Stage::Failed);
        Self {
            still: still.and_then(progress::still),
            media,
            lines,
        }
    }
}

impl Row {
    fn new(kept: Kept) -> Self {
        Self {
            kept,
            details: OnceCell::new(),
            live: Live::default(),
        }
    }

    fn details(&self) -> &Details {
        self.details.get_or_init(|| Details::read(&self.kept))
    }

    /// None once its file is gone: moved to the Trash from the Gallery.
    fn shown(&self, with_quality: bool) -> Option<AnswerVideo> {
        let there = |media: &Media| Path::new(&media.path).is_file();
        let Details {
            still,
            media,
            lines,
        } = self.details();
        if self.kept.stage == Stage::Ready && !media.as_ref().is_some_and(there) {
            return None;
        }
        let kept = &self.kept;
        Some(AnswerVideo {
            id: kept.id.clone(),
            item: kept.item.clone(),
            depth: kept.depth,
            quality: with_quality.then_some(kept.quality),
            stage: kept.stage,
            step: kept.step,
            started_at: kept.started,
            now: self.live.now.clone(),
            title: kept.title.clone(),
            still: self.live.still.clone().or_else(|| still.clone()),
            error: kept.error.clone(),
            unfinished: kept.unfinished.as_ref().map(|u| Failure {
                id: u.id.clone(),
                why: u.why.clone(),
            }),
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
    crate::videomaking::changed();
}

fn with<T>(f: impl FnOnce(&mut Vec<Row>) -> T) -> T {
    f(ROWS.lock().unwrap().get_or_insert_with(load))
}

pub(super) fn of(session: &AgentSession) -> Vec<AnswerVideo> {
    let key = session.key();
    let with_quality = LazyCell::new(crate::video_setup::takes_quality);
    with(|rows| {
        rows.iter()
            .filter(|row| row.kept.session == key)
            .filter_map(|row| row.shown(*with_quality))
            .collect()
    })
}

/// Adds a video, in place of the last one of its answer: a finished one is kept
/// to go back to. Not while that one is still being made.
pub(super) fn add(mut kept: Kept) -> Result<(), String> {
    with(|rows| {
        let same = |row: &Row| row.kept.session == kept.session && row.kept.item == kept.item;
        if rows
            .iter()
            .any(|row| same(row) && row.kept.stage == Stage::Making)
        {
            return Err("A video of this answer is already being made.".into());
        }
        let finished = rows
            .iter()
            .find(|row| same(row) && row.kept.stage == Stage::Ready)
            .map(|row| row.kept.clone());
        rows.retain(|row| !same(row));
        kept.before = finished.map(|video| {
            Box::new(Kept {
                unfinished: None,
                ..video
            })
        });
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
            let making = next.stage == Stage::Making;
            let live = Live {
                now: row.live.now.take().filter(|_| making),
                still: row.live.still.take().filter(|_| making),
                ended: (!making).then(crate::status::now_millis),
            };
            *row = Row::new(next);
            row.live = live;
            save(rows);
        }
        true
    })
}

/// Sets what video `id` is at now, and a picture of it so far.
pub(super) fn say(id: &str, now: Option<Now>, still: Option<String>) {
    let new = with(|rows| {
        let row = rows
            .iter_mut()
            .find(|row| row.kept.id == id && row.kept.stage == Stage::Making)?;
        let new = row.live.now != now || row.live.still != still;
        new.then(|| {
            row.live.now = now;
            row.live.still = still;
        })
    });
    if new.is_some() {
        crate::videomaking::changed();
    }
}

/// The videos being made, and those begun at `since` or after that ended.
pub(super) fn all_since(since: i64) -> Vec<(Kept, Live)> {
    let ended = |row: &Row| match row.kept.stage {
        Stage::Making => Some(None),
        _ if row.kept.started < since => None,
        Stage::Failed => row.live.ended.map(Some),
        Stage::Ready => {
            let made = modified_ms(row.kept.path.as_deref()?)?;
            Some(row.live.ended.or(Some(made)))
        }
    };
    let shown = |row: &Row| {
        let ended = ended(row)?;
        let live = Live {
            ended,
            ..row.live.clone()
        };
        Some((row.kept.clone(), live))
    };
    let failed = |row: &Row| {
        let (kept, ended) = row.kept.failed()?;
        let live = Live {
            ended: Some(ended),
            ..Live::default()
        };
        (kept.started >= since).then_some((kept, live))
    };
    with(|rows| {
        rows.iter()
            .flat_map(|row| [shown(row), failed(row)])
            .flatten()
            .collect()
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

/// Takes video `id` out, or word of it once it didn't finish.
pub(super) fn remove(session: &AgentSession, id: &str) -> Option<Kept> {
    let key = session.key();
    with(|rows| {
        let said = |row: &Row| row.kept.unfinished.as_ref().is_some_and(|u| u.id == id);
        if let Some(row) = rows
            .iter_mut()
            .find(|row| row.kept.session == key && said(row))
        {
            row.kept.unfinished = None;
            save(rows);
            return None;
        }
        let at = rows
            .iter()
            .position(|row| row.kept.id == id && row.kept.session == key)?;
        let gone = take_out(rows, at);
        save(rows);
        Some(gone)
    })
}

pub(super) fn forget(id: &str) {
    with(|rows| {
        if let Some(at) = rows.iter().position(|row| row.kept.id == id) {
            take_out(rows, at);
            save(rows);
        }
    });
}

/// Puts back the finished video that a failed `id` took the place of, with word
/// of the failure. With that one's file gone too, the failure stays, to try
/// again from.
pub(super) fn fall_back(id: &str) {
    with(|rows| {
        let failed = rows
            .iter_mut()
            .find(|row| row.kept.id == id && row.kept.stage == Stage::Failed);
        let Some(row) = failed else {
            return;
        };
        if let Some(before) = made_from(&row.kept) {
            let unfinished = Some(Unfinished {
                id: row.kept.id.clone(),
                why: row.kept.why(),
                step: row.kept.step,
                started: row.kept.started,
                ended: row.live.ended.unwrap_or(row.kept.started),
            });
            *row = Row::new(Kept {
                unfinished,
                ..before
            });
            save(rows);
        }
    });
}

/// The finished video `kept` took the place of, unless its file is gone. A new
/// picture that was already in when the run ended keeps its quality's name.
fn made_from(kept: &Kept) -> Option<Kept> {
    let mut before = kept.before.as_deref()?.clone();
    let mp4 = before.path.as_deref()?;
    if !takes::bring_back(mp4) {
        return None;
    }
    if modified_ms(mp4).is_some_and(|at| at >= kept.started) {
        before.quality = kept.quality;
    }
    Some(before)
}

/// Takes a video out, leaving the finished one it took the place of there.
fn take_out(rows: &mut Vec<Row>, at: usize) -> Kept {
    let gone = rows.remove(at).kept;
    if let Some(before) = made_from(&gone) {
        rows.insert(at, Row::new(before));
    }
    gone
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
