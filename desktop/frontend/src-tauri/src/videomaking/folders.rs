//! The videos agents in lpm's terminals are making, from the folders explaincast
//! makes them in. Its progress file names the project and tab; a folder whose
//! file names none isn't lpm's to show, an answer's video included.
use super::chat::ChatVideo;
use super::progress_file::{Phase, Progress, FILE};
use super::{MakingVideo, Stage, RECENT_MS};
use crate::agent_conversation_media::Media;
use crate::answervideo::{quality, still, title, video};
use crate::recent_folders::{millis, modified_ms};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Between two runs the agent writes or fixes something. Once its turn is over,
/// or its tab closed, nothing more comes, but for a turn a finished run starts.
const IDLE_MS: i64 = 2 * 60 * 1000;
/// The same where nothing says what the agent is doing: in an automation.
const QUIET_MS: i64 = 15 * 60 * 1000;
/// A folder older than this when a run starts holds a video made before, not
/// this one's first steps.
const ONE_VIDEO_MS: i64 = 3 * 60 * 60 * 1000;
/// A run writes its file every second, so one this long without a word was killed,
/// and what has its pid now is another program.
#[cfg(any(not(target_os = "macos"), test))]
const DEAD_MS: i64 = 30 * 60 * 1000;
/// Where a video's earlier recordings go, each in its own folder.
const TAKES: &str = "_takes";

#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) enum Agent {
    Busy,
    Idle,
    Unknown,
}

/// Whether a run is at work in a folder of `root`, lpm's or not.
#[cfg(any(not(target_os = "macos"), test))]
pub(crate) fn is_any_running(root: &Path, now: i64) -> bool {
    std::fs::read_dir(root)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| modified_ms(&path.join(FILE)).is_some_and(|at| now - at < DEAD_MS))
        .filter_map(|path| Progress::read(&path))
        .any(|progress| progress.phase() == Phase::Running)
}

struct Folder {
    progress: Progress,
    title: String,
    quality: Option<String>,
    still: Option<String>,
    begun: i64,
    /// It was finished once, and is made again after a change.
    again: bool,
    /// How it ended, once it has.
    ended: Option<Ended>,
    /// When its last sign of life was, in ms since the epoch.
    heard: i64,
}

struct Ended {
    at: i64,
    made: Option<Media>,
}

/// By where they are.
#[derive(Default)]
pub(super) struct Folders(HashMap<PathBuf, Folder>);

/// The name of the folder in `root` that `path` is the progress file of.
pub(super) fn slug_of<'a>(root: &Path, path: &'a Path) -> Option<&'a str> {
    let dir = path.parent()?;
    let own = path.file_name()? == FILE && dir.parent()? == root;
    let slug = dir.file_name()?.to_str()?;
    (own && !slug.starts_with(['_', '.'])).then_some(slug)
}

impl Folders {
    /// Reads every folder of `root` whose progress file changed lately.
    pub(super) fn scan(&mut self, root: &Path, now: i64) {
        let entries = std::fs::read_dir(root).into_iter().flatten().flatten();
        for path in entries.map(|entry| entry.path()) {
            let file = path.join(FILE);
            let recent = modified_ms(&file).is_some_and(|at| now - at < RECENT_MS);
            if recent && slug_of(root, &file).is_some() {
                self.read(path);
            }
        }
    }

    /// Takes in what the folder at `path` says now.
    pub(super) fn read(&mut self, path: PathBuf) {
        let progress = Progress::read(&path).filter(|p| !p.project.is_empty());
        let Some(progress) = progress else {
            self.0.remove(&path);
            return;
        };
        let slug = path.file_name().unwrap_or_default().to_string_lossy();
        let folder = Folder {
            title: title(&path).unwrap_or_else(|| slug.into_owned()),
            quality: quality(&path),
            still: still(&path),
            begun: begun(&path, &progress),
            again: again(&path, &progress),
            ended: None,
            heard: progress.updated().unwrap_or_default(),
            progress,
        };
        self.0.insert(path, folder);
    }

    /// Works out which have ended, and lets go of the ones that need no showing
    /// any more. Whether any is still being made.
    pub(super) fn settle(&mut self, now: i64, agent: impl Fn(&Progress) -> Agent) -> bool {
        self.0
            .retain(|path, folder| path.is_dir() && settled(path, folder, now, &agent));
        self.0.values().any(|folder| folder.ended.is_none())
    }

    pub(super) fn list(&self) -> Vec<MakingVideo> {
        self.0
            .iter()
            .map(|(path, folder)| shown(path, folder))
            .collect()
    }

    /// The videos made from a tab that `is_in` says yes to, as its chat shows
    /// them. A finished one whose file is gone has nothing to show.
    pub(super) fn in_chat(&self, is_in: impl Fn(&str) -> bool) -> Vec<ChatVideo> {
        let mut videos: Vec<_> = self
            .0
            .iter()
            .filter(|(_, folder)| !folder.progress.tab.is_empty() && is_in(&folder.progress.tab))
            .map(|(path, folder)| in_chat(path, folder))
            .filter(|video| {
                let made = video.media.as_ref();
                made.is_none_or(|media| Path::new(&media.path).is_file())
            })
            .collect();
        videos.sort_by(|a, b| (a.started_at, &a.id).cmp(&(b.started_at, &b.id)));
        videos
    }
}

/// Whether the run at hand makes the video over again: there's one from before
/// it, which moves in with its own take once there's a newer one.
fn again(path: &Path, progress: &Progress) -> bool {
    if !progress.makes_video() || progress.phase() != Phase::Running {
        return false;
    }
    let (Some(started), Some(slug)) = (progress.started(), path.file_name()) else {
        return false;
    };
    let mut name = slug.to_os_string();
    name.push(".mp4");
    let before = |mp4: PathBuf| modified_ms(&mp4).is_some_and(|at| at < started);
    let takes = std::fs::read_dir(path.join(TAKES)).into_iter().flatten();
    before(path.join(&name)) || takes.flatten().any(|take| before(take.path().join(&name)))
}

/// When the video was begun, which is before the run at hand.
fn begun(path: &Path, progress: &Progress) -> i64 {
    let started = progress.started().unwrap_or_default();
    let made = std::fs::metadata(path).and_then(|m| m.created()).ok();
    made.and_then(millis)
        .filter(|at| (0..ONE_VIDEO_MS).contains(&(started - at)))
        .unwrap_or(started)
}

/// Whether it still needs showing, once its ending is worked out.
fn settled(path: &Path, folder: &mut Folder, now: i64, agent: impl Fn(&Progress) -> Agent) -> bool {
    if let Some(ended) = &folder.ended {
        return now - ended.at < RECENT_MS;
    }
    let phase = folder.progress.phase();
    if phase == Phase::Running {
        folder.heard = now;
        return true;
    }
    if phase == Phase::Done && folder.progress.makes_video() {
        folder.ended = video(path).map(|mp4| {
            let shown = mp4.to_string_lossy().into_owned();
            let mut made = crate::agent_conversation_media::video(&mp4, shown);
            made.poster = made.poster.or_else(|| folder.still.clone());
            Ended {
                at: folder.heard,
                made: Some(made),
            }
        });
        return folder.ended.is_some();
    }
    let quiet = match agent(&folder.progress) {
        Agent::Busy => {
            folder.heard = now;
            return true;
        }
        Agent::Idle => IDLE_MS,
        Agent::Unknown => QUIET_MS,
    };
    if now - folder.heard < quiet {
        return true;
    }
    folder.ended = matches!(phase, Phase::Failed | Phase::Cut).then_some(Ended {
        at: folder.heard,
        made: None,
    });
    folder.ended.is_some()
}

fn stage(folder: &Folder) -> (Stage, Option<&Media>) {
    match &folder.ended {
        None => (Stage::Making, None),
        Some(Ended { made: None, .. }) => (Stage::Failed, None),
        Some(Ended { made, .. }) => (Stage::Ready, made.as_ref()),
    }
}

fn in_chat(path: &Path, folder: &Folder) -> ChatVideo {
    let progress = &folder.progress;
    let step = progress.step();
    let (stage, made) = stage(folder);
    let mut now = progress.now(step).filter(|_| stage == Stage::Making);
    if let Some(now) = now.as_mut().filter(|_| folder.again) {
        now.label.push_str(" again");
    }
    ChatVideo {
        id: path.to_string_lossy().into_owned(),
        title: folder.title.clone(),
        stage,
        step,
        started_at: folder.begun,
        run_at: progress.started().unwrap_or(folder.begun),
        now,
        quality: folder.quality.clone(),
        still: folder.still.clone(),
        error: progress.why().filter(|_| stage == Stage::Failed),
        media: made.cloned(),
    }
}

fn shown(path: &Path, folder: &Folder) -> MakingVideo {
    let progress = &folder.progress;
    let step = progress.step();
    let (stage, made) = stage(folder);
    let making = stage == Stage::Making;
    MakingVideo {
        id: path.to_string_lossy().into_owned(),
        project: progress.project.clone(),
        title: folder.title.clone(),
        stage,
        step,
        started_at: folder.begun,
        ended_at: folder.ended.as_ref().map(|ended| ended.at),
        now: progress.now(step).filter(|_| making),
        still: folder.still.clone().filter(|_| making),
        path: made.map(|media| media.path.clone()),
        duration: made.and_then(|media| media.duration),
        error: progress.why().filter(|_| stage == Stage::Failed),
        terminal_id: Some(progress.tab.clone()).filter(|tab| !tab.is_empty()),
        answer: false,
    }
}

#[cfg(test)]
#[path = "folders_tests.rs"]
mod tests;
