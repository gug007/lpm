// How a fix loop ends: what it says, once, and to whom.
use super::runs::{loops, Run};
use super::EVENT;
use crate::ci_fix_loop_rules::{alert_text, describe, tells_end, Ended, FixLoop, Phase};
use crate::notifychannels::NotificationEvent;
use crate::pr_merge_watch::MergeWatch;
use crate::rt::AppHandle;
use crate::statusnotify::{notify, should_notify};
use serde_json::json;
use std::time::Instant;
use tauri::Emitter;

/// Ends the loop. `unmerged` is the merge that was waiting on it, given up with
/// it, so the one alert says that too.
pub(super) fn end(
    app: &AppHandle,
    run: Run,
    state: Phase,
    reason: Option<String>,
    unmerged: Option<MergeWatch>,
) -> FixLoop {
    let merges = (state == Phase::Passed)
        .then(|| crate::pr_merge_watch::pull_request_merge_watch(run.path.clone()))
        .flatten()
        .map(|watch| watch.number);
    let mut view = FixLoop {
        state,
        reason: match &unmerged {
            Some(watch) => reason.map(|r| not_merged(&r, &run.path, watch.number)),
            None => reason,
        },
        merges,
        ..run.view
    };
    describe(&mut view);
    let ended = Ended {
        view: view.clone(),
        at: Instant::now(),
        last: run.watched,
        path: run.path,
    };
    loops()
        .lock()
        .unwrap()
        .ended
        .insert(view.project.clone(), ended);
    if let Some(watch) = unmerged {
        crate::pr_merge_watch::tell_cancelled(app, watch);
    }
    announce(app, &view);
    if tells_end(&view) {
        let (title, body) = alert_text(&view);
        if should_notify(
            app,
            NotificationEvent::Ci,
            crate::projectnotify::About::Project(&view.project),
        ) {
            notify(app, &title, &body);
        }
        crate::remote::push_branch_ci_alert(app, &view.project, &view.branch, &title, &body);
    }
    view
}

/// `reason`, with the pull request that was going to merge after it.
fn not_merged(reason: &str, path: &str, number: u64) -> String {
    let mark = if crate::githost::gitlab(path).is_some() {
        '!'
    } else {
        '#'
    };
    format!("{reason} {mark}{number} wasn't merged.")
}

pub(super) fn announce(app: &AppHandle, view: &FixLoop) {
    let _ = app.emit(EVENT, view);
    crate::remote::broadcast_frame(
        app,
        json!({ "t": "ciFixLoop", "project": view.project, "ok": true, "loop": view }),
    );
}
