//! Answers' videos in the list of the ones being made (videomaking).
use super::progress;
use super::store::{self, Stage};
use crate::remote_answers::AgentSession;
use crate::rt::AppHandle;
use crate::videomaking::MakingVideo;

const TITLE: &str = "A video of an answer";

/// The videos being made, and the ones that ended since `since`.
pub(crate) fn listed(app: &AppHandle, since: i64) -> Vec<MakingVideo> {
    store::all_since(since)
        .into_iter()
        .map(|(kept, live)| {
            let session = AgentSession::of_key(&kept.session);
            let making = kept.stage == Stage::Making;
            let folder = kept.folder.as_deref().filter(|_| making);
            MakingVideo {
                terminal_id: session
                    .and_then(|s| crate::remote::answer_video::terminal_of(app, &s)),
                title: kept
                    .title
                    .clone()
                    .or_else(|| progress::title(kept.folder.as_deref()?))
                    .unwrap_or_else(|| TITLE.into()),
                still: folder.and_then(progress::still),
                duration: (kept.stage == Stage::Ready)
                    .then(|| store::length(&kept.id))
                    .flatten(),
                stage: kept.stage,
                step: kept.step,
                started_at: kept.started,
                ended_at: live.ended,
                now: live.now,
                path: kept.path.map(|path| path.to_string_lossy().into_owned()),
                error: kept.error,
                answer: true,
                id: kept.id,
                project: kept.project,
            }
        })
        .collect()
}
