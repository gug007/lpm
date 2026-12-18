//! "Continue on": move an agent tab's session to a paired computer, or take
//! one back from it. The work goes as git objects the other side is missing,
//! committed and uncommitted alike. A Claude conversation goes as its
//! transcript, and the tab resumes there; a Codex or OpenCode one goes as its
//! session memory (agent_handoff.rs), which a new tab there continues from.
//! The receiving side lands both (handoffland.rs).
//!
//! This computer drives both directions over the connection it opened: here it
//! pushes through the handoff verbs (handoffhost.rs), and handofftake.rs takes
//! a session back.
use crate::agent_handoff::HandoffMemory;
use crate::gitbringhost as packing;
use crate::gitbringrun::string_of;
use crate::handoffhost::{CHUNK_BYTES, MAX_PACK_BYTES, MAX_SESSION_BYTES};
use crate::handoffland::{self, Handed};
use crate::peerclient::PeerClientHub;
use crate::pty::PtyState;
use crate::rt::AppHandle;
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::Read;
use std::path::Path;
use std::time::Duration;
use tauri::{Emitter, Manager, State};
use tempfile::TempPath;

pub(crate) const QUICK_TIMEOUT: Duration = Duration::from_secs(30);
pub(crate) const CHUNK_TIMEOUT: Duration = Duration::from_secs(60);
// Packing or checking out a large repository is slow.
pub(crate) const WORK_TIMEOUT: Duration = Duration::from_secs(180);
const PROGRESS_EVENT: &str = "handoff-progress";

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Progress<'a> {
    terminal_id: &'a str,
    phase: &'a str,
    done: u64,
    total: u64,
}

/// What became of a session once its tab's terminal was stopped.
#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Moved {
    /// Why it didn't move. The tab resumes where it was.
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
    branch: String,
    /// A turn was cut short by the move, for the tab to carry on.
    carries_on: bool,
    /// Where a conversation that moved as session memory landed.
    #[serde(skip_serializing_if = "Option::is_none")]
    memory: Option<HandoffMemory>,
}

/// A Codex or OpenCode conversation, which moves as its session memory: what
/// the memory names it by, and why it moved.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ByMemory {
    pub(crate) provider: String,
    pub(crate) title: Option<String>,
    pub(crate) session: Option<String>,
    pub(crate) reason: Option<String>,
}

impl Moved {
    pub(crate) fn from(
        moved: Result<(String, Option<HandoffMemory>), String>,
        carries_on: bool,
    ) -> Self {
        match moved {
            Ok((branch, memory)) => Moved {
                branch,
                carries_on,
                memory,
                error: None,
            },
            Err(error) => Moved {
                error: Some(error),
                ..Default::default()
            },
        }
    }
}

/// One move with the paired computer `slug`, for the tab `terminal_id`.
pub(crate) struct Job<'a> {
    app: &'a AppHandle,
    pub(crate) hub: PeerClientHub,
    pub(crate) slug: &'a str,
    terminal_id: &'a str,
}

impl<'a> Job<'a> {
    pub(crate) fn new(
        app: &'a AppHandle,
        slug: &'a str,
        terminal_id: &'a str,
        session_id: &str,
    ) -> Result<Self, String> {
        if !crate::socketsrv::valid_session_id(session_id) {
            return Err("invalid session id".into());
        }
        let hub = app.state::<PeerClientHub>().inner().clone();
        hub.require_handoff(slug)?;
        Ok(Job {
            app,
            hub,
            slug,
            terminal_id,
        })
    }

    pub(crate) fn ask(&self, timeout: Duration, frame: Value) -> Result<Value, String> {
        self.hub.peer_request(self.slug, timeout, frame)
    }

    pub(crate) fn progress(&self, phase: &str, done: u64, total: u64) {
        let _ = self.app.emit(
            PROGRESS_EVENT,
            Progress {
                terminal_id: self.terminal_id,
                phase,
                done,
                total,
            },
        );
    }
}

pub(crate) fn local_repo(project: &str) -> Result<String, String> {
    let root = crate::gitbring::local_root(project)?;
    crate::gitworkstate::head_sha(&root)
        .map_err(|_| format!("{project} isn't a Git repository with a commit yet"))?;
    Ok(root)
}

/// What a session takes with it: a Claude transcript, or the memory doc a
/// Codex or OpenCode conversation was written to.
enum Carried {
    Transcript(std::path::PathBuf),
    Memory(Value),
}

/// Move an agent tab's session to the paired computer `slug`, into its
/// project at `target_root`: a Claude one when `by_memory` is absent. An error
/// means nothing was touched; once the tab's terminal is stopped the outcome
/// comes back as `Moved`.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub fn handoff_send(
    app: AppHandle,
    state: State<'_, PtyState>,
    project_name: String,
    terminal_id: String,
    session_id: String,
    slug: String,
    target_root: String,
    by_memory: Option<ByMemory>,
) -> Result<Moved, String> {
    let job = Job::new(&app, &slug, &terminal_id, &session_id)?;
    let target_root = crate::gitbring::unmark(target_root.trim());
    let root = local_repo(&project_name)?;
    let carried = match &by_memory {
        None => Carried::Transcript(
            crate::claude_dirs::find_transcript(&root, &session_id)
                .ok_or("there is no saved conversation yet. Send this tab a message, then move it")?
                .1,
        ),
        Some(m) => {
            job.hub.require_handoff_memory(&slug)?;
            Carried::Memory(crate::agent_handoff::write_to_send(
                &project_name,
                &m.provider,
                &session_id,
                m.title.clone(),
                m.session.clone(),
                m.reason.as_deref(),
            )?)
        }
    };
    let opened = job.ask(
        QUICK_TIMEOUT,
        json!({ "t": "handoffOpen", "cwd": target_root }),
    )?;
    let id = string_of(&opened, "id");

    job.progress("stopping", 0, 0);
    let transcript = match &carried {
        Carried::Transcript(path) => Some(path.as_path()),
        Carried::Memory(_) => None,
    };
    let carries_on =
        crate::claude_session_move::interrupt_turn(&app, &project_name, &terminal_id, transcript);
    crate::pty::stop_terminal_and_wait(&app, &state, &terminal_id);

    let sent = send(&job, &root, &carried, &session_id, &id, &opened);
    if sent.is_err() {
        let _ = job.ask(QUICK_TIMEOUT, json!({ "t": "handoffClose", "id": id }));
    }
    Ok(Moved::from(sent, carries_on))
}

fn send(
    job: &Job,
    root: &str,
    carried: &Carried,
    session_id: &str,
    id: &str,
    opened: &Value,
) -> Result<(String, Option<HandoffMemory>), String> {
    job.progress("packing", 0, 0);
    // Read now that nothing here is writing to the folder.
    let head = crate::gitworkstate::head_sha(root)?;
    let snapshot = packing::snapshot(root, &head)?.sha;
    let branch = packing::branch_of(root);
    let handed = Handed {
        head: &head,
        snapshot: snapshot.as_deref(),
        branch: branch.as_deref(),
    };
    let haves = packing::filter_haves(root, opened.get("have"));
    let pack = TempPath::try_from_path(packing::pack(root, handed.target(), &haves)?)
        .map_err(|e| e.to_string())?;
    upload(job, id, "pack", &pack, MAX_PACK_BYTES)?;
    if let Carried::Transcript(transcript) = carried {
        upload(job, id, "session", transcript, MAX_SESSION_BYTES)?;
    }
    drop(pack);

    job.progress("landing", 0, 0);
    let mut land = json!({
        "t": "handoffLand",
        "id": id,
        "head": handed.head,
        "snapshot": handed.snapshot,
        "branch": handed.branch,
        "sessionId": session_id,
    });
    if let Carried::Memory(memory) = carried {
        land["memory"] = memory.clone();
    }
    let landed = job.ask(WORK_TIMEOUT, land)?;
    // What stays in this folder is what was sent, so taking the session back
    // may replace it.
    let _ = handoffland::anchor(root, handed.target());
    let memory = match carried {
        Carried::Memory(_) => Some(
            serde_json::from_value(landed["memory"].clone())
                .map_err(|_| format!("the other {} didn't keep the memory", crate::sys::MACHINE))?,
        ),
        Carried::Transcript(_) => None,
    };
    Ok((string_of(&landed, "branch"), memory))
}

fn upload(job: &Job, id: &str, part: &str, path: &Path, cap: u64) -> Result<(), String> {
    each_piece(path, cap, |b64, done, total| {
        job.ask(
            CHUNK_TIMEOUT,
            json!({ "t": "handoffPut", "id": id, "part": part, "b64": b64 }),
        )?;
        job.progress("sending", done, total);
        Ok(())
    })
}

/// Hand `send` the file at `path` a piece at a time, as
/// `(the piece in base64, bytes so far with it, bytes in all)`.
pub(crate) fn each_piece(
    path: &Path,
    cap: u64,
    mut send: impl FnMut(String, u64, u64) -> Result<(), String>,
) -> Result<(), String> {
    let mut file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let total = file.metadata().map(|m| m.len()).unwrap_or(0);
    if total > cap {
        return Err(format!(
            "that is too large to move ({} MB)",
            total / (1024 * 1024)
        ));
    }
    let mut buf = vec![0u8; CHUNK_BYTES as usize];
    let mut done = 0u64;
    loop {
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            return Ok(());
        }
        done += n as u64;
        send(B64.encode(&buf[..n]), done, total)?;
    }
}
