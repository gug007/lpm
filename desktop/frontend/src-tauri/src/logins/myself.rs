// "Sign in" on a Sites row lpm has no login to type for: the site opens where
// the project's agents browse, and when the person says they're done, lpm
// notes the site as signed in and offers to save what they typed, as it does
// after an agent's sign-in.
use super::capture::{self, Watch};
use super::{activity, health, sites};
use crate::signin::approval::Request;
use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, OnceLock};
use tauri::AppHandle;

struct Open {
    url: String,
    watch: Option<Watch>,
}

fn open() -> MutexGuard<'static, HashMap<(String, String), Open>> {
    static OPEN: OnceLock<Mutex<HashMap<(String, String), Open>>> = OnceLock::new();
    OPEN.get_or_init(Mutex::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

pub fn start(project: &str, site: &str, url: &str) -> Result<(), String> {
    let owner = crate::session_memory_scope::memory_owner(project);
    let tab = crate::agentbrowser::show_for_signin(project, url)?;
    let started = Open {
        url: url.to_string(),
        watch: tab.map(capture::watch),
    };
    if let Some(earlier) = open().insert((owner, site.to_string()), started) {
        drop(earlier.watch.and_then(Watch::finish));
    }
    Ok(())
}

/// The person finished (`done`) or gave up signing in to `site`, on a page lpm
/// opened for them or one it brought forward for a code.
pub fn finish(app: &AppHandle, project: &str, site: &str, done: bool) {
    let owner = crate::session_memory_scope::memory_owner(project);
    let started = open().remove(&(owner.clone(), site.to_string()));
    let (url, watch) = started.map_or((String::new(), None), |s| (s.url, s.watch));
    let seen = watch.and_then(Watch::finish);
    if !done {
        return;
    }
    sites::note(project, site, &url, true);
    activity::record(activity::Entry {
        project,
        site,
        agent: "",
        result: "signed_in",
        how: "you",
        login: "",
    });
    if let Some(seen) = seen {
        let req = Request {
            project: project.to_string(),
            site: site.to_string(),
            url,
            ..Request::default()
        };
        crate::signin::offer::make(app, &req, seen);
    }
    health::sites_changed(app, &owner);
}
