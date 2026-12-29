//! The videos a chat's own agent makes, as the chat shows them under the request
//! they're for, on this computer, a connected one and the phones.
use super::progress_file::Now;
use super::{Stage, FOLDERS};
use crate::agent_conversation_media::Media;
use crate::answervideo::Quality;
use crate::remote::RemoteHub;
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use crate::status::StatusStore;
use serde::Serialize;
use std::sync::Arc;
use tauri::Manager;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ChatVideo {
    /// The folder it's made in.
    pub(crate) id: String,
    pub(crate) title: String,
    pub(crate) stage: Stage,
    /// Which of its four steps it's on.
    pub(crate) step: usize,
    /// In ms since the epoch, as is `run_at`.
    pub(crate) started_at: i64,
    /// When its newest run began: what it's for was asked before that.
    pub(crate) run_at: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) now: Option<Now>,
    /// When it names one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) quality: Option<Quality>,
    /// A picture of it so far.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) still: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) error: Option<String>,
    /// The finished video.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) media: Option<Media>,
}

/// The videos made from the tab `session` is open in, oldest first.
pub(crate) fn of(app: &AppHandle, session: &AgentSession) -> Vec<ChatVideo> {
    let Some(hub) = app.try_state::<RemoteHub>() else {
        return Vec::new();
    };
    let status = app.state::<Arc<StatusStore>>();
    let is_in = |tab: &str| hub.agent_session(&status.current_pane(tab)).as_ref() == Some(session);
    FOLDERS.lock().unwrap().in_chat(is_in)
}
