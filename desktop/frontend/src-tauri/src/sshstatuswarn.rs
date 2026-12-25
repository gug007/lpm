//! The warnings that an SSH server's agents can't show their status here, and
//! when they stop being true: a status arrived from that server after all, or no
//! project is on it any more. What each says is up to the window
//! (useSshStatusWarnings.ts); this only names the server.
use crate::config::{self, SshSettings};
use crate::rt::AppHandle;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::sync::Mutex;
use tauri::{Emitter, Manager};

static WARNED: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());

/// Tells two servers at one address apart by their port, which the label people
/// read leaves out.
pub(crate) fn host_key(ssh: &SshSettings) -> String {
    format!("{}@{}:{}", ssh.user, ssh.host, ssh.port)
}

/// Emit `event` about `ssh`, with `more` of its own beside the server's name.
pub(crate) fn warn(app: &AppHandle, ssh: &SshSettings, event: &str, more: Value) {
    let key = host_key(ssh);
    let mut payload = json!({ "host": key, "hostLabel": format!("{}@{}", ssh.user, ssh.host) });
    if let (Some(payload), Value::Object(more)) = (payload.as_object_mut(), more) {
        payload.extend(more);
    }
    warned().insert(key);
    let _ = app.emit(event, payload);
}

fn warned() -> std::sync::MutexGuard<'static, BTreeSet<String>> {
    WARNED.lock().unwrap_or_else(|e| e.into_inner())
}

/// The terminal `pane` reported a status, so its server's reach lpm.
pub(crate) fn arrived(app: &AppHandle, pane: &str) {
    if warned().is_empty() {
        return;
    }
    let state = app.state::<crate::pty::PtyState>();
    let ssh = state
        .sessions
        .lock()
        .unwrap()
        .get(pane)
        .and_then(|s| s.ssh.clone());
    if let Some(ssh) = ssh {
        let key = host_key(&ssh);
        let was_warned = warned().remove(&key);
        if was_warned {
            over(app, &key);
        }
    }
}

/// Drop the warnings about servers that have no project and no terminal left:
/// `live` are the servers of the open ones.
pub(crate) fn forget_unused(app: &AppHandle, live: &[SshSettings]) {
    let live: BTreeSet<String> = live.iter().map(host_key).collect();
    if warned().is_subset(&live) {
        return;
    }
    let Ok(mut used) = project_servers() else {
        return;
    };
    used.extend(live);
    let unused = take_unused(&mut warned(), &used);
    for key in unused {
        over(app, &key);
    }
}

/// An error when one of the configs can't be read, as it may name any server.
fn project_servers() -> Result<BTreeSet<String>, String> {
    #[derive(Deserialize)]
    struct Place {
        ssh: Option<SshSettings>,
    }
    let mut servers = BTreeSet::new();
    for name in config::try_project_names()? {
        let text = std::fs::read(config::project_path(&name)).map_err(|e| e.to_string())?;
        let place: Place = serde_norway::from_slice(&text).map_err(|e| e.to_string())?;
        servers.extend(place.ssh.as_ref().map(host_key));
    }
    Ok(servers)
}

fn take_unused(warned: &mut BTreeSet<String>, used: &BTreeSet<String>) -> Vec<String> {
    let unused: Vec<String> = warned.difference(used).cloned().collect();
    warned.retain(|key| used.contains(key));
    unused
}

fn over(app: &AppHandle, key: &str) {
    let _ = app.emit("ssh-status-ok", json!({ "host": key }));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_warning_goes_with_the_last_project_on_its_server() {
        let set = |keys: &[&str]| keys.iter().map(|k| k.to_string()).collect::<BTreeSet<_>>();
        let mut warned = set(&["deploy@staging:2222", "root@old:22"]);
        let used = set(&["deploy@staging:2222", "me@devbox:0"]);
        assert_eq!(take_unused(&mut warned, &used), ["root@old:22"]);
        assert_eq!(warned, set(&["deploy@staging:2222"]));
        assert!(take_unused(&mut warned, &used).is_empty());
    }
}
