//! `lpm exec --on any` when this computer takes the run, and `--on here`: the
//! command runs from here, with what this process was given, in the folder the app
//! put the code in. The app keeps this computer's turn while the connection is
//! open, and stops the command if `lpm exec` goes before it.

use crate::error::RunError;
use crate::statussock::net::UnixStream;
use std::io::{Read, Write};
use std::path::Path;
use std::process::{Command, ExitStatus, Stdio};
use std::sync::mpsc::{channel, Receiver};
use std::time::{Duration, Instant};

/// Set for what a run here starts.
const RUNNING: &str = "LPM_EXEC_IN_TURN";

/// How long output may still come after the command ends: what it left running
/// in the background holds its output open.
const LINGER: Duration = Duration::from_secs(2);

/// `line` through `shell`, without a terminal to read from, as on another
/// computer. On Windows the line travels in the environment, out of reach of how
/// MSYS reads arguments.
fn command(shell: &str, line: &str) -> Command {
    let mut cmd = Command::new(shell);
    cmd.arg("-c").stdin(Stdio::null());
    if cfg!(windows) {
        cmd.arg("eval \"$LPM_EXEC_LINE\"")
            .env("LPM_EXEC_LINE", line);
    } else {
        cmd.arg(line);
    }
    cmd
}

/// What comes out of `pipe`, as it comes.
fn collect(pipe: Option<impl Read + Send + 'static>) -> Receiver<Vec<u8>> {
    let (tx, rx) = channel();
    if let Some(mut pipe) = pipe {
        std::thread::spawn(move || {
            let mut buf = [0u8; 8192];
            while let Ok(n @ 1..) = pipe.read(&mut buf) {
                if tx.send(buf[..n].to_vec()).is_err() {
                    break;
                }
            }
        });
    }
    rx
}

fn text(pipe: Receiver<Vec<u8>>) -> String {
    let until = Instant::now() + LINGER;
    let mut all = Vec::new();
    while let Ok(bytes) = pipe.recv_timeout(until.saturating_duration_since(Instant::now())) {
        all.extend(bytes);
    }
    String::from_utf8_lossy(&all).into_owned()
}

/// The command's own exit code, or 128 + the signal that ended it.
fn exit_code(status: ExitStatus) -> i32 {
    #[cfg(unix)]
    if let Some(signal) = std::os::unix::process::ExitStatusExt::signal(&status) {
        return 128 + signal;
    }
    status.code().unwrap_or(1)
}

/// The command's exit code and, for `--json`, what it printed.
pub struct Ran {
    pub code: i32,
    pub stdout: String,
    pub stderr: String,
}

/// Run `line` in `cwd`, telling the app when it starts and ends.
pub fn run(
    app: &mut UnixStream,
    shell: &str,
    cwd: &Path,
    line: &str,
    keep_output: bool,
) -> Result<Ran, RunError> {
    let failed = |e: std::io::Error| RunError::Internal(format!("couldn't run the command: {e}"));
    let mut cmd = command(shell, line);
    cmd.current_dir(cwd).env(RUNNING, "1");
    if keep_output {
        cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
    }
    let mut child = cmd.spawn().map_err(failed)?;
    let _ = writeln!(app, "pid {}", child.id());
    let (out, err) = (collect(child.stdout.take()), collect(child.stderr.take()));
    let status = child.wait().map_err(failed)?;
    let _ = writeln!(app, "done");
    Ok(Ran {
        code: exit_code(status),
        stdout: text(out),
        stderr: text(err),
    })
}

/// A command already running in this computer's turn: one it starts in turn
/// would wait for it to end, and it for that one.
pub fn in_turn() -> bool {
    std::env::var_os(RUNNING).is_some()
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::io::Read;

    #[test]
    fn the_app_hears_when_the_command_starts_and_ends() {
        let (mut app, mut here) = UnixStream::pair().unwrap();
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("a.txt"), "x").unwrap();
        let ran = run(
            &mut here,
            "/bin/sh",
            dir.path(),
            "ls; echo $LPM_EXEC_IN_TURN >&2; exit 3",
            true,
        )
        .unwrap();
        assert_eq!((ran.code, ran.stdout.as_str()), (3, "a.txt\n"));
        assert_eq!(ran.stderr, "1\n");
        drop(here);
        let mut said = String::new();
        app.read_to_string(&mut said).unwrap();
        let lines: Vec<&str> = said.lines().collect();
        assert!(lines[0]
            .strip_prefix("pid ")
            .unwrap()
            .parse::<u32>()
            .is_ok());
        assert_eq!(lines[1..], ["done"]);
    }

    #[test]
    fn output_is_kept_and_a_process_left_running_does_not_hold_it_up() {
        let mut cmd = command("/bin/sh", "echo out; sleep 20 & exit 0");
        let mut child = cmd.stdout(Stdio::piped()).spawn().unwrap();
        let out = collect(child.stdout.take());
        child.wait().unwrap();
        let started = Instant::now();
        assert_eq!(text(out), "out\n");
        assert!(started.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn a_signal_is_told_as_a_shell_tells_it() {
        let status = command("/bin/sh", "kill -TERM $$").status().unwrap();
        assert_eq!(exit_code(status), 143);
    }
}
