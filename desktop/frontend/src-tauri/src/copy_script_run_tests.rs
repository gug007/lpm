use super::*;

const LONG: Duration = Duration::from_secs(60);

fn env(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
    pairs
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

#[test]
fn runs_in_the_copy_with_its_environment() {
    let dir = tempfile::tempdir().unwrap();
    let env = env(&[("LPM_PROJECT_NAME", "shop-a1")]);
    run(
        "printf '%s' \"$LPM_PROJECT_NAME\" > made.txt",
        dir.path(),
        &env,
        LONG,
    )
    .unwrap();
    let made = std::fs::read_to_string(dir.path().join("made.txt")).unwrap();
    assert_eq!(made, "shop-a1");
}

#[test]
fn a_failure_says_its_code_and_last_lines() {
    let dir = tempfile::tempdir().unwrap();
    let e = run(
        "echo starting; echo 'no such database' >&2; exit 3",
        dir.path(),
        &env(&[]),
        LONG,
    )
    .unwrap_err();
    assert!(e.starts_with("it exited with code 3\n"), "{e}");
    assert!(e.ends_with("starting\nno such database"), "{e}");
}

#[test]
fn something_left_running_doesnt_hold_it_up() {
    let dir = tempfile::tempdir().unwrap();
    let started = std::time::Instant::now();
    run("sleep 20 &", dir.path(), &env(&[]), LONG).unwrap();
    assert!(started.elapsed() < Duration::from_secs(15));
}

#[test]
fn one_that_never_ends_is_stopped() {
    let dir = tempfile::tempdir().unwrap();
    let e = run(
        "echo waiting; sleep 60\ntouch after",
        dir.path(),
        &env(&[]),
        Duration::from_secs(5),
    )
    .unwrap_err();
    assert!(e.starts_with("it ran for 5 seconds and was stopped"), "{e}");
    assert!(!dir.path().join("after").exists());
}

#[test]
fn the_tail_is_short_and_plain() {
    let noisy: String = (0..40)
        .map(|n| format!("\u{1b}[32mline {n}\u{1b}[0m\r\n\n"))
        .collect();
    let said = tail(std::io::Cursor::new(noisy.into_bytes()), 0);
    assert_eq!(said.lines().count(), TAIL_LINES);
    assert!(
        said.starts_with("line 28\n") && said.ends_with("line 39"),
        "{said}"
    );
}
