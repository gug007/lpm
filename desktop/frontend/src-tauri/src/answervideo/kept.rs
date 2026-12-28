//! What answer-videos.json keeps of each video.
use super::ask::Depth;
use super::progress::STEPS;
use super::quality::Quality;
use super::store::Stage;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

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
    #[serde(default)]
    pub(super) quality: Quality,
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
    /// The finished video this one takes the place of, back in it if this one is
    /// stopped or fails.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) before: Option<Box<Kept>>,
    /// The last one that was to take this one's place, until it's dismissed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) unfinished: Option<Unfinished>,
}

/// A video that didn't finish in a finished one's place, said under that one.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub(super) struct Unfinished {
    /// Its own, which dismissing it names.
    pub(super) id: String,
    pub(super) why: String,
    #[serde(default)]
    pub(super) step: usize,
    /// In ms since the epoch, as is `ended`.
    #[serde(default)]
    pub(super) started: i64,
    #[serde(default)]
    pub(super) ended: i64,
}

impl Kept {
    /// The one that didn't finish in this one's place, as a video of its own.
    pub(super) fn failed(&self) -> Option<(Kept, i64)> {
        let u = self.unfinished.clone()?;
        let failed = Kept {
            id: u.id,
            stage: Stage::Failed,
            step: u.step,
            started: u.started,
            error: Some(u.why),
            folder: None,
            path: None,
            unfinished: None,
            ..self.clone()
        };
        Some((failed, u.ended))
    }

    /// Why it didn't finish, or else where it got to.
    pub(super) fn why(&self) -> String {
        self.error.clone().unwrap_or_else(|| {
            format!("It stopped while {}", STEPS[self.step.min(STEPS.len() - 1)])
        })
    }
}
