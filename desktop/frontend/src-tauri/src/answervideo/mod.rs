//! "Explain in a video" under a reply: an agent of its own makes a narrated
//! video of that one answer in the background, and the chat shows how far it
//! is, then the video. The conversation's frames carry the list
//! (agent_conversation_feed.rs).
mod ask;
mod progress;
mod run;
mod store;
mod tell;

pub use store::AnswerVideo;
pub(crate) use tell::{from_peer, DONE_EVENT};

use crate::agent_session_titles::validate_project_name;
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use ask::Depth;
use store::{Kept, Stage};

/// The phone may send `answerVideo` and `answerVideoRemove`, and hears `videos`
/// with the conversation.
pub(crate) const FEATURE: &str = "answerVideos";

const NOT_SET_UP: &str =
    "Videos aren't set up on that Mac yet. Click Explain in a video under an answer there first.";
const NOT_THERE: &str = "This isn't in the conversation any more.";

/// Why no video can be made of this chat's answers, when none can.
pub(crate) fn off(project: &str, session: &AgentSession) -> Option<&'static str> {
    if !cfg!(target_os = "macos") {
        return Some(crate::video_setup::NOT_MAC);
    }
    if !matches!(session.provider.as_str(), "claude" | "codex") {
        return Some("Videos need Claude Code or Codex");
    }
    let remote = crate::config::spawn_info(project).is_ok_and(|info| info.is_remote);
    remote.then_some("Videos can't be made for a project on a server")
}

pub(crate) fn of(session: &AgentSession) -> Vec<AnswerVideo> {
    store::of(session)
}

pub(crate) fn resume(app: &AppHandle) {
    run::resume(app);
}

/// Starts a video of answer `item`, in place of the last one made of it.
/// `device` is the phone that asked.
pub(crate) fn start(
    app: &AppHandle,
    project: &str,
    session: &AgentSession,
    item: &str,
    depth: &str,
    device: Option<String>,
) -> Result<Vec<AnswerVideo>, String> {
    validate_project_name(project)?;
    if let Some(reason) = off(project, session) {
        return Err(reason.into());
    }
    if !crate::video_setup::is_set_up() {
        return Err(NOT_SET_UP.into());
    }
    let root = crate::config::spawn_info(project)?.root;
    let talk =
        crate::agent_conversation_feed::whole(project, session, |items| ask::talk(items, item))?
            .ok_or(NOT_THERE)?;
    let kept = Kept {
        id: uuid::Uuid::new_v4().to_string(),
        session: store::key(session),
        project: project.to_string(),
        item: item.to_string(),
        depth: Depth::of(depth),
        stage: Stage::Making,
        step: 0,
        started: crate::status::now_millis(),
        run: None,
        folder: None,
        path: None,
        title: None,
        error: None,
        device,
    };
    crate::gallery::note_video_request(
        project.to_string(),
        session.provider.clone(),
        talk.question.clone(),
    );
    run::start(app, kept, &talk, &root)?;
    Ok(store::of(session))
}

/// Stops a video being made, or takes a finished one off its answer. The
/// finished file stays, in the Gallery.
pub(crate) fn remove(session: &AgentSession, id: &str) -> Vec<AnswerVideo> {
    if let Some(run) = store::remove(session, id).and_then(|gone| gone.run) {
        if run::is_running(&run) {
            run::end(run.pid);
        }
    }
    store::of(session)
}

#[tauri::command(async)]
pub fn answer_video_start(
    app: AppHandle,
    project_name: String,
    provider: String,
    session_id: String,
    item: String,
    depth: String,
) -> Result<Vec<AnswerVideo>, String> {
    let session = AgentSession {
        provider,
        session_id,
    };
    start(&app, &project_name, &session, &item, &depth, None)
}

/// Named with the project, so a connected computer's video is stopped where it is.
#[tauri::command(async)]
pub fn answer_video_remove(
    project_name: String,
    provider: String,
    session_id: String,
    id: String,
) -> Vec<AnswerVideo> {
    let _ = project_name;
    let session = AgentSession {
        provider,
        session_id,
    };
    remove(&session, &id)
}
