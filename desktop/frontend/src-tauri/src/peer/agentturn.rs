//! A turn here for a command that hasn't picked its computer yet (`lpm exec --on
//! any`): the paired computer stands in this one's line (runqueue.rs) and in its
//! own, and runs on the one that comes free first. The turn is its own until the
//! command claims it (agentwork.rs), it gives it up, or its connection goes. It
//! has none on a disk without room for its code (runroom.rs).
use super::agentfiles::policy_of;
use super::{result_frame, PeerHub};
use crate::ignoredhost::str_arg;
use crate::runqueue::{Line, Turn, HEAVY};
use crate::{runfolder, runroom};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::mpsc::SyncSender;
use std::sync::{Mutex, MutexGuard, OnceLock};

type Key = (u64, String);

#[derive(Default)]
struct Asked {
    /// The folder there's room for once it has its turn. An lpm from before this
    /// one looked for room doesn't say which, so that is seen to when its code
    /// comes (agentwork.rs).
    folder: Option<PathBuf>,
    /// None while it waits.
    turn: Option<Turn>,
}

/// By connection and turn id. `Line::turn` looks in here with the line locked, so
/// a `Turn` is never dropped while this is.
fn asked() -> MutexGuard<'static, HashMap<Key, Asked>> {
    static REG: OnceLock<Mutex<HashMap<Key, Asked>>> = OnceLock::new();
    REG.get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

pub(super) fn handle(
    hub: &PeerHub,
    out: &SyncSender<String>,
    device_id: &str,
    conn_id: u64,
    t: &str,
    v: &Value,
) {
    let key = (conn_id, str_arg(v, "id").to_string());
    if t == "agentTurnDone" {
        give_up(&key, &HEAVY);
        return;
    }
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let allowed = policy_of(hub, device_id).allows_run();
    let folder = folder_of(device_id, v);
    let place = Asked {
        folder: folder.clone(),
        turn: None,
    };
    // Asked for now, so giving it up right after isn't missed.
    asked().insert(key.clone(), place);
    let (out, what) = (out.clone(), str_arg(v, "command").to_string());
    std::thread::spawn(move || {
        let res = allowed.and_then(|_| {
            let room = |wanted: &dyn Fn() -> bool, clearing: &mut dyn FnMut()| match &folder {
                Some(folder) => runroom::make(folder, wanted, clearing)
                    .map_err(|short| short.on(&super::machine_name())),
                None => Ok(()),
            };
            let behind = |ahead: Option<&str>| {
                let state = json!({ "t": "agentExecState", "id": key.1, "state": "queued",
                    "behind": ahead.unwrap_or_default(), "short": ahead.is_none() });
                let _ = out.send(state.to_string());
            };
            wait(&key, &what, &HEAVY, room, behind)
        });
        if res.is_err() {
            give_up(&key, &HEAVY);
        }
        let frame = match res {
            Ok(()) => result_frame(&req_id, true, json!({})),
            Err(e) => result_frame(&req_id, false, Value::String(e)),
        };
        let _ = out.send(frame);
    });
}

fn folder_of(device_id: &str, v: &Value) -> Option<PathBuf> {
    let repo = Some(str_arg(v, "repo")).filter(|repo| !repo.is_empty())?;
    let base = runfolder::base().ok()?;
    Some(runfolder::locate(
        &base,
        device_id,
        repo,
        str_arg(v, "name"),
    ))
}

/// `behind` hears None while this computer is short of memory, or `room` makes
/// some on its disk.
fn wait(
    key: &Key,
    what: &str,
    line: &'static Line,
    room: impl FnOnce(&dyn Fn() -> bool, &mut dyn FnMut()) -> Result<(), String>,
    mut behind: impl FnMut(Option<&str>),
) -> Result<(), String> {
    const GONE: &str = "the turn was given up";
    let wanted = || asked().contains_key(key);
    let turn = line
        .spare_turn(what, &|| true, &wanted, &mut behind)
        .ok_or(GONE)?;
    room(&wanted, &mut || behind(None))?;
    let mut list = asked();
    let Some(place) = list.get_mut(key) else {
        drop(list);
        drop(turn);
        return Err(GONE.into());
    };
    place.turn = Some(turn);
    Ok(())
}

fn give_up(key: &Key, line: &'static Line) {
    let gone = asked().remove(key);
    if gone.is_some() {
        drop(gone);
        line.recheck();
    }
}

/// The turn the command on `conn_id` waited for as `id`, now its own.
pub(super) fn take(conn_id: u64, id: &str) -> Option<Turn> {
    let asked = asked().remove(&(conn_id, id.to_string()));
    asked?.turn
}

/// Whether a command on `conn_id` has its turn, and with it room in `folder`.
pub(super) fn has_room(conn_id: u64, folder: &Path) -> bool {
    asked().iter().any(|((conn, _), place)| {
        *conn == conn_id && place.turn.is_some() && place.folder.as_deref() == Some(folder)
    })
}

pub(super) fn drop_conn(conn_id: u64) {
    let keys: Vec<Key> = asked()
        .keys()
        .filter(|(c, _)| *c == conn_id)
        .cloned()
        .collect();
    for key in &keys {
        give_up(key, &HEAVY);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc::channel;
    use std::time::Duration;

    const WAIT: Duration = Duration::from_secs(5);

    fn line() -> &'static Line {
        Box::leak(Box::new(Line::new(&|| false)))
    }

    fn ask(conn_id: u64, id: &str) -> Key {
        let key = (conn_id, id.to_string());
        asked().insert(key.clone(), Asked::default());
        key
    }

    fn has_room(_: &dyn Fn() -> bool, _: &mut dyn FnMut()) -> Result<(), String> {
        Ok(())
    }

    #[test]
    fn a_turn_is_held_until_its_command_takes_it() {
        let line = line();
        let key = ask(801, "a");
        wait(&key, "npm test", line, has_room, |_| {
            panic!("nothing is ahead")
        })
        .unwrap();
        assert!(take(802, "a").is_none(), "another connection's");
        let turn = take(801, "a").unwrap();
        assert!(take(801, "a").is_none(), "taken once");
        let next = ask(801, "b");
        let (tx, rx) = channel();
        let waiting = std::thread::spawn(move || {
            wait(&next, "npm run build", line, has_room, |ahead| {
                tx.send(ahead.unwrap().to_string()).unwrap();
            })
        });
        assert_eq!(rx.recv_timeout(WAIT).unwrap(), "npm test");
        drop(turn);
        waiting.join().unwrap().unwrap();
        give_up(&(801, "b".into()), line);
        assert!(line
            .turn("free", &|| true, |_| panic!("b is gone"))
            .is_some());
    }

    #[test]
    fn a_disk_without_room_gives_the_turn_to_the_next() {
        let line = line();
        let key = ask(804, "a");
        let (tx, rx) = channel();
        let full = |_: &dyn Fn() -> bool, clearing: &mut dyn FnMut()| {
            clearing();
            Err("it is full".to_string())
        };
        let refused = wait(&key, "npm test", line, full, |ahead| {
            tx.send(ahead.is_none()).unwrap();
        });
        assert_eq!(refused.unwrap_err(), "it is full");
        assert!(rx.try_recv().unwrap(), "it was busy making room");
        assert!(line
            .turn("next", &|| true, |_| panic!("a has no turn"))
            .is_some());
    }

    #[test]
    fn room_is_known_only_with_the_turn_and_for_the_folder_it_named() {
        let line = line();
        let key = ask(805, "a");
        let folder = PathBuf::from("/runs/k/app");
        asked().get_mut(&key).unwrap().folder = Some(folder.clone());
        assert!(!super::has_room(805, &folder), "it waits");
        wait(&key, "npm test", line, has_room, |_| {}).unwrap();
        assert!(super::has_room(805, &folder));
        assert!(!super::has_room(805, Path::new("/runs/j/app")));
        assert!(!super::has_room(806, &folder), "another connection's");
        give_up(&key, line);
        assert!(!super::has_room(805, &folder));
    }

    #[test]
    fn a_turn_given_up_while_it_waits_leaves_the_line() {
        let line = line();
        let first = line.turn("gradlew check", &|| true, |_| {});
        let key = ask(803, "a");
        let (tx, rx) = channel();
        let waiting = {
            let key = key.clone();
            std::thread::spawn(move || {
                wait(&key, "b", line, has_room, |_| {
                    tx.send(()).unwrap();
                })
            })
        };
        rx.recv_timeout(WAIT).unwrap();
        give_up(&key, line);
        assert!(waiting.join().unwrap().is_err());
        drop(first);
        assert!(line.turn("c", &|| true, |_| panic!("b is gone")).is_some());
    }
}
