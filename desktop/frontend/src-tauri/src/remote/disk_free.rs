//! The card a phone shows while this computer is low on disk space: how much is
//! free, and freeing what comes back by itself from there (disk/phone.rs).
use crate::disk::{auto::room, phone};
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::mpsc::SyncSender;
use std::sync::{Mutex, Once};
use tauri::Listener;

/// The phone may send `disk` and `diskClean`.
pub(super) const FEATURE: &str = "diskClean";

/// What every phone has been told.
static SENT: Mutex<Option<Value>> = Mutex::new(None);

fn announce(app: &AppHandle) {
    let state = phone::wire();
    {
        let mut sent = SENT.lock().unwrap();
        if sent.as_ref() == Some(&state) {
            return;
        }
        *sent = Some(state.clone());
    }
    super::broadcast_frame(app, json!({ "t": "disk", "state": state }));
}

/// Looks for what could go when that isn't known, and tells the phones once it is.
fn count(app: &AppHandle) {
    let told = app.clone();
    phone::count(app, move || announce(&told));
}

/// Follows whether the disk is low from the first time a phone asks.
fn follow(app: &AppHandle) {
    static ONCE: Once = Once::new();
    ONCE.call_once(|| {
        let own = app.clone();
        app.listen(room::EVENT, move |_| {
            announce(&own);
            if super::phones_connected(&own) {
                count(&own);
            }
        });
    });
}

pub(super) fn handle(app: &AppHandle, out: &SyncSender<String>, t: &str) {
    follow(app);
    let reply = match t {
        "disk" => {
            count(app);
            json!({ "t": t, "state": phone::wire() })
        }
        "diskClean" => {
            let told = app.clone();
            let result = phone::free(app, move || announce(&told));
            announce(app);
            match result {
                Ok(()) => json!({ "t": t, "ok": true, "state": phone::wire() }),
                Err(error) => {
                    json!({ "t": t, "ok": false, "error": error, "state": phone::wire() })
                }
            }
        }
        _ => return,
    };
    let _ = out.try_send(reply.to_string());
}
