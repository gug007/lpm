//! A terminal's size, told to everyone elsewhere showing it. A Mac with the chat
//! over a terminal draws it out of sight at this size and reads the agent's
//! questions off that screen, which only works while the two match.

use super::PeerHub;
use crate::pty;
use crate::rt::AppHandle;
use serde_json::json;
use tauri::Manager;

pub(crate) fn resized(app: &AppHandle, id: &str, cols: u16, rows: u16) {
    if let Some(hub) = app.try_state::<PeerHub>() {
        tell_viewers(&hub, id, cols, rows);
    }
}

/// Answers paired Mac `device_id`, which asked for another size while something
/// else holds the terminal: it has already drawn its copy at the size it asked for.
pub(super) fn refused(app: &AppHandle, device_id: &str, id: &str) {
    if let Some((cols, rows)) = pty::remote_dims(&app.state::<pty::PtyState>(), id) {
        super::send_to_device(app, device_id, &frame(id, cols, rows));
    }
}

fn frame(id: &str, cols: u16, rows: u16) -> String {
    json!({ "t": "size", "id": id, "cols": cols, "rows": rows }).to_string()
}

fn tell_viewers(hub: &PeerHub, id: &str, cols: u16, rows: u16) {
    let frame = frame(id, cols, rows);
    for tx in hub.viewers(id) {
        let _ = tx.try_send(frame.clone());
    }
}

#[cfg(test)]
mod tests {
    use super::super::Conn;
    use super::*;
    use serde_json::Value;
    use std::collections::HashSet;
    use std::sync::mpsc::{sync_channel, Receiver};
    use std::sync::{Arc, Mutex};

    fn connect(hub: &PeerHub, key: u64, follows: &str, guest: bool) -> Receiver<String> {
        let (tx, rx) = sync_channel(4);
        let conn = Conn {
            tx,
            subs: Arc::new(Mutex::new(HashSet::from([follows.to_string()]))),
            device_id: key.to_string(),
            missed_event: Arc::default(),
            guest,
        };
        hub.inner.clients.lock().unwrap().insert(key, conn);
        rx
    }

    #[test]
    fn a_resize_reaches_only_those_showing_the_terminal() {
        let hub = PeerHub::default();
        let paired = connect(&hub, 1, "web-1", false);
        let guest = connect(&hub, 2, "web-1", true);
        let elsewhere = connect(&hub, 3, "web-2", false);

        tell_viewers(&hub, "web-1", 102, 28);

        for viewer in [paired, guest] {
            let frame: Value = serde_json::from_str(&viewer.try_recv().unwrap()).unwrap();
            assert_eq!(
                frame,
                json!({ "t": "size", "id": "web-1", "cols": 102, "rows": 28 })
            );
        }
        assert!(elsewhere.try_recv().is_err());
    }
}
