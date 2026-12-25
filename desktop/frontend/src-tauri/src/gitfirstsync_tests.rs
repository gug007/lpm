use super::*;
use crate::peerclient::{PEER_DISCONNECTED, PEER_NOT_CONNECTED, PEER_UNKNOWN};
use std::cell::Cell;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::Arc;

fn landed() -> Done {
    Done {
        ok: true,
        ..Default::default()
    }
}

#[test]
fn a_folder_already_on_its_way_is_not_started_again() {
    let first = claim("aaaa0001", "/srv/web").ok().unwrap();
    assert_eq!(claim("aaaa0001", "/srv/web").err(), Some(first.id.clone()));
    assert!(
        claim("aaaa0001", "/srv/api").is_ok(),
        "another folder is its own"
    );
    assert!(
        claim("aaaa0002", "/srv/web").is_ok(),
        "so is another machine's"
    );
    drop(first);
    assert!(
        claim("aaaa0001", "/srv/web").is_ok(),
        "over, it can start again"
    );
}

#[test]
fn a_dialog_opened_later_learns_how_far_it_is() {
    let run = claim("aaaa0003", "/srv/web").ok().unwrap();
    assert!(last_step(&run.id).is_none());
    note(&run.id, "transferring", 3, 7);
    let step = last_step(&run.id).unwrap();
    assert_eq!(
        (step.phase.as_str(), step.received, step.total),
        ("transferring", 3, 7)
    );
}

#[test]
fn only_a_project_still_arriving_is_cancelled_by_name() {
    let run = claim("aaaa0004", "/srv/web").ok().unwrap();
    run.set_project("web-sync-0004");
    assert!(!cancel_for("another-0004"));
    assert!(check_cancelled(&run.id).is_ok());
    assert!(cancel_for("web-sync-0004"));
    assert!(check_cancelled(&run.id).is_err());
    let id = run.id.clone();
    drop(run);
    assert!(!cancel_for("web-sync-0004"));
    assert!(check_cancelled(&id).is_ok(), "nothing is left behind of it");
}

#[test]
fn a_lost_connection_is_waited_out() {
    let up = Arc::new(AtomicBool::new(false));
    let back = up.clone();
    let waited = Cell::new(0);
    let tries = Cell::new(0);
    let started = Instant::now();
    let done = see_through(
        "run-lost",
        || match up.load(Ordering::SeqCst) {
            true => Ok(()),
            false => Err(PEER_NOT_CONNECTED.to_string()),
        },
        || {
            waited.set(waited.get() + 1);
            let back = back.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(50));
                back.store(true, Ordering::SeqCst);
                wake();
            });
        },
        || {
            tries.set(tries.get() + 1);
            match tries.get() {
                1 => Err(PEER_DISCONNECTED.to_string()),
                _ => Ok(landed()),
            }
        },
    );
    assert!(done.unwrap().ok);
    assert_eq!((waited.get(), tries.get()), (1, 2));
    assert!(
        started.elapsed() < WAKE_BACKSTOP,
        "the wake-up is what ended the wait"
    );
}

#[test]
fn cancelling_ends_the_wait_for_a_connection() {
    let result = see_through(
        "run-cancelled",
        || Err(PEER_NOT_CONNECTED.to_string()),
        || {
            std::thread::spawn(|| {
                std::thread::sleep(Duration::from_millis(50));
                crate::gitbring::cancel("run-cancelled");
                wake();
            });
        },
        || Err(PEER_NOT_CONNECTED.to_string()),
    );
    assert!(crate::gitbring::was_cancelled(&result.err().unwrap()));
    crate::gitbring::forget_cancel("run-cancelled");
}

#[test]
fn a_machine_disconnected_for_good_is_not_waited_for() {
    let result = see_through(
        "run-unknown",
        || Err(PEER_UNKNOWN.to_string()),
        || {},
        || Err(PEER_DISCONNECTED.to_string()),
    );
    assert_eq!(result.err().as_deref(), Some(PEER_UNKNOWN));
}

#[test]
fn a_refusal_is_reported_at_once() {
    let tries = AtomicU32::new(0);
    let result = see_through(
        "run-refused",
        || Ok(()),
        || panic!("nothing to wait for"),
        || {
            tries.fetch_add(1, Ordering::SeqCst);
            Err("that folder is not a git repository".to_string())
        },
    );
    assert!(result.is_err());
    assert_eq!(tries.load(Ordering::SeqCst), 1);
}
