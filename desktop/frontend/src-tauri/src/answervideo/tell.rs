//! Says a video is ready, or didn't finish: a toast in lpm, a banner while it's
//! in the background, and the phones that hear when an agent is done. A
//! connected computer's is told here too.
use super::progress::STEPS;
use super::store::{self, Kept, Stage};
use crate::notifychannels::NotificationEvent;
use crate::projectnotify::About;
use crate::remote::answer_video::{self as phones, News};
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use tauri::Emitter;

pub(crate) const DONE_EVENT: &str = "answer-video-done";
/// The same from a connected computer, with its `slug`.
const PEER_DONE_EVENT: &str = "peer-answer-video-done";

pub(super) fn done(app: &AppHandle, video: &Kept) {
    let ready = video.stage == Stage::Ready;
    let (provider, session_id) = video.session.split_once('/').unwrap_or_default();
    let session = AgentSession {
        provider: provider.to_string(),
        session_id: session_id.to_string(),
    };
    let terminal = phones::terminal_of(app, &session);
    let body = said(video, store::length(&video.id));
    let _ = app.emit(
        DONE_EVENT,
        json!({
            "id": video.id,
            "project": video.project,
            "terminalId": terminal,
            "ready": ready,
            "body": body,
        }),
    );
    banner(app, &video.project, ready, &body);
    phones::tell(
        app,
        &News {
            id: &video.id,
            project: &video.project,
            device: video.device.as_deref(),
            terminal: terminal.as_deref(),
            ready,
            title: title(ready),
            body: &body,
        },
    );
}

pub(crate) fn from_peer(app: &AppHandle, slug: &str, payload: &Value) {
    let text = |key: &str| payload.get(key).and_then(Value::as_str);
    let (Some(project), Some(ready)) = (
        text("project"),
        payload.get("ready").and_then(Value::as_bool),
    ) else {
        return;
    };
    let mut forwarded = payload.clone();
    forwarded["slug"] = json!(slug);
    let _ = app.emit(PEER_DONE_EVENT, forwarded);
    let project = crate::projectnotify::peer_name(slug, project);
    banner(app, &project, ready, text("body").unwrap_or_default());
}

fn banner(app: &AppHandle, project: &str, ready: bool, body: &str) {
    let event = if ready {
        NotificationEvent::AgentDone
    } else {
        NotificationEvent::AgentError
    };
    if crate::statusnotify::should_notify(app, event, About::Project(project)) {
        crate::statusnotify::notify(app, title(ready), body);
    }
}

fn title(ready: bool) -> &'static str {
    if ready {
        "Your video is ready"
    } else {
        "The video didn't finish"
    }
}

fn said(video: &Kept, length: Option<f64>) -> String {
    if video.stage != Stage::Ready {
        return video.error.clone().unwrap_or_else(|| {
            format!(
                "It stopped while {}",
                STEPS[video.step.min(STEPS.len() - 1)]
            )
        });
    }
    let length = length.map(|secs| {
        let secs = secs.round() as u64;
        format!("{}:{:02}", secs / 60, secs % 60)
    });
    let parts = [video.title.clone(), length];
    parts.into_iter().flatten().collect::<Vec<_>>().join(" · ")
}
