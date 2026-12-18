//! Telling the app when a service's line ends. The session daemon only answers
//! questions, so this asks it every second which panes have ended and
//! re-announces the projects when that changes: a crash, an `exit`, a restart.
//! Without it a service that died kept its green dot until something else made
//! the projects reload. autorestart.rs takes the same look to bring back the
//! ones that are set to.
use crate::rt::AppHandle;
use crate::sessionproto::PaneInfo;
use std::collections::BTreeSet;
use std::time::Duration;
use tauri::Emitter;

const POLL: Duration = Duration::from_secs(1);

pub fn start(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last = BTreeSet::new();
        loop {
            std::thread::sleep(POLL);
            let panes = crate::sessions::all_panes();
            crate::autorestart::look(&app, &panes);
            let now = ended_panes(panes);
            if now != last {
                last = now;
                let _ = app.emit("projects-changed", ());
            }
        }
    });
}

fn ended_panes(panes: Vec<PaneInfo>) -> BTreeSet<(String, i64, Option<i32>)> {
    panes
        .into_iter()
        .filter(|pane| pane.ended)
        .map(|pane| (pane.id, pane.started, pane.code))
        .collect()
}
