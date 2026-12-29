//! "Explain in a video" under a reply: an agent of its own makes a narrated
//! video of that one answer in the background, and the chat shows how far it
//! is, then the video. The conversation's frames carry the list
//! (agent_conversation_feed.rs).
mod ask;
mod kept;
mod listed;
mod progress;
mod quality;
mod run;
mod store;
mod takes;
mod tell;

pub(crate) use listed::listed;
pub(crate) use progress::{still, title, video};
pub(crate) use quality::Quality;
pub use store::AnswerVideo;
pub(crate) use takes::shelved;
pub(crate) use tell::{from_peer, DONE_EVENT};

use crate::agent_session_titles::validate_project_name;
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use ask::Depth;
use store::{Kept, Stage};

/// The phone may send `answerVideo`, `answerVideoRemake` and `answerVideoRemove`,
/// and hears `videos` with the conversation.
pub(crate) const FEATURE: &str = "answerVideos";

const NOT_THERE: &str = "This isn't in the conversation any more.";
const TOO_OLD: &str = "Update the explaincast skill to pick a video's quality.";
const NO_SOURCE: &str =
    "What this video was made from is gone, so it can't be made again as it is.";

/// What a new video starts with on this computer, for a phone to offer. None
/// where its explaincast can't be asked for one.
pub(crate) fn usual_quality() -> Option<&'static str> {
    crate::video_setup::takes_quality().then(|| Quality::usual().id())
}

/// Why no video can be made of this chat's answers, when none can.
pub(crate) fn off(project: &str, session: &AgentSession) -> Option<&'static str> {
    if !matches!(session.provider.as_str(), "claude" | "codex") {
        return Some("Videos need Claude Code or Codex");
    }
    let info = crate::config::spawn_info(project).ok()?;
    off_in(&info.root, info.is_remote)
}

/// Why none can be made for a project in `root`: its agents don't run on this
/// computer itself, where explaincast and its tools are.
fn off_in(root: &str, is_remote: bool) -> Option<&'static str> {
    if is_remote {
        Some("Videos can't be made for a project on a server")
    } else if crate::wsl::parse(root).is_some() {
        Some("Videos can't be made for a WSL project")
    } else {
        None
    }
}

pub(crate) fn of(session: &AgentSession) -> Vec<AnswerVideo> {
    store::of(session)
}

pub(crate) fn resume(app: &AppHandle) {
    run::resume(app);
}

/// The project's folder, once a video of this chat's answers can be made.
fn ready(project: &str, session: &AgentSession) -> Result<String, String> {
    validate_project_name(project)?;
    if let Some(reason) = off(project, session) {
        return Err(reason.into());
    }
    if !crate::video_setup::is_set_up() {
        return Err(format!(
            "Videos aren't set up on that {MACHINE} yet. Click Explain in a video under an answer there first."
        ));
    }
    Ok(crate::config::spawn_info(project)?.root)
}

/// Starts a video of answer `item`, in place of the last one made of it, which
/// is back if this one is stopped or fails.
/// `device` is the phone that asked. Without a `quality` it's the usual one.
pub(crate) fn start(
    app: &AppHandle,
    project: &str,
    session: &AgentSession,
    item: &str,
    depth: &str,
    quality: Option<&str>,
    device: Option<String>,
) -> Result<Vec<AnswerVideo>, String> {
    let root = ready(project, session)?;
    let talk =
        crate::agent_conversation_feed::whole(project, session, |items| ask::talk(items, item))?
            .ok_or(NOT_THERE)?;
    let kept = Kept {
        id: uuid::Uuid::new_v4().to_string(),
        session: session.key(),
        project: project.to_string(),
        item: item.to_string(),
        depth: Depth::of(depth),
        quality: Quality::asked(quality),
        stage: Stage::Making,
        step: 0,
        started: crate::status::now_millis(),
        run: None,
        folder: None,
        path: None,
        title: None,
        error: None,
        device,
        before: None,
        unfinished: None,
    };
    crate::gallery::note_video_request(
        project.to_string(),
        session.provider.clone(),
        talk.question.clone(),
    );
    let prompt = ask::prompt(
        &session.provider,
        &talk,
        kept.depth,
        kept.quality,
        &root,
        &run::videos()?,
    );
    run::start(app, kept, &prompt, &root)?;
    Ok(store::of(session))
}

/// Makes finished video `id` again at another quality, with the script and the
/// voice it has. It takes the video's place under the answer once it's done.
pub(crate) fn remake(
    app: &AppHandle,
    project: &str,
    session: &AgentSession,
    id: &str,
    quality: &str,
    device: Option<String>,
) -> Result<Vec<AnswerVideo>, String> {
    let root = ready(project, session)?;
    let quality = Quality::of(quality).ok_or("Pick Low, Normal or High quality.")?;
    if !crate::video_setup::takes_quality() {
        return Err(TOO_OLD.into());
    }
    let video = store::get(id)
        .filter(|kept| kept.session == session.key() && kept.stage == Stage::Ready)
        .ok_or(NOT_THERE)?;
    let folder = video
        .path
        .as_deref()
        .and_then(std::path::Path::parent)
        .filter(|folder| {
            ["video.json", "beats.js"]
                .iter()
                .all(|f| folder.join(f).is_file())
        })
        .ok_or(NO_SOURCE)?
        .to_path_buf();
    let prompt = ask::remake_prompt(&session.provider, &folder, quality);
    let kept = Kept {
        id: uuid::Uuid::new_v4().to_string(),
        project: project.to_string(),
        quality,
        stage: Stage::Making,
        step: progress::STEPS.len() - 1,
        started: crate::status::now_millis(),
        run: None,
        folder: Some(folder),
        path: None,
        error: None,
        device,
        unfinished: None,
        ..video
    };
    run::start(app, kept, &prompt, &root)?;
    Ok(store::of(session))
}

/// Stops a video being made, takes a finished one off its answer, or dismisses
/// word of one that didn't finish. The finished file stays, in the Gallery, and
/// one being made again goes back to what it was.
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
    quality: Option<String>,
) -> Result<Vec<AnswerVideo>, String> {
    let session = AgentSession {
        provider,
        session_id,
    };
    start(
        &app,
        &project_name,
        &session,
        &item,
        &depth,
        quality.as_deref(),
        None,
    )
}

#[tauri::command(async)]
pub fn answer_video_remake(
    app: AppHandle,
    project_name: String,
    provider: String,
    session_id: String,
    id: String,
    quality: String,
) -> Result<Vec<AnswerVideo>, String> {
    let session = AgentSession {
        provider,
        session_id,
    };
    remake(&app, &project_name, &session, &id, &quality, None)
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_video_needs_a_project_on_this_computer_itself() {
        assert_eq!(off_in("/Users/dana/app", false), None);
        assert_eq!(off_in(r"C:\Users\dana\app", false), None);
        assert!(off_in("/home/dana/app", true).unwrap().contains("server"));
        let wsl = r"\\wsl.localhost\Ubuntu\home\dana\app";
        assert!(off_in(wsl, false).unwrap().contains("WSL"));
    }
}
