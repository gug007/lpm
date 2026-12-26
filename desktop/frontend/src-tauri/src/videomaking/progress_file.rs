//! `progress.json`, which explaincast keeps in a video's folder while it works:
//! what it's doing, how far that is, and when the video will be ready. An older
//! explaincast writes none.
use crate::action_exec::first_line_within;
use crate::agentapprove::capitalized;
use crate::detect::node::read_json;
use serde::{Deserialize, Serialize};
use std::path::Path;

pub(super) const FILE: &str = "progress.json";
/// The file's clock and the run's own start can differ a little.
const SLACK_MS: i64 = 2000;
const LABEL_CHARS: usize = 60;
const ERROR_CHARS: usize = 160;

#[derive(Debug, Clone, PartialEq, Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub(crate) struct Progress {
    /// "script", "voice", "dry run" or "video".
    run: String,
    state: String,
    label: String,
    percent: f64,
    seconds_left: Option<f64>,
    started_at: String,
    updated_at: String,
    pid: Option<u32>,
    error: Option<String>,
    /// The lpm project and tab it was started from, when it was.
    pub(crate) project: String,
    pub(crate) tab: String,
}

/// What a video being made is at, for the line under its steps.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Now {
    pub(crate) label: String,
    /// How far its step is, 100 once that is done.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) percent: Option<u8>,
    /// When the video will be ready, in ms since the epoch.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) ends_at: Option<i64>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) enum Phase {
    /// The agent is writing its script; nothing has run yet.
    Script,
    Running,
    Done,
    Failed,
    /// Stopped on purpose.
    Stopped,
    /// Its process went away without a word.
    Cut,
}

impl Progress {
    pub(crate) fn read(folder: &Path) -> Option<Self> {
        let progress: Self = serde_json::from_value(read_json(&folder.join(FILE))?).ok()?;
        progress.started().map(|_| progress)
    }

    /// The one of a run begun at `since` or after.
    pub(crate) fn of_run(folder: &Path, since: i64) -> Option<Self> {
        Self::read(folder).filter(|p| p.started().is_some_and(|at| at >= since - SLACK_MS))
    }

    pub(crate) fn started(&self) -> Option<i64> {
        millis(&self.started_at)
    }

    pub(crate) fn updated(&self) -> Option<i64> {
        millis(&self.updated_at)
    }

    pub(crate) fn phase(&self) -> Phase {
        match self.state.as_str() {
            _ if self.run == "script" => Phase::Script,
            "done" => Phase::Done,
            "failed" => Phase::Failed,
            "stopped" => Phase::Stopped,
            _ if self.pid.is_some_and(crate::osproc::is_alive) => Phase::Running,
            _ => Phase::Cut,
        }
    }

    pub(crate) fn makes_video(&self) -> bool {
        self.run == "video"
    }

    /// Which of the four steps of a video this is.
    pub(crate) fn step(&self) -> usize {
        match self.run.as_str() {
            "script" => 0,
            "voice" if self.phase() != Phase::Done => 1,
            "voice" | "dry run" => 2,
            _ => 3,
        }
    }

    /// What to say of a video that has got to `step`. One that goes back over an
    /// earlier step has no share of this one to give.
    pub(crate) fn now(&self, step: usize) -> Option<Now> {
        let says = |label: &str, percent: Option<u8>| {
            Some(Now {
                label: label.into(),
                percent: percent.filter(|_| self.step() >= step),
                ends_at: None,
            })
        };
        match (self.phase(), self.run.as_str()) {
            (Phase::Running, _) => {
                let mut now = says(&sentence(&self.label), Some(self.percent()))?;
                if self.makes_video() {
                    now.ends_at = self
                        .updated()
                        .zip(self.seconds_left)
                        .map(|(at, left)| at + (left.max(0.0) * 1000.0) as i64);
                }
                Some(now)
            }
            (Phase::Done, "video") => says("Checking the video", Some(100)),
            (Phase::Done, "dry run") => says("Checking the scenes", Some(100)),
            (Phase::Failed | Phase::Stopped | Phase::Cut, "dry run") => {
                says("Fixing the scenes", None)
            }
            _ => None,
        }
    }

    fn percent(&self) -> u8 {
        self.percent.clamp(0.0, 99.0) as u8
    }

    /// Why it came to nothing, as far as its own run says.
    pub(crate) fn why(&self) -> Option<String> {
        match self.phase() {
            Phase::Failed => self
                .error
                .as_deref()
                .and_then(|text| first_line_within(text, ERROR_CHARS))
                .or_else(|| self.stopped_at()),
            Phase::Stopped | Phase::Cut => self.stopped_at(),
            Phase::Script | Phase::Running | Phase::Done => None,
        }
    }

    fn stopped_at(&self) -> Option<String> {
        let label = first_line_within(&self.label, LABEL_CHARS)?;
        Some(format!("It stopped while {label}, at {}%", self.percent()))
    }
}

fn millis(at: &str) -> Option<i64> {
    let at = chrono::DateTime::parse_from_rfc3339(at).ok()?;
    Some(at.timestamp_millis())
}

fn sentence(label: &str) -> String {
    match first_line_within(label, LABEL_CHARS) {
        Some(label) => capitalized(&label),
        None => "Making the video".into(),
    }
}

#[cfg(test)]
#[path = "progress_file_tests.rs"]
mod tests;
