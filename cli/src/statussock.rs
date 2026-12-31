//! Query the running desktop app's unix-socket status server (socketsrv.rs).
//! Protocol: connect to `~/.lpm/lpm.sock`, write one `list_status <project>\n`
//! line, read one line back — a JSON array of status entries. Any failure
//! (socket absent, app not running, timeout, error reply) degrades to None so
//! the CLI still renders everything else.

use crate::agentkind::AgentKind;
use net::UnixStream;
use serde::Deserialize;
use serde_json::json;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::Path;
use std::time::Duration;

/// The app's sockets are path-addressed AF_UNIX on every platform (Windows 10
/// 1803+ has it too); only the type behind the name differs.
pub mod net {
    #[cfg(unix)]
    pub use std::os::unix::net::UnixStream;
    #[cfg(windows)]
    pub use uds_windows::UnixStream;

    #[cfg(all(test, unix))]
    pub use std::os::unix::net::UnixListener;
    #[cfg(all(test, windows))]
    pub use uds_windows::UnixListener;
}

/// A per-pane agent status row, matching `status.rs`'s `StatusEntry` JSON.
#[derive(Deserialize, Clone, Default)]
pub struct StatusEntry {
    pub key: String,
    pub value: String,
    #[serde(default)]
    pub icon: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub priority: i64,
    #[serde(default)]
    pub timestamp: i64,
    #[serde(rename = "agentPID", default)]
    pub agent_pid: i64,
    #[serde(rename = "paneID", default)]
    pub pane_id: String,
    /// When a Running turn stopped beside background shells it waits on: the
    /// agent sits paused, not working. 0 otherwise.
    #[serde(rename = "pausedAt", default)]
    pub paused_at: i64,
    /// What those shells are doing, as the agent described each.
    #[serde(default)]
    pub shells: Vec<String>,
    /// When the agent took the turn up, and when it finished it. 0 when unknown,
    /// and an end only once it has one.
    #[serde(rename = "turnStart", default)]
    pub turn_start: i64,
    #[serde(rename = "endedAt", default)]
    pub ended_at: i64,
    /// What the agent's tab is called. None from an app too old to say.
    #[serde(default)]
    pub tab: Option<String>,
}

impl StatusEntry {
    /// A Running turn that stopped beside background shells and sits idle
    /// until one ends: not finished, and not at work either.
    pub fn paused(&self) -> bool {
        self.value == "Running" && self.paused_at > 0 && !self.shells.is_empty()
    }

    /// `waiting on: …`, naming the shells a paused turn waits on.
    pub fn waiting_on(&self) -> Option<String> {
        self.paused()
            .then(|| format!("waiting on: {}", self.shells.join(" · ")))
    }

    /// Adds who it is, its turn, and when that paused and what it waits on, if
    /// it did, to its JSON.
    pub fn add_details(&self, status: &mut serde_json::Value) {
        let at = |ms: i64| (ms > 0).then_some(ms);
        status["tab"] = json!(self.tab);
        status["agent"] = json!(AgentKind::of_key(&self.key).map(AgentKind::id));
        status["turnStart"] = json!(at(self.turn_start));
        status["endedAt"] = json!(at(self.ended_at));
        if self.paused() {
            status["pausedAt"] = json!(self.paused_at);
            status["shells"] = json!(self.shells);
        }
    }
}

/// Timeout for a control round-trip. Longer than `ping`/`list_status`'s 2s
/// fast-fail because a verb like `start_project` waits for the panes to spawn
/// before the app replies.
pub const REQUEST_TIMEOUT: Duration = Duration::from_secs(15);

/// Quote a token for a socket command line so the server's shell_split returns
/// it verbatim: wrap in single quotes and emit an embedded single quote as
/// `'"'"'` (close the span, carry the quote in a double-quoted span, reopen) —
/// adjacent quoted spans merge back into one token. Newlines are the one thing
/// the line-framed protocol cannot carry: free text travels as `--<name>-hex`
/// (see [`text_opt`]) and identifier-ish args go through [`checked_arg`].
pub fn quote_arg(s: &str) -> String {
    format!("'{}'", s.replace('\'', r#"'"'"'"#))
}

/// Quote an identifier-ish argument, refusing values the protocol cannot carry:
/// an embedded newline would end the command line early and the remainder would
/// execute as its own socket verb, so fail loudly instead of sending a corrupt
/// line. `what` names the argument in the error.
pub fn checked_arg(what: &str, s: &str) -> Result<String, String> {
    if s.contains('\n') || s.contains('\r') {
        return Err(format!("{what} must not contain newlines"));
    }
    Ok(quote_arg(s))
}

/// Hex-encode UTF-8 text for a `--<name>-hex` option — the transport for free
/// text that must survive shell_split byte-for-byte (same encoding as the
/// `--message-hex` / `--payload-hex` precedents).
pub fn hex_encode(text: impl AsRef<[u8]>) -> String {
    let digit = |half: u8| char::from_digit(half.into(), 16).unwrap_or('0');
    text.as_ref()
        .iter()
        .flat_map(|byte| [digit(byte >> 4), digit(byte & 15)])
        .collect()
}

/// One-line-safe plain rendering of free text for apps that predate the
/// `--<name>-hex` transport: newlines flatten to spaces, quotes survive via
/// [`quote_arg`]. Current apps ignore this copy in favor of the exact hex twin.
pub fn legacy_text(s: &str) -> String {
    quote_arg(&s.replace(['\n', '\r'], " "))
}

/// Render a free-text option as ` --<name>=<legacy> --<name>-hex=<hex>`: the
/// plain copy keeps older apps working (lossy only across newlines), the hex
/// copy is byte-exact and wins on current apps.
pub fn text_opt(name: &str, value: &str) -> String {
    format!(
        " --{name}={} --{name}-hex={}",
        legacy_text(value),
        hex_encode(value)
    )
}

/// Send one command line and return its single-line reply (trailing newline
/// trimmed). `Err` only on transport failure (socket absent, timeout); an
/// `ERROR: ...` reply from the app is still `Ok` — the caller interprets it.
pub fn request(socket_path: &Path, line: &str) -> Result<String, String> {
    request_within(socket_path, line, REQUEST_TIMEOUT)
}

/// [`request`] for a verb that can take longer than a control round trip.
pub fn request_within(socket_path: &Path, line: &str, timeout: Duration) -> Result<String, String> {
    let mut stream = UnixStream::connect(socket_path).map_err(|e| e.to_string())?;
    let _ = stream.set_read_timeout(Some(timeout));
    let _ = stream.set_write_timeout(Some(timeout));
    writeln!(stream, "{line}").map_err(|e| e.to_string())?;
    stream.flush().map_err(|e| e.to_string())?;
    let mut reader = BufReader::new(stream);
    let mut reply = String::new();
    let unanswered = |why: String| {
        format!("{why}, so it's unknown whether this was done — check with `lpm list` before trying again")
    };
    match reader.read_line(&mut reply) {
        Ok(_) if reply.ends_with('\n') => Ok(reply.trim_end().to_string()),
        Ok(_) => Err(unanswered("the lpm app closed the connection without answering".into())),
        Err(e) if waited_out(&e) => Err(unanswered(format!(
            "the lpm app didn't answer within {}s",
            timeout.as_secs()
        ))),
        Err(e) => Err(e.to_string()),
    }
}

fn waited_out(e: &std::io::Error) -> bool {
    matches!(
        e.kind(),
        std::io::ErrorKind::WouldBlock | std::io::ErrorKind::TimedOut
    )
}

/// Read timeout for a streaming request. Generous: a duplicate that reinstalls
/// dependencies, or runs its project's setup script (held to 30 minutes), can
/// go that long between lines.
const STREAM_TIMEOUT: Duration = Duration::from_secs(40 * 60);

/// Like [`request`], but for the streaming `duplicate_project` verb: `on_line`
/// is invoked with the payload of each `PROGRESS <done> <total> <name>` line
/// (the text after `PROGRESS `), and the first non-PROGRESS line (the final
/// JSON) is returned.
pub fn request_lines(
    socket_path: &Path,
    line: &str,
    on_line: impl FnMut(&str),
) -> Result<String, String> {
    request_open(socket_path, line, on_line).map(|(reply, _)| reply)
}

/// [`request_lines`], keeping the connection for what comes after the reply.
pub fn request_open(
    socket_path: &Path,
    line: &str,
    on_line: impl FnMut(&str),
) -> Result<(String, UnixStream), String> {
    let mut stream = UnixStream::connect(socket_path).map_err(|e| e.to_string())?;
    let _ = stream.set_read_timeout(Some(STREAM_TIMEOUT));
    let _ = stream.set_write_timeout(Some(STREAM_TIMEOUT));
    writeln!(stream, "{line}").map_err(|e| e.to_string())?;
    stream.flush().map_err(|e| e.to_string())?;
    read_reply(stream, on_line)
}

/// The next reply on `stream`, as [`request_lines`] reads one.
pub fn read_reply(
    stream: UnixStream,
    mut on_line: impl FnMut(&str),
) -> Result<(String, UnixStream), String> {
    let mut reader = BufReader::new(stream);
    for l in reader.by_ref().lines() {
        let l = l.map_err(|e| e.to_string())?;
        if let Some(rest) = l.strip_prefix("PROGRESS ") {
            on_line(rest);
            continue;
        }
        return Ok((l, reader.into_inner()));
    }
    Err("connection closed before a final reply".to_string())
}

/// Whether the app's window is up to open and change tabs. The app answers
/// `ping` without it. None from an app too old to say.
pub fn window_ready(socket_path: &Path) -> Option<bool> {
    let reply = request_within(socket_path, "window_ready", Duration::from_secs(2)).ok()?;
    let reply: serde_json::Value = serde_json::from_str(&reply).ok()?;
    reply.get("ready")?.as_bool()
}

/// How the app's status server answers a `ping`.
#[derive(Debug, PartialEq)]
pub enum Reach {
    Up,
    /// Nothing serves the socket: the app isn't running.
    Down,
    /// This shell may not connect to it, as in a sandbox: whether the app runs
    /// is unknown.
    Blocked,
    /// It took the connection but said nothing in time: running, and too busy
    /// (or the whole machine is) to answer.
    Silent,
}

/// Whether the app's status server is reachable: send `ping`, expect a `PONG`
/// line within `wait`. Distinguishes "app not running" from "app running, no
/// statuses" — a distinction `list_status`'s `None` cannot make on its own.
pub fn reach(socket_path: &Path, wait: Duration) -> Reach {
    let timed_out = |e: std::io::Error| match waited_out(&e) {
        true => Reach::Silent,
        false => Reach::Down,
    };
    let mut stream = match UnixStream::connect(socket_path) {
        Ok(stream) => stream,
        Err(e) => return unreached(&e),
    };
    let _ = stream.set_read_timeout(Some(wait));
    let _ = stream.set_write_timeout(Some(wait));
    if let Err(e) = writeln!(stream, "ping").and_then(|_| stream.flush()) {
        return timed_out(e);
    }
    let mut line = String::new();
    match BufReader::new(stream).read_line(&mut line) {
        Ok(_) if line.trim() == "PONG" => Reach::Up,
        Ok(_) => Reach::Down,
        Err(e) => timed_out(e),
    }
}

/// What a connection that couldn't be made says about the app.
fn unreached(e: &std::io::Error) -> Reach {
    match e.kind() {
        std::io::ErrorKind::PermissionDenied => Reach::Blocked,
        _ => Reach::Down,
    }
}

/// Whether this shell may not connect to `socket_path` at all.
pub fn blocked(socket_path: &Path) -> bool {
    UnixStream::connect(socket_path).is_err_and(|e| unreached(&e) == Reach::Blocked)
}

/// [`reach`] for a caller that asks again soon.
pub fn ping(socket_path: &Path) -> bool {
    reach(socket_path, Duration::from_secs(2)) == Reach::Up
}

/// Query `list_status <project>`. `Ok(None)` when the app isn't reachable (no
/// live status), `Ok(Some(_))` on a parsed reply, `Err` only on a malformed but
/// present reply (still non-fatal to callers, who may treat it as None).
pub fn list_status(socket_path: &Path, project: &str) -> Option<Vec<StatusEntry>> {
    let mut stream = UnixStream::connect(socket_path).ok()?;
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(2)));
    // The command line is shell-split by the server; single-quote the project so
    // a name with spaces stays one token (mirrors how hooks quote it).
    writeln!(stream, "list_status {}", quote_arg(project)).ok()?;
    stream.flush().ok()?;
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    let line = line.trim();
    if line.is_empty() || line.starts_with("ERROR") {
        return None;
    }
    serde_json::from_str::<Vec<StatusEntry>>(line).ok()
}

/// Mirrors the server's `hex_decode` for `--<name>-hex` round-trip tests.
#[cfg(test)]
pub(crate) fn hex_decode(value: &str) -> Option<String> {
    if value.len() % 2 != 0 {
        return None;
    }
    let bytes: Option<Vec<_>> = value
        .as_bytes()
        .chunks_exact(2)
        .map(|pair| {
            std::str::from_utf8(pair)
                .ok()
                .and_then(|pair| u8::from_str_radix(pair, 16).ok())
        })
        .collect();
    String::from_utf8(bytes?).ok()
}

#[cfg(test)]
mod tests {
    use super::net::UnixListener;
    use super::*;

    /// Mirrors the desktop server's `shell_split` (socketsrv.rs) so quoting
    /// round-trips are verified against the real grammar: quotes toggle state,
    /// adjacent quoted spans merge into one token, no escapes.
    fn shell_split(s: &str) -> Vec<String> {
        let mut parts = Vec::new();
        let mut current = String::new();
        let (mut in_single, mut in_double) = (false, false);
        for r in s.chars() {
            if r == '\'' && !in_double {
                in_single = !in_single;
            } else if r == '"' && !in_single {
                in_double = !in_double;
            } else if r == ' ' && !in_single && !in_double {
                if !current.is_empty() {
                    parts.push(std::mem::take(&mut current));
                }
            } else {
                current.push(r);
            }
        }
        if !current.is_empty() {
            parts.push(current);
        }
        parts
    }

    #[test]
    fn quote_arg_survives_shell_split() {
        for s in [
            "ab",
            "my proj",
            "a'b",
            r#"he said "hi""#,
            r#"it's "fine" now"#,
            "find . -name '*.tmp' -delete",
        ] {
            assert_eq!(shell_split(&format!("verb {}", quote_arg(s))), ["verb", s]);
        }
    }

    #[test]
    fn checked_arg_rejects_newlines_and_names_the_argument() {
        let err = checked_arg("project name", "a\nstop_project x").unwrap_err();
        assert!(err.contains("project name"));
        assert!(checked_arg("pane id", "a\rb").is_err());
        assert_eq!(checked_arg("project name", "my proj").unwrap(), "'my proj'");
    }

    #[test]
    fn text_opt_round_trips_quotes_and_newlines_via_hex() {
        let prompt = "fix 'this' and \"that\"\nsecond line\nstop_project x";
        let line = format!("run_task {}{}", quote_arg("proj"), text_opt("prompt", prompt));
        // One physical line: nothing for the server to mis-dispatch.
        assert!(!line.contains('\n'));
        let parts = shell_split(&line);
        let hex = parts
            .iter()
            .find_map(|p| p.strip_prefix("--prompt-hex="))
            .unwrap();
        assert_eq!(hex_decode(hex).unwrap(), prompt);
        // The legacy plain twin is one flattened token for pre-hex apps.
        let plain = parts.iter().find_map(|p| p.strip_prefix("--prompt=")).unwrap();
        assert_eq!(plain, "fix 'this' and \"that\" second line stop_project x");
    }

    #[test]
    fn hex_encode_matches_the_message_hex_precedent() {
        assert_eq!(hex_encode("don't"), "646f6e2774");
        assert_eq!(hex_decode(&hex_encode("")).as_deref(), Some(""));
    }

    #[test]
    fn an_app_too_busy_to_answer_is_not_taken_for_one_that_is_closed() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.sock");
        let wait = Duration::from_millis(50);
        assert_eq!(reach(&path, wait), Reach::Down);
        let listener = UnixListener::bind(&path).unwrap();
        assert_eq!(reach(&path, wait), Reach::Silent);
        drop(listener);
        assert_eq!(reach(&path, wait), Reach::Down);
    }

    #[test]
    fn a_connection_this_shell_may_not_make_is_not_a_closed_app() {
        use std::io::ErrorKind;
        assert_eq!(unreached(&ErrorKind::PermissionDenied.into()), Reach::Blocked);
        assert_eq!(unreached(&ErrorKind::ConnectionRefused.into()), Reach::Down);
        assert_eq!(unreached(&ErrorKind::NotFound.into()), Reach::Down);
        #[cfg(unix)]
        assert_eq!(
            unreached(&std::io::Error::from_raw_os_error(libc::EPERM)),
            Reach::Blocked,
            "what a sandbox answers"
        );
        let dir = tempfile::tempdir().unwrap();
        assert!(!blocked(&dir.path().join("none.sock")));
    }

    #[test]
    fn request_round_trips_a_line() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.sock");
        let listener = UnixListener::bind(&path).unwrap();
        let server = std::thread::spawn(move || {
            let (stream, _) = listener.accept().unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut got = String::new();
            reader.read_line(&mut got).unwrap();
            let mut w = stream;
            writeln!(w, "OK").unwrap();
            got.trim_end().to_string()
        });
        let reply = request(&path, "start_project 'x'").unwrap();
        assert_eq!(reply, "OK");
        assert_eq!(server.join().unwrap(), "start_project 'x'");
    }

    fn answer_with(reply: &'static [u8], timeout: Duration) -> Result<String, String> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.sock");
        let listener = UnixListener::bind(&path).unwrap();
        let (asked, done) = std::sync::mpsc::channel::<()>();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut got = String::new();
            BufReader::new(stream.try_clone().unwrap())
                .read_line(&mut got)
                .unwrap();
            stream.write_all(reply).unwrap();
            if reply == b"..." {
                let _ = done.recv();
            }
        });
        let answer = request_within(&path, "stop_project 'x'", timeout);
        drop(asked);
        server.join().unwrap();
        answer
    }

    #[test]
    fn an_app_that_quits_before_answering_is_not_a_yes() {
        let long = Duration::from_secs(5);
        for cut_off in [&b""[..], b"OK"] {
            let error = answer_with(cut_off, long).unwrap_err();
            assert!(error.contains("closed the connection"), "{error}");
        }
        assert_eq!(answer_with(b"\n", long).as_deref(), Ok(""));
        assert_eq!(answer_with(b"OK\n", long).as_deref(), Ok("OK"));
    }

    #[test]
    fn an_answer_that_never_comes_says_so_in_words() {
        let error = answer_with(b"...", Duration::from_millis(50)).unwrap_err();
        assert!(error.contains("didn't answer within"), "{error}");
        assert!(!error.contains("os error"), "{error}");
    }

    #[test]
    fn request_lines_streams_progress_then_returns_final() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.sock");
        let listener = UnixListener::bind(&path).unwrap();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut got = String::new();
            reader.read_line(&mut got).unwrap();
            writeln!(stream, "PROGRESS 1 2 copyA").unwrap();
            writeln!(stream, "PROGRESS 2 2 copyB").unwrap();
            writeln!(stream, r#"{{"ok":true,"names":["copyA","copyB"]}}"#).unwrap();
        });
        let mut progress: Vec<String> = Vec::new();
        let final_line = request_lines(&path, "duplicate_project 'x' --count=2", |p| {
            progress.push(p.to_string())
        })
        .unwrap();
        assert_eq!(progress, ["1 2 copyA", "2 2 copyB"]);
        assert!(final_line.contains("\"ok\":true"));
        server.join().unwrap();
    }
}
