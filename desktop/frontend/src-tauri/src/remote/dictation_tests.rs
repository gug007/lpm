use super::*;
use crate::ipc::UnixStream;
use std::io::{BufRead, BufReader, Write};
use std::time::Duration;

struct Harness {
    voice: BufReader<UnixStream>,
    feed: Sender<Step>,
    phone: Receiver<String>,
    stop: Arc<AtomicBool>,
}

// Runs a take's two threads against a stand-in for VoiceToText.
fn take() -> Harness {
    take_hinting(Vec::new())
}

fn take_hinting(vocabulary: Vec<String>) -> Harness {
    let (ours, voice) = UnixStream::pair().unwrap();
    voice
        .set_read_timeout(Some(Duration::from_secs(5)))
        .unwrap();
    let (feed, steps) = mpsc::channel();
    let (out, phone) = mpsc::sync_channel(16);
    let stop = Arc::new(AtomicBool::new(false));
    let caller = Phone {
        id: "take".to_string(),
        out,
    };
    let (events, stopped) = (feed.clone(), stop.clone());
    std::thread::spawn(move || run_take(ours, caller, &vocabulary, events, steps, stopped));
    Harness {
        voice: BufReader::new(voice),
        feed,
        phone,
        stop,
    }
}

impl Harness {
    fn request(&mut self) -> Value {
        let mut line = String::new();
        self.voice.read_line(&mut line).unwrap();
        serde_json::from_str(&line).unwrap()
    }

    fn answer(&mut self, msg: Value) {
        writeln!(self.voice.get_mut(), "{msg}").unwrap();
    }

    fn frame(&self) -> Value {
        let frame = self.phone.recv_timeout(Duration::from_secs(5)).unwrap();
        serde_json::from_str(&frame).unwrap()
    }
}

#[test]
fn audio_waits_for_recording_and_keeps_its_order() {
    let mut h = take();
    assert_eq!(h.request()["method"], "startStream");
    h.feed.send(Step::Audio("one".into())).unwrap();
    h.feed.send(Step::Stop).unwrap();
    h.answer(json!({ "id": 1, "ok": true, "result": { "model": { "name": "Parakeet" } } }));
    assert_eq!(h.frame()["event"], "started");
    assert_eq!(h.request()["params"]["pcm"], "one");
    assert_eq!(h.request()["method"], "stop");
}

#[test]
fn a_plain_take_hints_nothing() {
    let mut h = take();
    assert_eq!(h.request()["params"], json!({ "client": "lpm-phone" }));
}

#[test]
fn a_talk_take_hints_its_words() {
    let mut h = take_hinting(vec!["glimpse2".into(), "api".into()]);
    let params = &h.request()["params"];
    assert_eq!(params["client"], "lpm-phone");
    assert_eq!(params["vocabulary"], json!(["glimpse2", "api"]));
}

#[test]
fn events_reach_the_phone_named_for_the_take() {
    let mut h = take();
    h.request();
    h.answer(json!({ "event": "transcript", "text": "hello", "duration": 1.5 }));
    let frame = h.frame();
    assert_eq!(frame["t"], "dictation");
    assert_eq!(frame["id"], "take");
    assert_eq!(frame["event"], "transcript");
    assert_eq!(frame["text"], "hello");
}

#[test]
fn a_refused_start_reaches_the_phone_and_ends_the_take() {
    let mut h = take();
    h.request();
    h.answer(json!({ "id": 1, "ok": false, "error": { "code": "busy", "message": "Busy." } }));
    h.answer(json!({ "event": "state", "state": "idle" }));
    assert_eq!(h.frame()["code"], "busy");
    let mut line = String::new();
    assert_eq!(
        h.voice.read_line(&mut line).unwrap(),
        0,
        "the socket closes"
    );
}

#[test]
fn an_older_voicetotext_is_told_apart() {
    let mut h = take();
    h.request();
    let unknown = json!({ "code": "unknown_method", "message": "Unknown method." });
    h.answer(json!({ "id": 1, "ok": false, "error": unknown }));
    let frame = h.frame();
    assert_eq!(frame["code"], "unavailable");
    assert_eq!(frame["message"], OUTDATED);
}

#[test]
fn voicetotext_quitting_mid_take_is_reported() {
    let mut h = take();
    h.request();
    h.voice
        .get_ref()
        .shutdown(std::net::Shutdown::Both)
        .unwrap();
    assert_eq!(h.frame()["code"], "disconnected");
}

#[test]
fn stopping_closes_the_socket_without_a_report() {
    let mut h = take();
    h.request();
    h.stop.store(true, Ordering::SeqCst);
    let mut line = String::new();
    assert_eq!(
        h.voice.read_line(&mut line).unwrap(),
        0,
        "the socket closes"
    );
    assert!(h.phone.recv_timeout(Duration::from_millis(200)).is_err());
}
