use super::*;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::mpsc::SyncSender;

fn pair() -> (TcpStream, TcpStream) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let near = TcpStream::connect(listener.local_addr().unwrap()).unwrap();
    let (far, _) = listener.accept().unwrap();
    (near, far)
}

fn waking(tx: SyncSender<String>) -> impl Fn() -> bool + Send + 'static {
    move || !matches!(tx.try_send(WAKE), Err(mpsc::TrySendError::Disconnected(_)))
}

#[test]
fn bytes_from_the_other_end_wake_the_loop_at_once() {
    let (mut near, mut far) = pair();
    let (tx, rx) = mpsc::sync_channel(4);
    let watch = InboundWatch::start(&near, waking(tx)).unwrap();
    watch.resume();
    let sent = Instant::now();
    far.write_all(b"hi").unwrap();
    assert_eq!(rx.recv_timeout(Duration::from_secs(5)).unwrap(), WAKE);
    assert!(sent.elapsed() < IDLE_TICK);
    assert!(watch.arrived());
    assert!(!watch.arrived());
    let mut got = [0u8; 2];
    near.read_exact(&mut got).unwrap();
    assert_eq!(&got, b"hi");
}

#[test]
fn a_parked_watch_stays_quiet_until_resumed() {
    let (near, mut far) = pair();
    let (tx, rx) = mpsc::sync_channel(4);
    let watch = InboundWatch::start(&near, waking(tx)).unwrap();
    far.write_all(b"x").unwrap();
    assert!(rx.recv_timeout(Duration::from_millis(200)).is_err());
    watch.resume();
    assert_eq!(rx.recv_timeout(Duration::from_secs(5)).unwrap(), WAKE);
}

#[test]
fn the_other_end_closing_wakes_the_loop() {
    let (near, far) = pair();
    let (tx, rx) = mpsc::sync_channel(4);
    let watch = InboundWatch::start(&near, waking(tx)).unwrap();
    watch.resume();
    drop(far);
    assert_eq!(rx.recv_timeout(Duration::from_secs(5)).unwrap(), WAKE);
    assert!(watch.arrived());
}

#[test]
fn dropping_the_watch_ends_its_thread_and_the_connection() {
    let (near, mut far) = pair();
    let (tx, rx) = mpsc::sync_channel::<String>(4);
    let watch = InboundWatch::start(&near, waking(tx)).unwrap();
    watch.resume();
    std::thread::sleep(Duration::from_millis(50));
    let dropped = Instant::now();
    drop(watch);
    drop(near);
    loop {
        match rx.recv_timeout(Duration::from_millis(50)) {
            Err(RecvTimeoutError::Disconnected) => break,
            _ if dropped.elapsed() > IDLE_TICK => panic!("the watch outlived its link"),
            _ => {}
        }
    }
    far.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
    assert_eq!(far.read(&mut [0u8; 1]).unwrap(), 0);
}

#[test]
fn a_frame_after_a_quiet_spell_goes_at_once() {
    let mut pace = Pace::new(Duration::from_millis(25));
    let start = Instant::now();
    assert!(!pace.due(start));
    pace.wrote();
    assert!(pace.due(start));
    let later = start + Duration::from_millis(100);
    pace.wrote();
    assert!(pace.due(later));
}

#[test]
fn a_burst_goes_out_once_per_gap() {
    let gap = Duration::from_millis(25);
    let mut pace = Pace::new(gap);
    let start = Instant::now();
    pace.wrote();
    assert!(pace.due(start));
    pace.wrote();
    assert!(!pace.due(start + Duration::from_millis(5)));
    pace.wrote();
    assert!(!pace.due(start + Duration::from_millis(20)));
    assert!(pace.due(start + gap));
    assert!(!pace.due(start + gap * 3));
}

#[test]
fn held_frames_wake_the_loop_when_due_without_the_queue() {
    let gap = Duration::from_millis(30);
    let mut pace = Pace::new(gap);
    let (tx, rx) = mpsc::sync_channel::<String>(4);
    pace.wrote();
    assert!(pace.due(Instant::now()));
    pace.wrote();
    tx.send("queued".into()).unwrap();
    let asleep = Instant::now();
    assert!(matches!(pace.wait(&rx), Woke::Tick));
    assert!(asleep.elapsed() < IDLE_TICK);
    assert_eq!(rx.try_recv().unwrap(), "queued");
}

#[test]
fn a_queued_frame_wakes_an_idle_loop() {
    let pace = Pace::new(Duration::from_millis(25));
    let (tx, rx) = mpsc::sync_channel::<String>(4);
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(20));
        tx.send("hello".into()).unwrap();
        std::thread::sleep(IDLE_TICK * 3);
    });
    let asleep = Instant::now();
    match pace.wait(&rx) {
        Woke::Frame(frame) => assert_eq!(frame, "hello"),
        _ => panic!("expected the frame"),
    }
    assert!(asleep.elapsed() < IDLE_TICK);
}

#[test]
fn a_frame_goes_at_once_just_after_the_other_end_sent_something() {
    let gap = Duration::from_millis(25);
    let mut pace = Pace::new(gap);
    let start = Instant::now();
    pace.wrote();
    assert!(pace.due(start));
    pace.hurry(start + Duration::from_millis(2), Duration::from_millis(300));
    pace.wrote();
    assert!(pace.due(start + Duration::from_millis(5)));
    pace.wrote();
    assert!(pace.due(start + Duration::from_millis(8)));
    pace.wrote();
    assert!(pace.due(start + Duration::from_millis(310)));
    pace.wrote();
    assert!(!pace.due(start + Duration::from_millis(315)));
    assert!(pace.due(start + Duration::from_millis(335)));
}

#[test]
fn a_shorter_hurry_never_cuts_a_longer_one_short() {
    let gap = Duration::from_millis(25);
    let mut pace = Pace::new(gap);
    let start = Instant::now();
    pace.wrote();
    assert!(pace.due(start));
    pace.hurry(start, Duration::from_millis(300));
    pace.hurry(start + Duration::from_millis(1), Duration::from_millis(10));
    pace.wrote();
    assert!(pace.due(start + Duration::from_millis(100)));
}

#[test]
fn a_hurry_lasts_its_span() {
    let mut pace = Pace::new(Duration::from_millis(25));
    let start = Instant::now();
    assert!(!pace.hurrying(start));
    pace.hurry(start, Duration::from_millis(300));
    assert!(pace.hurrying(start + Duration::from_millis(299)));
    assert!(!pace.hurrying(start + Duration::from_millis(300)));
}

#[test]
fn watching_again_puts_back_the_watch_read_timeout() {
    let (near, _far) = pair();
    let (tx, _rx) = mpsc::sync_channel(4);
    let watch = InboundWatch::start(&near, waking(tx)).unwrap();
    near.set_read_timeout(Some(Duration::from_millis(25))).unwrap();
    watch.resume();
    assert_eq!(watch.tcp.read_timeout().unwrap(), Some(WATCH_TICK));
}

#[test]
fn a_link_that_died_is_not_taken_for_a_quiet_one() {
    use io::ErrorKind::*;
    assert!(nothing_yet(WouldBlock));
    assert_eq!(nothing_yet(TimedOut), cfg!(windows));
    assert!(!nothing_yet(ConnectionReset));
}
