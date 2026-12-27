//! What the composer's Video button needs before its first video: the explaincast
//! skill and the tools that skill records with. Checked as a whole, installed
//! one part at a time so the setup window can show each part's turn. On a Mac
//! the tools come from Homebrew and Apple (mac.rs); on Linux and Windows the
//! skill brings its own (own_tools.rs).
mod download;
mod skill;

#[cfg(target_os = "macos")]
mod mac;
#[cfg(target_os = "macos")]
use mac as tools;

// Tested on a Mac too, which uses neither.
#[cfg(any(not(target_os = "macos"), test))]
#[cfg_attr(target_os = "macos", allow(dead_code))]
mod node;
#[cfg(any(not(target_os = "macos"), test))]
#[cfg_attr(target_os = "macos", allow(dead_code))]
mod own_tools;
#[cfg(not(target_os = "macos"))]
use own_tools as tools;

#[cfg(windows)]
pub(crate) use node::keep_own_first as keep_own_node_first;
pub(crate) use skill::{download_skill, own_copy, skill_lib, staging_beside, takes_quality, SKILL};

use serde::Serialize;
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VideoSetupPart {
    pub id: &'static str,
    pub ready: bool,
    /// Missing, and lpm can't install it until Homebrew is there.
    pub needs_homebrew: bool,
    /// The agent CLI still without a part another agent CLI already has.
    pub share_with: Option<&'static str>,
    /// There, but from before videos had a quality to pick.
    pub no_quality: bool,
}

impl VideoSetupPart {
    fn new(id: &'static str, ready: bool) -> Self {
        Self {
            id,
            ready,
            needs_homebrew: false,
            share_with: None,
            no_quality: false,
        }
    }
}

/// This host is asked for `video_setup_install` by a paired computer, and waits
/// long enough for it. An older one gives up on it after 30 seconds.
pub(crate) const FEATURE: &str = "videoSetup";
/// The longest one part takes: a slow download, or an installer's own window that
/// waits for the person.
pub(crate) const LONGEST_INSTALL: Duration = Duration::from_secs(60 * 60);

const NEEDS_NODE: &str = "Needs Node.js first";

fn check() -> Vec<VideoSetupPart> {
    let mut parts = vec![skill::part()];
    parts.extend(tools::check());
    parts
}

fn install(part: &str) -> Result<(), String> {
    match part {
        "skill" => skill::install(),
        tool => tools::install(tool),
    }
}

/// Whether a video can be made here now.
pub(crate) fn is_set_up() -> bool {
    check().iter().all(|part| part.ready)
}

#[tauri::command]
pub async fn video_setup_check() -> Result<Vec<VideoSetupPart>, String> {
    tauri::async_runtime::spawn_blocking(check)
        .await
        .map_err(|e| e.to_string())
}

// An install can wait minutes on a download or on an installer's own window, so
// it holds a blocking thread rather than one of the async runtime's workers.
#[tauri::command]
pub async fn video_setup_install(part: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || install(&part))
        .await
        .map_err(|e| e.to_string())?
}

/// The ffmpeg to run: the one on PATH, else the one the skill keeps for itself.
pub(crate) fn ffmpeg() -> PathBuf {
    crate::sys::find_on_path("ffmpeg").unwrap_or_else(|| {
        crate::explaincast_dirs::cache()
            .unwrap_or_default()
            .join("bin")
            .join(format!("ffmpeg{}", std::env::consts::EXE_SUFFIX))
    })
}

/// Runs `cmd` to its end; its last words are the error.
fn run(cmd: &mut Command) -> Result<(), String> {
    let out = cmd.output().map_err(|e| e.to_string())?;
    if out.status.success() {
        return Ok(());
    }
    let text = if out.stderr.is_empty() {
        &out.stdout
    } else {
        &out.stderr
    };
    Err(crate::config::trim_tail(text, 300))
}
