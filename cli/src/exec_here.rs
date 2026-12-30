//! `lpm exec --on any` when this computer takes the run, and `--on here`: the
//! command runs from here, with what this process was given, in the folder the app
//! put the code in. The app keeps this computer's turn while the connection is
//! open, and stops the command if `lpm exec` goes before it.

use crate::control;
use crate::error::RunError;
#[cfg(unix)]
use crate::exec_group;
use crate::exec_output::Output;
use crate::exec_tell::{self, Tell};
use crate::statussock::{self, net::UnixStream};
use serde_json::Value;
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

/// What Git sets for the hooks and scripts it runs, to say which repository they
/// are for. The command runs in another one: the copy of the code.
const ITS_REPOSITORY: [&str; 8] = [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_COMMON_DIR",
    "GIT_INDEX_FILE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_NAMESPACE",
    "GIT_PREFIX",
];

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
    for name in ITS_REPOSITORY {
        cmd.env_remove(name);
    }
    cmd
}

/// What comes out of `pipe`, as it comes, unless it is written to `out`.
fn collect(
    pipe: Option<impl Read + Send + 'static>,
    out: Option<Box<dyn Write + Send>>,
    tell: Option<&Tell>,
) -> Receiver<Vec<u8>> {
    let (kept, rx) = channel();
    if let Some(pipe) = pipe {
        let tell = tell.cloned();
        std::thread::spawn(move || exec_tell::pass_on(pipe, out, kept, tell));
    }
    rx
}

fn all(pipe: Receiver<Vec<u8>>, until: Instant) -> Vec<u8> {
    let mut all = Vec::new();
    while let Ok(bytes) = pipe.recv_timeout(until.saturating_duration_since(Instant::now())) {
        all.extend(bytes);
    }
    all
}

/// The command's own exit code, or 128 + the signal that ended it.
fn exit_code(status: ExitStatus) -> i32 {
    #[cfg(unix)]
    if let Some(signal) = std::os::unix::process::ExitStatusExt::signal(&status) {
        return 128 + signal;
    }
    status.code().unwrap_or(1)
}

/// Where what a command prints goes.
#[derive(Clone, Copy, PartialEq)]
enum To {
    /// Each to its own.
    StdoutAndStderr,
    Stderr,
}

/// Start `cmd`, tell the app which process it is, and wait for it: its exit code,
/// with what it printed when `output` keeps that, all of it as stdout when only the
/// last lines are wanted. The app hears that too when it
/// `shows` so much of it.
fn follow(
    app: &mut UnixStream,
    mut cmd: Command,
    output: &Output,
    to: To,
    shows: Option<usize>,
) -> std::io::Result<(i32, Vec<u8>, Vec<u8>)> {
    let kept = output.is_kept();
    let shows = shows.filter(|_| kept || exec_tell::can());
    let tell = shows.and_then(|shows| Tell::to(app, shows).ok());
    let mut both = None;
    let one_place = to == To::Stderr || exec_tell::is_one_place();
    if output.is_only_last() || (tell.is_some() && !kept && one_place) {
        let (pipe, end) = std::io::pipe()?;
        cmd.stdout(end.try_clone()?).stderr(end);
        both = Some(pipe);
    } else if tell.is_some() || kept {
        cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
    } else if to == To::Stderr {
        cmd.stdout(std::io::stderr());
    }
    #[cfg(unix)]
    exec_group::own_session(&mut cmd);
    let mut child = cmd.env(RUNNING, "1").spawn()?;
    // Its ends of the pipes, which the command alone holds open from here.
    drop(cmd);
    #[cfg(unix)]
    let _watch = exec_group::Watch::over(child.id(), app);
    let _ = writeln!(app, "pid {}", child.id());
    let writes = |to: To| -> Option<Box<dyn Write + Send>> {
        match to {
            _ if kept => None,
            To::StdoutAndStderr => Some(Box::new(std::io::stdout())),
            To::Stderr => Some(Box::new(std::io::stderr())),
        }
    };
    let both = collect(both, writes(to), tell.as_ref());
    let out = collect(child.stdout.take(), writes(to), tell.as_ref());
    let err = collect(child.stderr.take(), writes(To::Stderr), tell.as_ref());
    let status = child.wait()?;
    let until = Instant::now() + LINGER;
    let (both, mut out, err) = (all(both, until), all(out, until), all(err, until));
    if output.is_only_last() {
        out = both;
    }
    if let Some(tell) = tell {
        tell.ends();
    }
    Ok((exit_code(status), out, err))
}

/// Run `line` in `cwd`, telling the app when it starts and ends, and what it
/// prints when it `shows` that.
pub fn run(
    app: &mut UnixStream,
    shell: &str,
    cwd: &Path,
    line: &str,
    output: &mut Output,
    shows: Option<usize>,
) -> Result<i32, RunError> {
    let mut cmd = command(shell, line);
    cmd.current_dir(cwd);
    let (code, out, err) = follow(app, cmd, output, To::StdoutAndStderr, shows)
        .map_err(|e| RunError::Internal(format!("couldn't run the command: {e}")))?;
    let _ = writeln!(app, "code {code}\ndone");
    output.stdout = out;
    output.stderr.extend(err);
    Ok(code)
}

/// Ready the folder with the project's setup script, as the app wrote it in
/// `setup`, tell the app whether it worked, and wait for its word to go on. What
/// it prints goes to stderr: the command's own output stays the command's. The
/// command runs even when it fails, but not when the user stopped it.
pub fn set_up(
    mut app: UnixStream,
    shell: &str,
    setup: &Value,
    output: &mut Output,
    shows: Option<usize>,
) -> Result<UnixStream, RunError> {
    let text = |key: &str| setup[key].as_str().unwrap_or_default();
    output.say(text("said"));
    let mut cmd = command(shell, text("command"));
    cmd.current_dir(text("cwd"));
    for (name, value) in setup["env"].as_object().into_iter().flatten() {
        cmd.env(name, value.as_str().unwrap_or_default());
    }
    let ran = follow(&mut app, cmd, output, To::Stderr, shows);
    let worked = matches!(ran, Ok((0, _, _)));
    let _ = writeln!(app, "setup {}", if worked { "ok" } else { "failed" });
    let (reply, app) = statussock::read_reply(app, |_| {}).map_err(RunError::Internal)?;
    control::agent_ok(&control::parse_json(&reply)?, "the command was stopped")?;
    if !worked {
        let (_, out, err) = ran.unwrap_or_default();
        output.print_last(&out, std::io::stderr());
        output.say(text("failed"));
        if output.is_kept() {
            output.stderr.extend([out, err].concat());
            output.stderr.extend(text("failed").bytes().chain([b'\n']));
        }
    }
    Ok(app)
}

/// A command already running in this computer's turn: one it starts in turn
/// would wait for it to end, and it for that one.
pub fn in_turn() -> bool {
    std::env::var_os(RUNNING).is_some()
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::{BufRead, BufReader};
    use std::thread::JoinHandle;

    #[test]
    fn the_app_hears_when_the_command_starts_and_ends() {
        let (mut app, mut here) = UnixStream::pair().unwrap();
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("a.txt"), "x").unwrap();
        let mut output = Output::new("any", true);
        let line = "ls; echo $LPM_EXEC_IN_TURN >&2; exit 3";
        let shows = Some(1024);
        let code = run(&mut here, "/bin/sh", dir.path(), line, &mut output, shows).unwrap();
        assert_eq!((code, &output.stdout[..]), (3, &b"a.txt\n"[..]));
        assert_eq!(output.stderr, b"1\n");
        drop(here);
        let mut said = String::new();
        app.read_to_string(&mut said).unwrap();
        let lines: Vec<&str> = said.lines().collect();
        assert!(lines[0]
            .strip_prefix("pid ")
            .unwrap()
            .parse::<u32>()
            .is_ok());
        let (told, ended) = lines[1..].split_at(lines.len() - 3);
        let mut told: Vec<&str> = told
            .iter()
            .map(|l| l.strip_prefix("out ").unwrap())
            .collect();
        told.sort_unstable();
        let told = String::from_utf8(crate::exec_output::unhex(&told.concat())).unwrap();
        assert!(told.contains("a.txt\n") && told.contains("1\n"), "{told}");
        assert_eq!(ended, ["code 3", "done"]);
    }

    #[test]
    fn a_git_hooks_repository_is_not_the_one_the_command_uses() {
        let cmd = command("/bin/sh", "git status");
        for name in ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"] {
            assert!(cmd.get_envs().any(|set| set == (name.as_ref(), None)));
        }
    }

    /// The app's side of setup scripts: says `replies` in turn, and returns what
    /// it heard, without the process ids.
    fn app(replies: Vec<&'static str>) -> (UnixStream, JoinHandle<Vec<String>>) {
        let (app, here) = UnixStream::pair().unwrap();
        let heard = std::thread::spawn(move || {
            let mut replies = replies.iter();
            let mut heard = Vec::new();
            for line in BufReader::new(&app).lines().map_while(Result::ok) {
                if line.starts_with("setup") {
                    writeln!(&app, "{}", replies.next().unwrap()).unwrap();
                }
                heard.push(line.split_once(' ').unwrap().1.to_string());
            }
            heard.retain(|word| word.parse::<u32>().is_err());
            heard
        });
        (here, heard)
    }

    #[test]
    fn the_setup_script_goes_first_and_the_app_says_whether_to_go_on() {
        let go = r#"{"ok":true,"error":null}"#;
        let (here, heard) = app(vec![go, go, r#"{"ok":false,"error":"stopped in lpm"}"#]);
        let dir = tempfile::tempdir().unwrap();
        let mut output = Output::new("any", true);
        let mut set_up = |app: UnixStream, command: &str| {
            let setup = json!({ "command": command, "cwd": dir.path(), "said": "Setting up",
                "failed": "It failed", "env": { "LPM_PROJECT_NAME": "app-run" } });
            super::set_up(app, "/bin/sh", &setup, &mut output, Some(1024))
        };
        let here = set_up(here, "echo $LPM_PROJECT_NAME > made").unwrap();
        let here = set_up(here, "echo why; exit 1").unwrap();
        let stopped = set_up(here, "kill -HUP $$").unwrap_err();
        assert_eq!(stopped.message(), "stopped in lpm");
        assert_eq!(
            std::fs::read(dir.path().join("made")).unwrap(),
            b"app-run\n"
        );
        assert_eq!(output.stderr, b"why\nIt failed\n");
        assert!(output.stdout.is_empty());
        let why = statussock::hex_encode("why\n");
        assert_eq!(heard.join().unwrap(), ["ok", &why, "failed", "failed"]);
    }

    #[test]
    fn output_is_kept_and_a_process_left_running_does_not_hold_it_up() {
        let mut cmd = command("/bin/sh", "echo out; sleep 20 & exit 0");
        let mut child = cmd.stdout(Stdio::piped()).spawn().unwrap();
        let out = collect(child.stdout.take(), None, None);
        child.wait().unwrap();
        let started = Instant::now();
        assert_eq!(all(out, Instant::now() + LINGER), b"out\n");
        assert!(started.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn a_signal_is_told_as_a_shell_tells_it() {
        let status = command("/bin/sh", "kill -TERM $$").status().unwrap();
        assert_eq!(exit_code(status), 143);
    }
}
