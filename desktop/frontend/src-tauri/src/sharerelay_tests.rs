use super::guest::{Inbox, RelayWatch, Wake};
use super::*;

// The same vector as relay/test/claim.test.mjs.
#[test]
fn a_token_names_its_room_the_way_the_relay_checks_it() {
    assert_eq!(room_of("abc"), "ungWv48Bz-pBQUDeXa4iIw");
    assert_eq!(room_of(&random_token(32)).len(), 22);
}

#[test]
fn a_connection_id_is_eight_bytes_of_hex() {
    assert_eq!(
        parse_conn("0001020304050607"),
        Some([0, 1, 2, 3, 4, 5, 6, 7])
    );
    assert_eq!(parse_conn("00010203"), None);
    assert_eq!(parse_conn("zz01020304050607"), None);
}

fn inbox(tx: SyncSender<Vec<u8>>) -> Inbox {
    Inbox {
        tx,
        wake: Wake::default(),
    }
}

#[test]
fn a_full_or_gone_session_is_closed_at_the_relay() {
    let mut closing = Vec::new();
    let (tx, rx) = mpsc::sync_channel(1);
    let conn = [7u8; CONN_LEN];
    let mut guests = HashMap::from([(conn, inbox(tx))]);
    let frame = [&conn[..], b"abc"].concat();
    forward(&mut guests, &frame, &mut closing);
    assert_eq!(rx.try_recv().unwrap(), b"abc");
    forward(&mut guests, &frame, &mut closing);
    forward(&mut guests, &frame, &mut closing);
    assert!(guests.is_empty());
    assert_eq!(closing, [conn]);
}

// Past the largest Noise message the frame can only be junk, and only the
// guest it names is closed: the relay link carries every other guest too.
#[test]
fn an_oversized_message_closes_only_its_guest() {
    let mut closing = Vec::new();
    let (big, big_rx) = mpsc::sync_channel(4);
    let (small, small_rx) = mpsc::sync_channel(4);
    let mut guests = HashMap::from([
        ([1u8; CONN_LEN], inbox(big)),
        ([2u8; CONN_LEN], inbox(small)),
    ]);
    let largest = [&[1u8; CONN_LEN][..], &vec![0; sharenoise::MAX_MESSAGE]].concat();
    forward(&mut guests, &largest, &mut closing);
    assert_eq!(big_rx.try_recv().unwrap().len(), sharenoise::MAX_MESSAGE);

    forward(&mut guests, &[&largest[..], b"!"].concat(), &mut closing);
    assert!(big_rx.try_recv().is_err());
    assert_eq!(closing, [[1u8; CONN_LEN]]);
    assert!(guests.contains_key(&[2u8; CONN_LEN]));
    forward(
        &mut guests,
        &[&[2u8; CONN_LEN][..], b"ok"].concat(),
        &mut closing,
    );
    assert_eq!(small_rx.try_recv().unwrap(), b"ok");
}

#[test]
fn a_message_wakes_its_session_once_it_watches() {
    let mut closing = Vec::new();
    let (tx, rx) = mpsc::sync_channel(4);
    let conn = [3u8; CONN_LEN];
    let guest = inbox(tx);
    let wake = guest.wake.clone();
    let mut guests = HashMap::from([(conn, guest)]);
    let frame = [&conn[..], b"hi"].concat();
    forward(&mut guests, &frame, &mut closing);
    let (woke, woken) = mpsc::channel();
    *wake.lock().unwrap() = Some(Box::new(move || woke.send(()).is_ok()));
    assert!(woken.try_recv().is_err());
    forward(&mut guests, &frame, &mut closing);
    assert!(woken.try_recv().is_ok());
    assert_eq!(rx.try_iter().count(), 2);
    drop(RelayWatch(wake));
    forward(&mut guests, &frame, &mut closing);
    assert!(woken.try_recv().is_err());
}
