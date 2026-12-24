use super::super::{Client, Route, RING_CAP};
use super::*;
use serde_json::Value;
use std::sync::mpsc::{self, Receiver};
use std::sync::Arc;
use std::time::Instant;

struct Phone {
    away: Arc<Away>,
    subs: Mutex<HashSet<String>>,
    out: SyncSender<String>,
    rx: Receiver<String>,
}

fn phone(hub: &RemoteHub, terminal: &str) -> Phone {
    let (out, rx) = mpsc::sync_channel(64);
    let away = Arc::new(Away::default());
    let subs = Arc::new(Mutex::new(HashSet::from([terminal.to_string()])));
    hub.inner.clients.lock().unwrap().insert(
        hub.inner.next_id.fetch_add(1, Ordering::SeqCst) + 1,
        Client {
            tx: out.clone(),
            subs: subs.clone(),
            device_id: "phone".to_string(),
            route: Route::Network,
            relayed: false,
            away: away.clone(),
        },
    );
    Phone {
        away,
        subs: Mutex::new(HashSet::from([terminal.to_string()])),
        out,
        rx,
    }
}

fn frames(rx: &Receiver<String>) -> Vec<Value> {
    rx.try_iter()
        .map(|f| serde_json::from_str(&f).unwrap())
        .collect()
}

/// What a phone does with an `o` frame: where it ends, and whether it lands
/// right after what the phone has.
fn applies(frame: &Value, known: u64) -> bool {
    let off = frame["off"].as_u64().unwrap();
    off - frame["d"].as_str().unwrap().len() as u64 == known
}

#[test]
fn an_away_phone_is_sent_no_output_and_gets_what_it_missed_first_on_return() {
    let hub = RemoteHub::default();
    let p = phone(&hub, "t1");
    hub.tee("t1", "hello ", (80, 24));
    assert_eq!(frames(&p.rx)[0]["off"], 6);

    p.away.leave();
    hub.tee("t1", "world", (80, 24));
    hub.tee("t1", " again", (80, 24));
    assert!(frames(&p.rx).is_empty());

    come_back(&hub, &p.away, &p.subs, &p.out);
    hub.tee("t1", "!", (80, 24));
    let got = frames(&p.rx);
    assert_eq!(got.len(), 2);
    assert_eq!(got[0]["d"], "world again");
    assert!(applies(&got[0], 6));
    assert_eq!(got[1]["d"], "!");
    assert!(applies(&got[1], 17));
}

#[test]
fn a_phone_on_screen_gets_every_chunk_while_another_is_away() {
    let hub = RemoteHub::default();
    let (shown, away) = (phone(&hub, "t1"), phone(&hub, "t1"));
    away.away.leave();
    hub.tee("t1", "a", (80, 24));
    hub.tee("t1", "b", (80, 24));
    assert_eq!(frames(&shown.rx).len(), 2);
    assert!(frames(&away.rx).is_empty());
}

#[test]
fn a_phone_that_never_says_it_is_away_is_never_held() {
    let away = Away::default();
    assert_eq!(away.chunk("t1", 0, 10), Chunk::Send);
    assert!(away.git_changed("web"));
}

#[test]
fn output_is_held_only_for_a_phone_that_asks() {
    assert!(may_hold(
        &json!({ "t": "presence", "active": false, "hold": true })
    ));
    assert!(!may_hold(&json!({ "t": "presence", "active": false })));
    assert!(!may_hold(
        &json!({ "t": "presence", "active": false, "hold": false })
    ));
}

#[test]
fn an_away_phone_far_behind_is_caught_up_before_its_place_leaves_the_ring() {
    let hub = RemoteHub::default();
    let p = phone(&hub, "t1");
    p.away.leave();
    let chunk = "x".repeat(64 * 1024);
    for _ in 0..4 {
        hub.tee("t1", &chunk, (80, 24));
    }
    let got = frames(&p.rx);
    assert_eq!(got.len(), 1);
    assert!(applies(&got[0], 0));
    assert_eq!(got[0]["off"], CATCH_UP);
    assert!(CATCH_UP * 2 <= RING_CAP as u64);

    hub.tee("t1", "y", (80, 24));
    assert!(frames(&p.rx).is_empty());
    come_back(&hub, &p.away, &p.subs, &p.out);
    let got = frames(&p.rx);
    assert_eq!(got[0]["d"], "y");
    assert!(applies(&got[0], CATCH_UP));
}

#[test]
fn what_an_away_phone_missed_goes_out_before_the_exit() {
    let hub = RemoteHub::default();
    let p = phone(&hub, "t1");
    hub.tee("t1", "$ make", (80, 24));
    p.away.leave();
    hub.tee("t1", "\r\nerror: no rule", (80, 24));
    hub.tee_exit("t1", 2);
    let got = frames(&p.rx);
    assert_eq!(got[1]["d"], "\r\nerror: no rule");
    assert!(applies(&got[1], 6));
    assert_eq!(got[2]["t"], "exit");
}

#[test]
fn a_fresh_screen_while_away_holds_output_from_where_it_ends() {
    let away = Away::default();
    away.leave();
    assert_eq!(away.chunk("t1", 0, 5), Chunk::Held);
    away.forget("t1");
    assert_eq!(away.chunk("t1", 9, 12), Chunk::Held);
    assert_eq!(away.take("t1"), Some(9));
}

#[test]
fn output_that_left_the_ring_while_away_asks_the_phone_for_a_replay() {
    let hub = RemoteHub::default();
    hub.ring_push("t1", &"x".repeat(RING_CAP + 10), (80, 24));
    let frame: Value = serde_json::from_str(&missed(&hub, "t1", 0).unwrap()).unwrap();
    assert_eq!(frame["d"], "");
    assert_eq!(frame["off"], RING_CAP as u64 + 10);
    assert!(!applies(&frame, 0));
    assert_eq!(missed(&hub, "t1", RING_CAP as u64 + 10), None);
}

#[test]
fn a_working_tree_that_changed_while_away_is_said_once_on_return() {
    let hub = RemoteHub::default();
    let p = phone(&hub, "t1");
    p.away.leave();
    assert!(!p.away.git_changed("web"));
    assert!(!p.away.git_changed("web"));
    come_back(&hub, &p.away, &p.subs, &p.out);
    let got = frames(&p.rx);
    assert_eq!(got.len(), 1);
    assert_eq!(got[0]["t"], "git-changed");
    assert!(p.away.git_changed("web"));
}

#[test]
fn readers_wait_while_away_and_go_on_when_the_phone_returns_or_leaves() {
    for ends in ["returns", "closes"] {
        let hub = RemoteHub::default();
        let p = phone(&hub, "t1");
        p.away.leave();
        let (done_tx, done) = mpsc::channel();
        let waiting = p.away.clone();
        std::thread::spawn(move || {
            let _ = done_tx.send(waiting.wait_back(&AtomicBool::new(false)));
        });
        assert!(done.recv_timeout(Duration::from_millis(100)).is_err());
        let at = Instant::now();
        if ends == "returns" {
            come_back(&hub, &p.away, &p.subs, &p.out);
        } else {
            p.away.close();
        }
        assert!(done.recv_timeout(Duration::from_secs(2)).unwrap());
        assert!(at.elapsed() < STOP_CHECK);
    }
}

#[test]
fn a_reader_stopped_while_it_waits_reads_no_more() {
    let hub = RemoteHub::default();
    let p = phone(&hub, "t1");
    p.away.leave();
    let stop = Arc::new(AtomicBool::new(false));
    let (done_tx, done) = mpsc::channel();
    let (waiting, stopped) = (p.away.clone(), stop.clone());
    std::thread::spawn(move || {
        let _ = done_tx.send(waiting.wait_back(&stopped));
    });
    stop.store(true, Ordering::SeqCst);
    come_back(&hub, &p.away, &p.subs, &p.out);
    assert!(!done.recv_timeout(Duration::from_secs(2)).unwrap());
}

#[test]
fn only_phones_showing_a_terminal_hear_its_new_size() {
    let hub = RemoteHub::default();
    let (showing, other) = (phone(&hub, "t1"), phone(&hub, "t2"));
    hub.tell_size("t1", 140, 45);
    assert_eq!(
        frames(&showing.rx),
        [json!({ "t": "size", "id": "t1", "cols": 140, "rows": 45 })]
    );
    assert!(frames(&other.rx).is_empty());
}
