use super::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

fn step(root: &std::path::Path, command: &str) -> Step {
    Step {
        kind: copy_steps::Step::Setup,
        command: command.into(),
        root: root.into(),
        env: BTreeMap::new(),
        limit: None,
        failed: format!("{command} failed"),
    }
}

fn until(what: impl Fn() -> bool) {
    let started = Instant::now();
    while !what() {
        assert!(started.elapsed() < Duration::from_secs(20), "it never came");
        std::thread::sleep(Duration::from_millis(20));
    }
}

fn output(copy: &str) -> String {
    copy_setup_output(copy.into()).unwrap_or_default()
}

#[test]
fn nothing_to_run_is_no_setup() {
    assert!(Setup::of("setup-none", Vec::new()).unwrap().is_none());
    assert_eq!(of("setup-none"), None);
}

#[test]
fn it_says_what_runs_and_what_that_printed_until_its_through() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let name = "setup-follow";
    let go = root.join("go");
    let steps = vec![
        step(root, "echo one"),
        step(
            root,
            "echo two; until [ -e go ]; do sleep 0.1; done; echo three",
        ),
    ];
    let setup = Setup::of(name, steps).unwrap().unwrap();
    assert_eq!(of(name).unwrap().command, "echo one", "from the start");

    let changes = Arc::new(AtomicUsize::new(0));
    let c = changes.clone();
    let run =
        std::thread::spawn(move || setup.run(move || _ = c.fetch_add(1, Ordering::SeqCst), || {}));

    until(|| output(name).contains("\ntwo"));
    assert!(output(name).starts_with("$ echo one\none\n$ echo two; "));
    assert!(of(name).unwrap().command.starts_with("echo two"));
    assert_eq!(changes.load(Ordering::SeqCst), 1);
    std::fs::write(&go, "").unwrap();
    assert!(run.join().unwrap().is_ok());
    assert_eq!((of(name), copy_setup_output(name.into())), (None, None));
}

#[test]
fn more_is_said_once_after_each_reading() {
    let dir = tempfile::tempdir().unwrap();
    let name = "setup-more";
    let steps = vec![step(dir.path(), "echo a; sleep 2; echo b; sleep 30")];
    let setup = Setup::of(name, steps).unwrap().unwrap();
    let said = Arc::new(AtomicUsize::new(0));
    let s = said.clone();
    let run =
        std::thread::spawn(move || setup.run(|| {}, move || _ = s.fetch_add(1, Ordering::SeqCst)));
    until(|| output(name).ends_with("\na"));
    said.store(0, Ordering::SeqCst);
    until(|| said.load(Ordering::SeqCst) == 1);
    assert!(output(name).ends_with("\na\nb"));
    stop_copy_setup(name.into());
    run.join().unwrap().unwrap_err();
}

#[test]
fn more_is_said_of_the_next_command_too() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let name = "setup-more-next";
    let steps = vec![
        step(root, "echo a; until [ -e go ]; do sleep 0.1; done"),
        step(root, "echo b; sleep 30"),
    ];
    let setup = Setup::of(name, steps).unwrap().unwrap();
    let said = Arc::new(AtomicUsize::new(0));
    let s = said.clone();
    let run =
        std::thread::spawn(move || setup.run(|| {}, move || _ = s.fetch_add(1, Ordering::SeqCst)));
    until(|| output(name).ends_with("\na"));
    said.store(0, Ordering::SeqCst);
    std::fs::write(root.join("go"), "").unwrap();
    until(|| said.load(Ordering::SeqCst) == 1);
    assert!(output(name).contains("\na\n$ echo b; "));
    stop_copy_setup(name.into());
    run.join().unwrap().unwrap_err();
}

#[test]
fn stopping_it_runs_nothing_more() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path();
    let name = "setup-stop";
    let steps = vec![
        step(root, "sleep 60\ntouch after"),
        step(root, "touch after"),
    ];
    let setup = Setup::of(name, steps).unwrap().unwrap();
    let started = Instant::now();
    let run = std::thread::spawn(move || setup.run(|| {}, || {}));
    until(|| output(name).contains("sleep 60"));
    stop_copy_setup(name.into());
    assert_eq!(
        run.join().unwrap().unwrap_err(),
        "Setup was stopped in setup-stop"
    );
    assert!(started.elapsed() < Duration::from_secs(20));
    assert!(!root.join("after").exists());
    assert_eq!(of(name), None);
}

#[test]
fn a_delete_waits_until_nothing_of_it_runs() {
    let dir = tempfile::tempdir().unwrap();
    let name = "setup-end";
    let steps = vec![step(dir.path(), "echo pid $$; sleep 60\ntouch after")];
    let setup = Setup::of(name, steps).unwrap().unwrap();
    let run = std::thread::spawn(move || setup.run(|| {}, || {}));
    let shell = || {
        let said = output(name);
        said.lines()
            .find_map(|l| l.strip_prefix("pid ")?.parse().ok())
    };
    until(|| shell().is_some());
    let shell: u32 = shell().unwrap();
    assert!(crate::osproc::is_alive(shell));
    end(name);
    assert_eq!(of(name), None);
    assert!(!crate::osproc::is_alive(shell));
    assert!(!dir.path().join("after").exists());
    run.join().unwrap().unwrap_err();
    end(name);
}

#[test]
fn a_failure_ends_with_what_the_failed_command_printed() {
    let dir = tempfile::tempdir().unwrap();
    let steps = vec![
        step(dir.path(), "echo fine"),
        step(dir.path(), "echo no database; exit 4"),
    ];
    let e = Setup::of("setup-fail", steps)
        .unwrap()
        .unwrap()
        .run(|| {}, || {})
        .unwrap_err();
    assert!(
        e.starts_with("echo no database; exit 4 failed: it exited with code 4\n"),
        "{e}"
    );
    assert!(e.ends_with("no database") && !e.contains("fine"), "{e}");
}
