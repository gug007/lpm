// A phone's take, transcribed by this Mac's VoiceToText. The phone's mic records
// and streams what it hears (`dictateAudio`); VoiceToText turns it into text with
// the model the user picked, and its events go back as `dictation` frames, the
// same ones the desktop recorder draws from. VoiceToText sends a take's events
// only to the connection that started it, so each phone take holds a socket of
// its own and never touches the desktop's. Closing that socket cancels the take,
// which is how a phone that went away ends it. The phone keeps what was said, and
// sends the take again once it is back.
use super::RemoteWatch;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver, Sender, SyncSender};
use std::sync::{Arc, LazyLock, Mutex};

/// The phone may send `dictateStart`, `dictateAudio`, `dictateStop` and
/// `dictateCancel`. Offered only while an installed VoiceToText takes audio from
/// other apps; without one the phone uses its own recognizer.
pub(super) const FEATURE: &str = "dictation";

// One take per connection, under one key in the connection's `watches`, apart from
// the project names its git watches are keyed by. A take whose `hint` is "talk" is
// a sentence for Talk, and one with "project:<name>" a prompt or a note of that
// project: VoiceToText is told this Mac's project names to listen for.
const WATCH: &str = "dictation\u{0}";
#[cfg(target_os = "macos")]
const OUTDATED: &str = "Update VoiceToText to dictate from your phone.";
#[cfg(target_os = "macos")]
const START_ID: u64 = 1;
#[cfg(target_os = "macos")]
const STOP_ID: u64 = 2;

// Each phone's latest take, by device, to end it when that phone starts another. A
// phone that lost its link is back long before the old socket is given up as dead,
// and VoiceToText would refuse the take it sends again while the old one is open.
static LATEST: LazyLock<Mutex<HashMap<String, Latest>>> = LazyLock::new(Mutex::default);

struct Latest {
    stop: Arc<AtomicBool>,
    // Hangs up once the take has let go of VoiceToText.
    released: Receiver<()>,
}

// `Started` and `Over` come from VoiceToText's side of a take.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
enum Step {
    Audio(String),
    Stop,
    Started,
    Over,
}

// What a take's `hint` has VoiceToText listen for: every project's names, and
// first those of `project`, when the words are for one.
#[derive(Debug, PartialEq)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
struct Names {
    project: Option<String>,
}

impl Names {
    fn hinted(hint: &str) -> Option<Names> {
        if hint == "talk" {
            return Some(Names { project: None });
        }
        let project = hint.strip_prefix("project:")?.to_string();
        Some(Names {
            project: Some(project),
        })
    }
}

pub(super) struct Take {
    id: String,
    feed: Sender<Step>,
}

pub(super) fn available() -> bool {
    #[cfg(target_os = "macos")]
    {
        crate::voicetotext_api::takes_audio()
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}

/// Answer one of `dictateStart`, `dictateAudio`, `dictateStop`, `dictateCancel`.
pub(super) fn handle(
    out: &SyncSender<String>,
    app: &AppHandle,
    device_id: &str,
    watches: &mut HashMap<String, RemoteWatch>,
    t: &str,
    v: &Value,
) {
    let id = v.get("id").and_then(Value::as_str).unwrap_or_default();
    if t == "dictateStart" {
        let (feed, steps) = mpsc::channel();
        let (holding, released) = mpsc::channel();
        let stop = Arc::new(AtomicBool::new(false));
        let latest = Latest {
            stop: stop.clone(),
            released,
        };
        let turn = Turn {
            previous: end_previous(device_id, latest),
            _holding: holding,
        };
        let phone = Phone {
            id: id.to_string(),
            out: out.clone(),
        };
        let names = v
            .get("hint")
            .and_then(Value::as_str)
            .and_then(Names::hinted)
            .map(|names| (app.clone(), names));
        spawn_take(phone, names, feed.clone(), steps, stop.clone(), turn);
        let take = Take {
            id: id.to_string(),
            feed,
        };
        watches.insert(
            WATCH.to_string(),
            RemoteWatch {
                stop,
                take: Some(take),
                ..Default::default()
            },
        );
        return;
    }
    let Some(take) = watches
        .get(WATCH)
        .and_then(|w| w.take.as_ref())
        .filter(|take| take.id == id)
    else {
        return;
    };
    match t {
        "dictateAudio" => {
            let pcm = v.get("pcm").and_then(Value::as_str).unwrap_or_default();
            let _ = take.feed.send(Step::Audio(pcm.to_string()));
        }
        "dictateStop" => {
            let _ = take.feed.send(Step::Stop);
        }
        _ => end(watches),
    }
}

fn end(watches: &mut HashMap<String, RemoteWatch>) {
    if let Some(w) = watches.remove(WATCH) {
        w.stop.store(true, Ordering::SeqCst);
    }
}

fn end_previous(device_id: &str, take: Latest) -> Option<Receiver<()>> {
    let mut latest = LATEST.lock().unwrap_or_else(|e| e.into_inner());
    let previous = latest.insert(device_id.to_string(), take)?;
    previous.stop.store(true, Ordering::SeqCst);
    Some(previous.released)
}

// A take's place after the phone's last one: dropping it lets the next take start.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
struct Turn {
    previous: Option<Receiver<()>>,
    _holding: Sender<()>,
}

impl Turn {
    #[cfg(target_os = "macos")]
    fn wait(&self) {
        // Longer than a take can sit in one write to VoiceToText.
        const LIMIT: std::time::Duration = std::time::Duration::from_secs(3);
        if let Some(previous) = &self.previous {
            let _ = previous.recv_timeout(LIMIT);
        }
    }
}

struct Phone {
    id: String,
    out: SyncSender<String>,
}

impl Phone {
    // A worker's own thread holds the frame back rather than dropping it: a phone
    // that is still connected is waiting on this.
    fn report(&self, mut event: Value) {
        event["t"] = json!("dictation");
        event["id"] = json!(self.id);
        let _ = self.out.send(event.to_string());
    }

    fn refuse(&self, code: &str, message: &str) {
        self.report(json!({ "event": "error", "code": code, "message": message }));
    }
}

#[cfg(not(target_os = "macos"))]
fn spawn_take(
    phone: Phone,
    _: Option<(AppHandle, Names)>,
    _: Sender<Step>,
    _: Receiver<Step>,
    _: Arc<AtomicBool>,
    _: Turn,
) {
    phone.refuse(
        "unavailable",
        "Voice dictation is not available on this platform",
    );
}

// The names a take is likely to hold: this Mac's projects and its open agent
// tabs, as Talk's planner will match them, those of the project it's for first.
#[cfg(target_os = "macos")]
fn vocabulary(app: &AppHandle, names: &Names) -> Vec<String> {
    let projects = crate::talkplan::local_projects(app);
    crate::talkplan::vocabulary_for(app, &projects, names.project.as_deref())
}

#[cfg(target_os = "macos")]
fn spawn_take(
    phone: Phone,
    names: Option<(AppHandle, Names)>,
    feed: Sender<Step>,
    steps: Receiver<Step>,
    stop: Arc<AtomicBool>,
    turn: Turn,
) {
    use crate::voicetotext_api::{self as api, Unavailable};
    std::thread::spawn(move || {
        turn.wait();
        match api::open() {
            Ok(stream) => {
                let vocabulary = names
                    .map(|(app, names)| vocabulary(&app, &names))
                    .unwrap_or_default();
                run_take(stream, phone, &vocabulary, feed, steps, stop)
            }
            Err(Unavailable::NotInstalled) => {
                phone.refuse("unavailable", "VoiceToText is not installed.")
            }
            Err(Unavailable::Legacy) => phone.refuse("unavailable", OUTDATED),
            Err(Unavailable::Failed(message)) => phone.refuse("unavailable", &message),
        }
    });
}

#[cfg(target_os = "macos")]
fn run_take(
    stream: crate::ipc::UnixStream,
    phone: Phone,
    vocabulary: &[String],
    feed: Sender<Step>,
    steps: Receiver<Step>,
    stop: Arc<AtomicBool>,
) {
    let Ok(events) = stream.try_clone() else {
        return phone.refuse("unavailable", "Could not reach VoiceToText.");
    };
    let stopped = stop.clone();
    std::thread::spawn(move || read_events(events, phone, feed, stopped));
    write_steps(&stream, vocabulary, &steps, &stop);
    let _ = stream.shutdown(std::net::Shutdown::Both);
}

// Audio waits here until VoiceToText says it is recording, which can take as long
// as launching it and loading its model, so the phone can start talking at once.
#[cfg(target_os = "macos")]
fn write_steps(
    mut stream: &crate::ipc::UnixStream,
    vocabulary: &[String],
    steps: &Receiver<Step>,
    stop: &AtomicBool,
) {
    use std::io::Write;
    use std::sync::mpsc::RecvTimeoutError;
    use std::time::Duration;
    const POLL: Duration = Duration::from_millis(100);
    const WRITE_TIMEOUT: Duration = Duration::from_secs(2);

    let _ = stream.set_write_timeout(Some(WRITE_TIMEOUT));
    let audio = |pcm: &str| json!({ "method": "audio", "params": { "pcm": pcm } }).to_string();
    let halt = json!({ "id": STOP_ID, "method": "stop" }).to_string();
    let params = crate::voicetotext_api::start_params("lpm-phone", vocabulary);
    let begin = json!({ "id": START_ID, "method": "startStream", "params": params });
    if writeln!(stream, "{begin}").is_err() {
        return;
    }
    let mut waiting = Vec::new();
    let mut started = false;
    let mut stopping = false;
    while !stop.load(Ordering::SeqCst) {
        match steps.recv_timeout(POLL) {
            Ok(Step::Audio(pcm)) => waiting.push(audio(&pcm)),
            Ok(Step::Stop) => stopping = true,
            Ok(Step::Started) => started = true,
            Ok(Step::Over) | Err(RecvTimeoutError::Disconnected) => return,
            Err(RecvTimeoutError::Timeout) => continue,
        }
        if !started {
            continue;
        }
        if std::mem::take(&mut stopping) {
            waiting.push(halt.clone());
        }
        for line in waiting.drain(..) {
            if writeln!(stream, "{line}").is_err() {
                return;
            }
        }
    }
}

// Forwards the take's events to the phone until it ends: every take ends with
// `state: idle`, so a socket that closes first means VoiceToText went away.
#[cfg(target_os = "macos")]
fn read_events(
    stream: crate::ipc::UnixStream,
    phone: Phone,
    feed: Sender<Step>,
    stop: Arc<AtomicBool>,
) {
    use crate::voicetotext_api::translate;
    use std::io::{BufRead, BufReader};

    let mut ended = false;
    for line in BufReader::new(stream).lines() {
        let Ok(line) = line else { break };
        let Ok(msg) = serde_json::from_str::<Value>(&line) else {
            continue;
        };
        let method = (msg.get("id").and_then(Value::as_u64) == Some(START_ID)).then_some("start");
        let Some(event) = translate(&msg, method) else {
            continue;
        };
        let kind = event["event"].as_str().unwrap_or_default();
        if kind == "started" {
            let _ = feed.send(Step::Started);
        }
        ended = kind == "state" && event["state"] == "idle";
        if ended {
            break;
        }
        if kind == "error" && event["code"] == "unknown_method" {
            phone.refuse("unavailable", OUTDATED);
        } else {
            phone.report(event);
        }
    }
    if !ended && !stop.load(Ordering::SeqCst) {
        phone.refuse(
            "disconnected",
            "VoiceToText quit before the transcript was ready.",
        );
    }
    let _ = feed.send(Step::Over);
}

#[cfg(all(test, target_os = "macos"))]
#[path = "dictation_tests.rs"]
mod tests;
