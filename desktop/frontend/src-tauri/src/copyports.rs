//! Each copy's own ports: when an original sets `copyPorts`, every copy and
//! worktree of it runs its services on the original's ports moved up by its
//! `copySlot` times the step. The app (config.rs) and the CLI
//! (cli/src/config.rs, through #[path]) both resolve services through this, so
//! `lpm wait` probes the port the app started the service on.

use serde_norway::Value as Yaml;
use std::collections::{BTreeMap, BTreeSet};

/// How far apart copies' ports sit with `copyPorts: true`: 3000 becomes 3100,
/// 3200… Next.js and Vite step to the next port when theirs is busy, which a
/// step of 1 or 10 runs into, and 1000 lands on well-known ports (5432 → 6432).
pub const DEFAULT_STEP: i64 = 100;
const MAX_PORT: i64 = 65535;

/// The original's `copyPorts`: off when missing or false, the default step when
/// true, or a step of its own.
pub fn step_of(raw: Option<&Yaml>) -> Option<i64> {
    match raw? {
        Yaml::Bool(true) => Some(DEFAULT_STEP),
        Yaml::Number(n) => n.as_i64().filter(|s| (1..MAX_PORT).contains(s)),
        _ => None,
    }
}

/// A copy's `copySlot`: 1 for the first copy, 2 for the next…
pub fn slot_of(raw: Option<&Yaml>) -> Option<i64> {
    raw?.as_i64().filter(|s| *s >= 1)
}

/// The lowest slot no other copy holds, so numbers stay small as copies come
/// and go, and a copy's ports never move while it exists.
pub fn free_slot(taken: impl IntoIterator<Item = i64>) -> i64 {
    let taken: BTreeSet<i64> = taken.into_iter().collect();
    (1..).find(|s| !taken.contains(s)).unwrap_or(1)
}

/// What a project's ports move by. The original itself has one too, at
/// offset 0, so `$PORT` works in its commands the same as in its copies'.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Shift {
    pub step: i64,
    pub offset: i64,
}

impl Shift {
    /// `step` is the original's; `slot` is None for the original itself.
    pub fn new(step: Option<i64>, slot: Option<i64>) -> Option<Shift> {
        let step = step?;
        Some(Shift {
            step,
            offset: slot.map_or(0, |s| s * step),
        })
    }

    /// `port` in this project. One that would pass 65535 stays where it is.
    pub fn port(&self, port: i64) -> i64 {
        let moved = port + self.offset;
        if port <= 0 || moved > MAX_PORT {
            port
        } else {
            moved
        }
    }
}

/// `LPM_PORT_WEB` for a service named `web`, `LPM_PORT_API_V2` for `api-v2`.
pub fn env_key(service: &str) -> String {
    let mut key = String::from("LPM_PORT_");
    key.extend(service.chars().map(|c| {
        if c.is_ascii_alphanumeric() {
            c.to_ascii_uppercase()
        } else {
            '_'
        }
    }));
    key
}

const LOCAL_HOSTS: [&str; 4] = ["localhost", "127.0.0.1", "0.0.0.0", "[::1]"];

/// A local URL that names one of the original's ports, moved to this
/// project's: `http://localhost:3001/api` → `http://localhost:3101/api`.
pub fn move_url(url: &str, moved: &BTreeMap<i64, i64>) -> Option<String> {
    let scheme_end = url.find("://")? + 3;
    let rest = &url[scheme_end..];
    let host_end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    let (host, port) = rest[..host_end].rsplit_once(':')?;
    if !LOCAL_HOSTS.contains(&host.to_ascii_lowercase().as_str()) {
        return None;
    }
    let to = moved.get(&port.parse::<i64>().ok()?)?;
    Some(format!(
        "{}{host}:{to}{}",
        &url[..scheme_end],
        &rest[host_end..]
    ))
}

/// What one service starts with when copies have their own ports: PORT for its
/// own, LPM_PORT_<NAME> for every service's, and LPM_PORT_OFFSET. A variable the
/// service sets itself wins, except one that names a port of the original's
/// (`API_PORT: 3001`, `API_URL: http://localhost:3001`), which moves with it.
pub fn launch_env(
    env: &mut BTreeMap<String, String>,
    own: Option<i64>,
    ports: &BTreeMap<String, i64>,
    moved: &BTreeMap<i64, i64>,
    shift: Shift,
) {
    for (key, value) in env.iter_mut() {
        let names_port = key.to_ascii_uppercase().ends_with("PORT");
        let bare = value.trim().parse::<i64>().ok().filter(|_| names_port);
        if let Some(to) = bare.and_then(|p| moved.get(&p)) {
            *value = to.to_string();
        } else if let Some(url) = move_url(value.trim(), moved) {
            *value = url;
        }
    }
    let mut set = |key: String, value: String| {
        env.entry(key).or_insert(value);
    };
    if let Some(port) = own.filter(|p| *p > 0) {
        set("PORT".into(), port.to_string());
    }
    for (name, port) in ports.iter().filter(|(_, p)| **p > 0) {
        set(env_key(name), port.to_string());
    }
    set("LPM_PORT_OFFSET".into(), shift.offset.to_string());
}

#[cfg(test)]
#[path = "copyports_tests.rs"]
mod tests;
