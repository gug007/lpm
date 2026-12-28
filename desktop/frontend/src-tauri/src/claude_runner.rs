//! Whether the Claude that sent an agent off is still there to hear from it. A
//! running Claude keeps `sessions/<pid>.json` in its config folder, naming its
//! session and when it started, and takes it away as it exits; one that was
//! killed, or went with the computer, leaves it.
use crate::agent_conversation_subagent::LOOK_AGAIN;
use crate::osproc;
use serde::Deserialize;
use std::fs;
use std::path::Path;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Claude {
    pid: u32,
    session_id: String,
    started_at: u64,
}

impl Claude {
    fn started(&self) -> SystemTime {
        UNIX_EPOCH + Duration::from_millis(self.started_at)
    }
}

/// The Claudes seen running one session.
#[derive(Default)]
pub(crate) struct Runner {
    seen: bool,
    running: Vec<Claude>,
    looked: Option<Instant>,
}

impl Runner {
    /// Whether an agent that last wrote at `wrote` was left behind: the Claude
    /// that sent it is gone, or another has taken the session up since. False
    /// while nothing says so.
    pub(crate) fn left(&mut self, transcript: &Path, wrote: Option<SystemTime>) -> bool {
        self.look(transcript);
        let Some(wrote) = wrote.filter(|_| self.seen) else {
            return false;
        };
        self.running.iter().all(|claude| claude.started() > wrote)
    }

    fn look(&mut self, transcript: &Path) {
        if self.looked.is_some_and(|at| at.elapsed() < LOOK_AGAIN) {
            return;
        }
        self.looked = Some(Instant::now());
        self.running.retain(|claude| osproc::is_alive(claude.pid));
        if !self.running.is_empty() {
            return;
        }
        self.running = of(transcript);
        self.seen |= !self.running.is_empty();
        self.running.retain(|claude| osproc::is_alive(claude.pid));
    }
}

/// The Claudes that say they run the session of `transcript`, which is
/// <config folder>/projects/<project>/<session>.jsonl.
fn of(transcript: &Path) -> Vec<Claude> {
    let session = transcript.file_stem().and_then(|name| name.to_str());
    let folder = transcript.ancestors().nth(3).map(|at| at.join("sessions"));
    let (Some(session), Some(Ok(files))) = (session, folder.map(fs::read_dir)) else {
        return Vec::new();
    };
    files
        .flatten()
        .map(|file| file.path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
        .filter_map(|path| serde_json::from_slice(&fs::read(path).ok()?).ok())
        .filter(|claude: &Claude| claude.session_id == session)
        .collect()
}

#[cfg(test)]
#[path = "claude_runner_tests.rs"]
mod tests;
