//! What ends when a run on this computer is stopped with Ctrl+C: `lpm exec` alone
//! while the app is there to stop the command, or else all the command started.
#![cfg(unix)]

use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::os::unix::process::{CommandExt, ExitStatusExt};
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

/// Leaves a server in the background, as tests do, and says which it is.
const TESTS: &str = "sleep 60 & echo $! > server; wait";

fn alive(pid: i32) -> bool {
    unsafe { libc::kill(pid, 0) == 0 }
}

fn until(what: &str, mut done: impl FnMut() -> bool) {
    let since = Instant::now();
    while !done() {
        assert!(since.elapsed() < Duration::from_secs(20), "{what}");
        std::thread::sleep(Duration::from_millis(20));
    }
}

/// `lpm exec --on here` in a group of its own, as a terminal starts it, with the
/// app's end of its connection and what the command runs as: its shell and server.
fn started(dir: &Path) -> (Child, BufReader<UnixStream>, i32, i32) {
    let socket = dir.join("s.sock");
    let listener = UnixListener::bind(&socket).unwrap();
    let mut lpm = Command::new(env!("CARGO_BIN_EXE_lpm"));
    // What runs the tests in the background has them ignore Ctrl+C.
    unsafe {
        lpm.pre_exec(|| {
            libc::signal(libc::SIGINT, libc::SIG_DFL);
            Ok(())
        });
    }
    let lpm = lpm
        .args(["exec", "--on", "here", "--with-changes", "--", TESTS])
        .env("LPM_SOCKET_PATH", &socket)
        .env_remove("LPM_EXEC_IN_TURN")
        .current_dir(dir)
        .process_group(0)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .unwrap();
    let mut line = String::new();
    let app = loop {
        let mut app = BufReader::new(listener.accept().unwrap().0);
        line.clear();
        app.read_line(&mut line).unwrap();
        if line.trim() != "ping" {
            break app;
        }
        writeln!(app.get_ref(), "PONG").unwrap();
    };
    assert!(line.starts_with("agent_exec_any "), "{line}");
    let reply = serde_json::json!({ "ok": true, "here": true, "shell": "/bin/sh", "cwd": dir });
    writeln!(app.get_ref(), "{reply}").unwrap();
    let mut app = app;
    line.clear();
    app.read_line(&mut line).unwrap();
    let shell = line.strip_prefix("pid ").unwrap().trim().parse().unwrap();
    let server = || std::fs::read_to_string(dir.join("server")).unwrap_or_default();
    until("the command never started", || server().ends_with('\n'));
    (lpm, app, shell, server().trim().parse().unwrap())
}

fn ctrl_c(lpm: &mut Child) {
    unsafe { libc::kill(-(lpm.id() as i32), libc::SIGINT) };
    assert_eq!(lpm.wait().unwrap().signal(), Some(libc::SIGINT));
}

#[test]
fn ctrl_c_leaves_the_whole_command_for_the_app_to_stop() {
    let dir = tempfile::tempdir().unwrap();
    let (mut lpm, mut app, shell, server) = started(dir.path());
    ctrl_c(&mut lpm);
    let mut rest = String::new();
    app.read_line(&mut rest).unwrap();
    assert!(rest.is_empty(), "it went without saying done: {rest}");
    std::thread::sleep(Duration::from_millis(200));
    assert!(alive(shell), "the shell that leads to the server is gone");
    assert_eq!(unsafe { libc::getpgid(server) }, shell);
    unsafe { libc::kill(-shell, libc::SIGKILL) };
}

#[test]
fn ctrl_c_without_the_app_ends_all_the_command_started() {
    let dir = tempfile::tempdir().unwrap();
    let (mut lpm, app, shell, server) = started(dir.path());
    drop(app);
    ctrl_c(&mut lpm);
    until("the command went on", || !alive(shell) && !alive(server));
}
