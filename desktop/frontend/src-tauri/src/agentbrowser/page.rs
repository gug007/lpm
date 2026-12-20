// What a project's Browser & sign-ins page does with its agent browser: show it,
// open or close it, switch to My Chrome, clear what it remembers, and stop
// everything at once.
use super::{chrome, mychrome, profiles_dir, slot_for, slots, socket, Slot};
use serde_json::Value;
use std::sync::Arc;

/// As `lpm browser status` answers, with how many connections it has now.
pub fn info(project: &str) -> Result<Value, String> {
    act(project, "status", "", "")
}

/// `lpm browser open|stop|use` for the page's buttons.
pub fn act(project: &str, action: &str, url: &str, mode: &str) -> Result<Value, String> {
    let mut reply = socket::act(project, action, url, mode)?;
    let slot = slot_for(project)?;
    reply["connected"] = slot.state().visitors.into();
    Ok(reply)
}

/// The families whose own agent browser is open, for the hourly sign-in check.
pub fn open_families() -> Vec<String> {
    let all: Vec<Arc<Slot>> = slots().values().cloned().collect();
    all.into_iter()
        .filter(|slot| !mychrome::uses(&slot.owner) && slot.running())
        .map(|slot| slot.owner.clone())
        .collect()
}

/// "Clear browser data": close the family's browser and delete its profile, so
/// it opens next time signed in nowhere.
pub fn clear(project: &str) -> Result<(), String> {
    let slot = slot_for(project)?;
    slot.stop();
    crate::config::remove_dir_all_retry(&slot.dir)
}

/// "Stop everything": close every agent browser, the agents' windows in My
/// Chrome included, and sign every lpm profile out of every site. The person's
/// own Chrome keeps its sign-ins.
pub fn stop_everything() {
    super::stop_all();
    for owner in mychrome::owners() {
        mychrome::stop(&owner);
    }
    let Ok(profiles) = std::fs::read_dir(profiles_dir()) else {
        return;
    };
    for profile in profiles.flatten() {
        let dir = profile.path();
        if let Some(running) = chrome::left_running(&dir) {
            chrome::close(running);
        }
        for cookies in ["Default/Cookies", "Default/Network/Cookies"] {
            for file in [cookies.to_string(), format!("{cookies}-journal")] {
                let _ = std::fs::remove_file(dir.join(file));
            }
        }
    }
}
