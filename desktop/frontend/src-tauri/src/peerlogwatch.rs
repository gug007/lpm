//! A paired Mac's service logs, pushed to it as they change instead of pulled.
//!
//! Each Mac's window watching a project here is a viewer of that project on its
//! own connection, with one poller (log_streaming.rs) for each project and
//! connection. A pane goes out only when its text changed, as the `log-update`
//! event the Mac's page already listens for, so a quiet service sends nothing.
//! The poller ends with the last viewer or the connection.
use crate::log_streaming::{spawn_poller, LogUpdate, Sent, Streams, MAIN_VIEWER};
use serde_json::{json, Value};
use std::sync::mpsc::{SyncSender, TrySendError};
use std::sync::LazyLock;

pub const WATCH_CMD: &str = "watch_service_logs";
pub const UNWATCH_CMD: &str = "unwatch_service_logs";

/// By connection and project.
static WATCHED: LazyLock<Streams<(u64, String)>> = LazyLock::new(Streams::default);

pub fn is_cmd(cmd: &str) -> bool {
    cmd == WATCH_CMD || cmd == UNWATCH_CMD
}

pub fn serve(conn_id: u64, out: &SyncSender<String>, cmd: &str, args: &Value) -> Value {
    let field = |k: &str| args.get(k).and_then(Value::as_str).unwrap_or_default();
    let project = field("projectName").to_string();
    let viewer = Some(field("viewer"))
        .filter(|v| !v.is_empty())
        .unwrap_or(MAIN_VIEWER);
    if cmd == WATCH_CMD {
        watch(conn_id, out, project, viewer);
    } else {
        WATCHED.leave(&(conn_id, project), viewer);
    }
    Value::Null
}

fn watch(conn_id: u64, out: &SyncSender<String>, project: String, viewer: &str) {
    let Ok(info) = crate::config::spawn_info(&project) else {
        return;
    };
    if let Some(flags) = WATCHED.join((conn_id, project.clone()), viewer.to_string()) {
        let out = out.clone();
        spawn_poller(info.session, flags, move |pane, content| {
            match out.try_send(frame(&project, pane, content)) {
                Ok(()) => Sent::Yes,
                // The Mac is behind.
                Err(TrySendError::Full(_)) => Sent::Later,
                Err(TrySendError::Disconnected(_)) => Sent::Gone,
            }
        });
    }
}

/// End the watches of a Mac that disconnected.
pub fn drop_conn(conn_id: u64) {
    WATCHED.stop_all(|(conn, _)| *conn == conn_id);
}

fn frame(project: &str, pane: usize, content: &str) -> String {
    json!({ "t": "evt", "name": "log-update",
        "payload": LogUpdate { project, pane, content } })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pane_goes_out_as_the_log_update_event() {
        let v: Value = serde_json::from_str(&frame("web", 2, "ready")).unwrap();
        assert_eq!(v["t"], "evt");
        assert_eq!(v["name"], "log-update");
        assert_eq!(
            v["payload"],
            json!({ "project": "web", "pane": 2, "content": "ready" })
        );
    }
}
