use super::*;

fn printed(rx: &std::sync::mpsc::Receiver<String>) -> (String, String) {
    let mut out = (String::new(), String::new());
    for frame in rx.try_iter() {
        let v: Value = serde_json::from_str(&frame).unwrap();
        let text = String::from_utf8(B64.decode(v["d"].as_str().unwrap()).unwrap()).unwrap();
        assert_eq!(v["id"], "c1");
        if v["s"] == "o" {
            out.0.push_str(&text);
        } else {
            out.1.push_str(&text);
        }
    }
    out
}

/// The exit code of `command` run to its end, and what it sent back.
#[cfg(unix)]
fn ran(command: &str, cwd: &Path, env: &Env) -> (Option<i32>, String, String) {
    ran_from(Start::new(), command, cwd, env)
}

#[cfg(unix)]
fn ran_from(start: Start, command: &str, cwd: &Path, env: &Env) -> (Option<i32>, String, String) {
    let mut child = spawn(command, &start, cwd, env).unwrap();
    let (tx, rx) = std::sync::mpsc::sync_channel(64);
    let (done, ended) = channel();
    let pass = |pipe: Box<dyn Read + Send>, stream| {
        pass_on(
            pipe,
            tx.clone(),
            "c1".into(),
            stream,
            start.filter(),
            done.clone(),
        );
    };
    pass(Box::new(child.stdout.take().unwrap()), "o");
    pass(Box::new(child.stderr.take().unwrap()), "e");
    drop((tx, done));
    let code = child.wait().unwrap().code();
    drain(&ended);
    let (out, err) = printed(&rx);
    (code, out, err)
}

#[cfg(unix)]
#[test]
fn a_command_prints_both_streams_and_ends_with_its_code() {
    let dir = tempfile::tempdir().unwrap();
    let real = std::fs::canonicalize(dir.path()).unwrap();
    let (code, out, err) = ran("pwd -P; echo oops >&2; exit 3", dir.path(), &Env::new());
    assert_eq!(code, Some(3));
    assert_eq!(out, format!("{}\n", real.display()));
    assert_eq!(err, "oops\n");
}

#[cfg(unix)]
#[test]
fn both_streams_together_keep_their_order() {
    let dir = tempfile::tempdir().unwrap();
    let line = "for i in 1 2 3; do echo out $i; echo err $i >&2; done; exit 4";
    let start = Start::new().together(true);
    let (code, out, err) = ran_from(start, line, dir.path(), &Env::new());
    assert_eq!(code, Some(4));
    assert_eq!(out, "out 1\nerr 1\nout 2\nerr 2\nout 3\nerr 3\n");
    assert_eq!(err, "");
}

#[cfg(unix)]
#[test]
fn what_the_startup_files_print_is_not_the_commands() {
    let home = tempfile::tempdir().unwrap();
    for file in [
        ".zshrc",
        ".zprofile",
        ".bash_profile",
        ".bashrc",
        ".profile",
    ] {
        let greeting = "echo 'Welcome back!'; printf 'no end of line' >&2\n";
        std::fs::write(home.path().join(file), greeting).unwrap();
    }
    let at = home.path().to_string_lossy().into_owned();
    let env = Env::from([("HOME", at.clone()), ("ZDOTDIR", at)]);
    let (code, out, err) = ran("echo 1.4.0; echo why >&2", home.path(), &env);
    assert_eq!(code, Some(0));
    assert_eq!((out.as_str(), err.as_str()), ("1.4.0\n", "why\n"));
}

#[cfg(unix)]
#[test]
fn a_background_process_holding_the_output_open_does_not_hold_the_answer() {
    let dir = tempfile::tempdir().unwrap();
    let start = Start::new();
    let mut child = spawn("sleep 30 & echo started", &start, dir.path(), &Env::new()).unwrap();
    let (tx, rx) = std::sync::mpsc::sync_channel(64);
    let (done, ended) = channel();
    pass_on(
        child.stdout.take().unwrap(),
        tx,
        "c1".into(),
        "o",
        start.filter(),
        done,
    );
    let pid = child.id();
    assert!(child.wait().unwrap().success());
    let started = std::time::Instant::now();
    drain(&ended);
    assert!(started.elapsed() < LINGER + Duration::from_secs(1));
    assert!(printed(&rx).0.contains("started"));
    crate::osproc::kill_group(pid, true);
}

#[cfg(unix)]
#[test]
fn stopping_a_command_ends_what_it_started_too() {
    use std::io::BufRead;
    let dir = tempfile::tempdir().unwrap();
    let start = Start::new();
    let mut child = spawn(
        "sleep 30 & echo \"bg=$!\"; wait",
        &start,
        dir.path(),
        &Env::new(),
    )
    .unwrap();
    let stdout = child.stdout.take().unwrap();
    let bg: u32 = std::io::BufReader::new(stdout)
        .lines()
        .map_while(Result::ok)
        .find_map(|l| l.strip_prefix("bg=").and_then(|n| n.trim().parse().ok()))
        .unwrap();
    running()
        .lock()
        .unwrap()
        .insert((77, "c1".into()), Some(child.id()));
    drop_conn(77);
    let started = std::time::Instant::now();
    child.wait().unwrap();
    let grace = Duration::from_millis(crate::proctree::TERM_TIMEOUT_MS);
    assert!(started.elapsed() < grace + Duration::from_secs(2));
    std::thread::sleep(Duration::from_millis(200));
    assert!(
        !crate::osproc::is_alive(bg),
        "the background sleep was stopped with it"
    );
    assert!(running().lock().unwrap().is_empty());
}

#[cfg(unix)]
#[test]
fn a_stopped_command_goes_no_further_down_its_line() {
    let dir = tempfile::tempdir().unwrap();
    let marker = dir.path().join("went-on");
    let line = format!("echo up; sleep 30; touch '{}'", marker.display());
    let start = Start::new();
    let mut child = spawn(&line, &start, dir.path(), &Env::new()).unwrap();
    let mut lines = std::io::BufRead::lines(std::io::BufReader::new(child.stdout.take().unwrap()));
    assert!(lines.any(|l| l.is_ok_and(|l| l == "up")));
    std::thread::sleep(Duration::from_millis(300));
    stop(child.id());
    child.wait().unwrap();
    drop(lines);
    std::thread::sleep(Duration::from_millis(300));
    assert!(!marker.exists(), "the line went on after it was stopped");
}

#[test]
fn a_folder_must_be_there() {
    let dir = tempfile::tempdir().unwrap();
    assert_eq!(
        folder(&dir.path().to_string_lossy()).unwrap(),
        std::fs::canonicalize(dir.path()).unwrap()
    );
    assert!(folder(&dir.path().join("nope").to_string_lossy()).is_err());
    assert!(folder("relative/path").is_err());
    assert!(folder("").unwrap().is_absolute(), "the home folder");
    let file = dir.path().join("f");
    std::fs::write(&file, "x").unwrap();
    assert!(folder(&file.to_string_lossy()).is_err());
}

#[test]
fn a_stop_that_comes_before_its_command_still_stops_it() {
    let key = |id: &str| (902, id.to_string());
    kill(key("early"));
    let early = Listed::new(key("early"));
    assert!(!early.wanted());
    assert!(!early.started(1));
    let other = Listed::new(key("other"));
    assert!(other.wanted());
    for i in 0..EARLY_MOST {
        kill(key(&format!("over-{i}")));
    }
    assert!(EARLY.lock().unwrap().len() <= EARLY_MOST);
}

#[test]
fn setup_output_and_notes_read_as_stderr_to_an_older_lpm() {
    let frame = |stream| serde_json::from_str::<Value>(&out_frame("c1", stream, b"x")).unwrap();
    for stream in [SETUP, NOTE] {
        let v = frame(stream);
        assert_eq!((&v["s"], &v["of"]), (&json!("e"), &json!(stream)));
    }
    assert_eq!(frame("e")["of"], Value::Null);
}
