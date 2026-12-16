use super::*;

#[test]
fn the_shells_job_control_notices_are_dropped_and_nothing_else() {
    let mut n = Notices::default();
    let first = n.pass(b"bash: cannot set terminal process group (-1): Inappropriate ioctl for device\nbash: no job");
    assert!(first.is_empty());
    let rest = n.pass(b" control in this shell\nreal error\nmore");
    assert_eq!(rest, b"real error\nmore");
    assert_eq!(n.pass(b"!"), b"!");
    let mut quiet = Notices::default();
    assert!(quiet.pass(b"partial").is_empty());
    assert_eq!(quiet.rest(), b"partial");
}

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

#[cfg(unix)]
#[test]
fn a_command_prints_both_streams_and_ends_with_its_code() {
    let dir = tempfile::tempdir().unwrap();
    let mut child = spawn("pwd; echo oops >&2; exit 3", dir.path(), &Env::new()).unwrap();
    let (tx, rx) = std::sync::mpsc::sync_channel(64);
    let (done, ended) = channel();
    pass_on(
        child.stdout.take().unwrap(),
        tx.clone(),
        "c1".into(),
        "o",
        done.clone(),
    );
    pass_on(child.stderr.take().unwrap(), tx, "c1".into(), "e", done);
    assert_eq!(child.wait().unwrap().code(), Some(3));
    drain(&ended);
    let (out, err) = printed(&rx);
    let name = dir
        .path()
        .file_name()
        .unwrap()
        .to_string_lossy()
        .into_owned();
    assert!(out.trim_end().ends_with(&name), "{out}");
    assert!(err.ends_with("oops\n"), "{err}");
}

#[cfg(unix)]
#[test]
fn a_background_process_holding_the_output_open_does_not_hold_the_answer() {
    let dir = tempfile::tempdir().unwrap();
    let mut child = spawn("sleep 30 & echo started", dir.path(), &Env::new()).unwrap();
    let (tx, rx) = std::sync::mpsc::sync_channel(64);
    let (done, ended) = channel();
    pass_on(child.stdout.take().unwrap(), tx, "c1".into(), "o", done);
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
    let mut child = spawn("sleep 30 & echo \"bg=$!\"; wait", dir.path(), &Env::new()).unwrap();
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
    let mut child = spawn(&line, dir.path(), &Env::new()).unwrap();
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
