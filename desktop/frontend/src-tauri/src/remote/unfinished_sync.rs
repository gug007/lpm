//! A synced copy whose first sync isn't through, marked on the phone's project
//! list as the desktop's bar above it does (UnfinishedCopyBar.tsx): without the
//! mark it looks like a whole project there.
use super::{broadcast, has_clients, RemoteHub};
use crate::agentapprove::capitalized;
use crate::gitfollow::availability_note;
use crate::gitfollowstore::{self, Follow};
use crate::peerclient::{
    PeerClientHub, PEER_DISCONNECTED, PEER_NOT_CONNECTED, PEER_REQUEST_TIMED_OUT, PEER_UNKNOWN,
};
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{Listener, Manager};

/// Sets `unfinishedSync` on each project that is only part of one yet.
pub(super) fn mark(app: &AppHandle, projects: &mut [Value]) {
    let unfinished: Vec<Follow> = gitfollowstore::load()
        .into_iter()
        .filter(Follow::never_synced)
        .collect();
    if unfinished.is_empty() {
        return;
    }
    let hub = app.try_state::<PeerClientHub>();
    mark_each(projects, &unfinished, |slug| {
        let entry = hub.as_ref().and_then(|hub| hub.peer_entry(slug));
        entry.map_or_else(
            || format!("another {MACHINE}"),
            |entry| crate::remote_machines::display_name(&entry),
        )
    });
}

fn mark_each(projects: &mut [Value], unfinished: &[Follow], name: impl Fn(&str) -> String) {
    for p in projects {
        let follow = unfinished.iter().find(|f| p["name"] == json!(f.project));
        if let Some(follow) = follow {
            p["unfinishedSync"] = state(follow, &name(&follow.slug));
        }
    }
}

fn state(follow: &Follow, from: &str) -> Value {
    if let Some(reason) = &follow.paused {
        json!({ "from": from, "state": "stopped", "why": why(reason, from) })
    } else if follow.last_error.is_some() {
        json!({ "from": from, "state": "waiting" })
    } else {
        json!({ "from": from, "state": "arriving" })
    }
}

/// The reason a sync stopped, as a sentence (noAnswer.ts).
fn why(reason: &str, from: &str) -> String {
    if reason.contains(PEER_REQUEST_TIMED_OUT) {
        return format!("{from} took too long to answer.");
    }
    let lost = [PEER_NOT_CONNECTED, PEER_DISCONNECTED, PEER_UNKNOWN];
    if reason == availability_note(PEER_NOT_CONNECTED) || lost.iter().any(|l| reason.contains(l)) {
        return format!("{from} isn't connected right now.");
    }
    let sentence = capitalized(reason.trim());
    match sentence.is_empty() || sentence.ends_with(['.', '!', '?']) {
        true => sentence,
        false => format!("{sentence}."),
    }
}

/// Syncs say how they stand all day long; a phone reads its list again only when
/// what is marked on it moved.
pub(super) fn install(hub: &RemoteHub, app: &AppHandle) {
    let hub = hub.clone();
    let told = Mutex::new(Vec::new());
    app.listen("follow-changed", move |e| {
        let marks = marks(&serde_json::from_str(e.payload()).unwrap_or_default());
        let mut told = told.lock().unwrap();
        if *told == marks {
            return;
        }
        *told = marks;
        if has_clients(&hub) {
            broadcast(&hub, json!({ "t": "projects-changed" }));
        }
    });
}

fn marks(follows: &Value) -> Vec<Value> {
    follows
        .as_array()
        .into_iter()
        .flatten()
        .filter(|f| f["lastSyncedAt"].as_i64().unwrap_or(0) == 0)
        .map(|f| {
            json!([
                f["project"],
                f["slug"],
                f["paused"],
                f["lastError"].is_string()
            ])
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn follow(project: &str) -> Follow {
        Follow::new(project.into(), "a0af5f07".into(), "/Users/dev/web".into())
    }

    fn marked(follow: Follow) -> Value {
        let mut projects = vec![json!({ "name": "web-sync" }), json!({ "name": "web" })];
        mark_each(&mut projects, &[follow], |_| "Mac Studio".into());
        assert!(projects[1].get("unfinishedSync").is_none());
        projects[0]["unfinishedSync"].clone()
    }

    #[test]
    fn a_copy_says_whether_it_arrives_waits_or_stopped() {
        let mut f = follow("web-sync");
        assert_eq!(
            marked(f.clone()),
            json!({ "from": "Mac Studio", "state": "arriving" })
        );
        f.last_error = Some("that Mac is not connected".into());
        assert_eq!(
            marked(f.clone()),
            json!({ "from": "Mac Studio", "state": "waiting" })
        );
        f.pause("not enough disk space".into());
        assert_eq!(
            marked(f),
            json!({ "from": "Mac Studio", "state": "stopped", "why": "Not enough disk space." })
        );
    }

    #[test]
    fn a_lost_connection_is_named_after_the_computer() {
        assert_eq!(
            why(PEER_REQUEST_TIMED_OUT, "Mac Studio"),
            "Mac Studio took too long to answer."
        );
        for lost in [
            PEER_NOT_CONNECTED,
            PEER_DISCONNECTED,
            PEER_UNKNOWN,
            &availability_note(PEER_NOT_CONNECTED),
        ] {
            assert_eq!(
                why(lost, "Mac Studio"),
                "Mac Studio isn't connected right now."
            );
        }
        assert_eq!(why(" ", "Mac Studio"), "");
    }

    #[test]
    fn a_finished_copy_leaves_nothing_to_tell() {
        let view = |at: i64, error: Value| json!([{ "project": "web-sync", "slug": "a", "lastSyncedAt": at, "syncing": at == 0, "lastError": error }]);
        assert!(marks(&view(1_700_000_000_000, json!(null))).is_empty());
        let arriving = marks(&view(0, json!(null)));
        assert_eq!(arriving.len(), 1);
        assert_ne!(
            arriving,
            marks(&view(0, json!("that Mac is not connected")))
        );
        assert!(marks(&json!(null)).is_empty());
    }
}
