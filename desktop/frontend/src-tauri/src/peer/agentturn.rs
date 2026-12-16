//! A turn here for a command that hasn't picked its computer yet (`lpm exec --on
//! any`): the paired computer stands in this one's line (runqueue.rs) and in its
//! own, and runs on the one that comes free first. The turn is its own until the
//! command claims it (agentwork.rs), it gives it up, or its connection goes.
use super::agentfiles::policy_of;
use super::{result_frame, PeerHub};
use crate::ignoredhost::str_arg;
use crate::runqueue::{Line, Turn, HEAVY};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::mpsc::SyncSender;
use std::sync::{Mutex, MutexGuard, OnceLock};

type Key = (u64, String);

/// (connection, turn id) → the turn, None while it waits. `Line::turn` looks in
/// here with the line locked, so a `Turn` is never dropped while this is.
fn asked() -> MutexGuard<'static, HashMap<Key, Option<Turn>>> {
    static REG: OnceLock<Mutex<HashMap<Key, Option<Turn>>>> = OnceLock::new();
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
    // Asked for now, so giving it up right after isn't missed.
    asked().insert(key.clone(), None);
    let (out, what) = (out.clone(), str_arg(v, "command").to_string());
    std::thread::spawn(move || {
        let res = allowed.and_then(|_| {
            let behind = |ahead: Option<&str>| {
                let state = json!({ "t": "agentExecState", "id": key.1, "state": "queued",
                    "behind": ahead.unwrap_or_default(), "short": ahead.is_none() });
                let _ = out.send(state.to_string());
            };
            wait(&key, &what, &HEAVY, &crate::memroom::short, behind)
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

fn wait(
    key: &Key,
    what: &str,
    line: &'static Line,
    short: &dyn Fn() -> bool,
    behind: impl FnMut(Option<&str>),
) -> Result<(), String> {
    const GONE: &str = "the turn was given up";
    let wanted = || asked().contains_key(key);
    let turn = line.spare_turn(what, short, &wanted, behind).ok_or(GONE)?;
    let mut list = asked();
    let Some(place) = list.get_mut(key) else {
        drop(list);
        drop(turn);
        return Err(GONE.into());
    };
    *place = Some(turn);
    Ok(())
}

fn give_up(key: &Key, line: &'static Line) {
    let turn = asked().remove(key);
    if turn.is_some() {
        drop(turn);
        line.recheck();
    }
}

/// The turn the command on `conn_id` waited for as `id`, now its own.
pub(super) fn take(conn_id: u64, id: &str) -> Option<Turn> {
    let turn = asked().remove(&(conn_id, id.to_string()));
    turn.flatten()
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
        Box::leak(Box::new(Line::new()))
    }

    fn ask(conn_id: u64, id: &str) -> Key {
        let key = (conn_id, id.to_string());
        asked().insert(key.clone(), None);
        key
    }

    #[test]
    fn a_turn_is_held_until_its_command_takes_it() {
        let line = line();
        let key = ask(801, "a");
        wait(&key, "npm test", line, &|| false, |_| {
            panic!("nothing is ahead")
        })
        .unwrap();
        assert!(take(802, "a").is_none(), "another connection's");
        let turn = take(801, "a").unwrap();
        assert!(take(801, "a").is_none(), "taken once");
        let next = ask(801, "b");
        let (tx, rx) = channel();
        let waiting = std::thread::spawn(move || {
            wait(&next, "npm run build", line, &|| false, |ahead| {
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
    fn a_turn_given_up_while_it_waits_leaves_the_line() {
        let line = line();
        let first = line.turn("gradlew check", &|| true, |_| {});
        let key = ask(803, "a");
        let (tx, rx) = channel();
        let waiting = {
            let key = key.clone();
            std::thread::spawn(move || {
                wait(&key, "b", line, &|| false, |_| {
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
