use crate::termclient;
use crate::termhosted::{self, Meta, Parts};
use crate::termproto::Request;
use portable_pty::CommandBuilder;
use std::io::{Read, Write};
use std::time::{Duration, Instant};

fn sh(script: &str) -> CommandBuilder {
    let mut command = CommandBuilder::new("/bin/sh");
    command.args(["-c", script]);
    command
}

fn meta(project: &str) -> Meta {
    Meta {
        project: project.into(),
        remote: false,
        claude_account: None,
        codex_account: None,
        quick: false,
    }
}

/// Read until `needle` shows up, returning everything read; panics after a while.
fn read_until(parts: &mut Parts, needle: &str) -> String {
    let deadline = Instant::now() + Duration::from_secs(15);
    let mut seen = Vec::new();
    let mut buf = [0u8; 4096];
    while !String::from_utf8_lossy(&seen).contains(needle) {
        assert!(
            Instant::now() < deadline,
            "never saw {needle:?} in {:?}",
            String::from_utf8_lossy(&seen)
        );
        match parts.reader.read(&mut buf) {
            Ok(0) | Err(_) => panic!("the stream ended before {needle:?}"),
            Ok(n) => seen.extend_from_slice(&buf[..n]),
        }
    }
    String::from_utf8_lossy(&seen).into_owned()
}

fn listed(id: &str) -> bool {
    termclient::list().unwrap().iter().any(|t| t.id == id)
}

fn eventually(what: &str, mut done: impl FnMut() -> bool) {
    let deadline = Instant::now() + Duration::from_secs(15);
    while !done() {
        assert!(Instant::now() < deadline, "{what}");
        std::thread::sleep(Duration::from_millis(20));
    }
}

fn kill(id: &str) {
    let _ = termclient::query(&Request::Kill { id: id.into() });
}

#[test]
fn a_hosted_terminal_streams_output_and_takes_keys() {
    let id = "hostedtest-keys-1";
    let mut parts = termhosted::spawn(id, &meta("keys"), sh("echo ready; cat"), 80, 24).unwrap();
    read_until(&mut parts, "ready");
    parts.writer.write_all(b"ping\n").unwrap();
    read_until(&mut parts, "ping");
    assert!(parts.child.process_id().is_some());
    kill(id);
    let mut buf = [0u8; 1024];
    while parts.reader.read(&mut buf).unwrap() > 0 {}
    assert!(
        parts.child.try_wait().unwrap().is_some(),
        "the end came with the stream's"
    );
    eventually("a killed terminal is forgotten", || !listed(id));
}

#[test]
fn a_terminal_gets_the_umask_lpm_runs_with_not_the_hosts_own() {
    let _ = super::UMASK.set(0o027);
    let id = "hostedtest-umask-1";
    let mut parts = termhosted::spawn(id, &meta("umask"), sh("umask; sleep 30"), 80, 24).unwrap();
    read_until(&mut parts, "0027");
    kill(id);
}

#[test]
fn a_terminal_keeps_running_with_nobody_attached_and_replays_what_was_missed() {
    let id = "hostedtest-detach-1";
    let script = "echo before; read line; echo after-$line; sleep 30";
    let mut first = termhosted::spawn(id, &meta("detach"), sh(script), 80, 24).unwrap();
    read_until(&mut first, "before");
    drop(first);
    std::thread::sleep(Duration::from_millis(100));
    assert!(listed(id), "the terminal outlived its app");

    let info = termclient::list()
        .unwrap()
        .into_iter()
        .find(|t| t.id == id)
        .unwrap();
    assert_eq!(
        serde_json::from_value::<Meta>(info.meta).unwrap(),
        meta("detach")
    );
    let mut back = termhosted::open(id, None, 80, 24).unwrap();
    let missed = termhosted::replay(id, back.offset, 64 * 1024).unwrap();
    assert!(missed.contains("before"), "{missed:?}");
    back.writer.write_all(b"x1\n").unwrap();
    let live = read_until(&mut back, "after-x1");
    assert!(
        !live.contains("before"),
        "the live stream starts where the replay ends"
    );
    kill(id);
}

#[test]
fn an_attachment_from_an_offset_gets_exactly_the_bytes_after_it() {
    let id = "hostedtest-offset-1";
    let mut parts =
        termhosted::spawn(id, &meta("offset"), sh("printf abc; sleep 30"), 80, 24).unwrap();
    read_until(&mut parts, "abc");
    drop(parts);
    let mut again = termhosted::open(id, Some(1), 80, 24).unwrap();
    assert_eq!(again.offset, 1);
    let text = read_until(&mut again, "bc");
    assert!(text.starts_with("bc"), "{text:?}");
    kill(id);
}

#[test]
fn an_ended_program_reports_its_code_and_leaves_the_host() {
    let id = "hostedtest-exit-1";
    let mut parts = termhosted::spawn(id, &meta("exit"), sh("echo bye; exit 3"), 80, 24).unwrap();
    let mut buf = [0u8; 1024];
    while parts.reader.read(&mut buf).unwrap() > 0 {}
    assert_eq!(parts.child.wait().unwrap().exit_code(), 3);
    eventually("an ended terminal is forgotten", || !listed(id));
}

#[test]
fn a_program_that_ends_while_nobody_is_attached_is_forgotten() {
    let id = "hostedtest-gone-1";
    let parts = termhosted::spawn(id, &meta("gone"), sh("sleep 0.3"), 80, 24).unwrap();
    drop(parts);
    eventually("an unwatched ended terminal is forgotten", || !listed(id));
    assert!(termhosted::open(id, None, 80, 24).is_err());
}

#[test]
fn a_size_set_from_the_app_reaches_the_program() {
    let id = "hostedtest-size-1";
    let script = "read go; stty size; sleep 30";
    let mut parts = termhosted::spawn(id, &meta("size"), sh(script), 80, 24).unwrap();
    parts
        .master
        .resize(portable_pty::PtySize {
            rows: 33,
            cols: 101,
            pixel_width: 0,
            pixel_height: 0,
        })
        .unwrap();
    eventually("the host records the size", || {
        termclient::list()
            .unwrap()
            .iter()
            .any(|t| t.id == id && (t.cols, t.rows) == (101, 33))
    });
    parts.writer.write_all(b"\n").unwrap();
    read_until(&mut parts, "33 101");
    kill(id);
}

#[test]
fn a_request_the_host_does_not_know_gets_an_error_not_a_hang_up() {
    use crate::sessionproto::read_text;
    use std::io::BufReader;
    termclient::ensure().unwrap();
    let mut stream = crate::ipc::UnixStream::connect(super::socket_path()).unwrap();
    stream.write_all(b"{\"op\":\"teleport\"}\n").unwrap();
    let line = read_text(&mut BufReader::new(stream)).unwrap();
    let reply: crate::termproto::Response = serde_json::from_str(line.trim()).unwrap();
    assert!(!reply.ok);
}

#[test]
fn spawning_an_id_twice_is_refused() {
    let id = "hostedtest-twice-1";
    let parts = termhosted::spawn(id, &meta("twice"), sh("sleep 30"), 80, 24).unwrap();
    assert!(termhosted::spawn(id, &meta("twice"), sh("sleep 30"), 80, 24).is_err());
    drop(parts);
    kill(id);
}

#[test]
fn a_program_that_ends_at_once_is_still_seen_ending() {
    for n in 0..20 {
        let id = format!("hostedtest-instant-{n}");
        let mut parts = termhosted::spawn(&id, &meta("instant"), sh("exit 5"), 80, 24).unwrap();
        let mut buf = [0u8; 256];
        while parts.reader.read(&mut buf).unwrap() > 0 {}
        assert_eq!(parts.child.wait().unwrap().exit_code(), 5);
    }
}
