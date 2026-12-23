use super::*;
use std::process::Command;

fn secrets() -> BTreeMap<String, String> {
    BTreeMap::from([
        ("STRIPE_KEY".into(), "sk_live_it's $(whoami) \"9\"".into()),
        ("PEM".into(), "-----BEGIN-----\nab+/=\n-----END-----".into()),
    ])
}

fn run(shell: &str, line: &str) -> std::process::Output {
    Command::new(shell).args(["-c", line]).output().unwrap()
}

#[test]
fn a_shell_gets_the_values_and_its_line_never_names_them() {
    for shell in ["sh", "bash", "zsh", "fish"] {
        if !crate::sys::which(shell) {
            continue;
        }
        let start = line(Place::Here, &secrets()).unwrap();
        assert!(!start.contains("sk_live"), "{start}");
        let out = run(
            shell,
            &format!("{start} && printenv STRIPE_KEY && printenv PEM"),
        );
        assert_eq!(
            String::from_utf8_lossy(&out.stdout),
            "sk_live_it's $(whoami) \"9\"\n-----BEGIN-----\nab+/=\n-----END-----\n",
            "{shell}: {}",
            String::from_utf8_lossy(&out.stderr)
        );
    }
}

#[test]
fn a_line_run_again_stops_and_says_why() {
    let start = line(Place::Here, &secrets()).unwrap();
    let again = format!("{start} && echo started");
    assert!(run("sh", &again).status.success());
    let second = run("sh", &again);
    assert!(!second.status.success());
    assert!(second.stdout.is_empty());
    assert!(String::from_utf8_lossy(&second.stderr).contains("Start this from lpm again"));
}

#[test]
fn nothing_is_left_when_no_shell_ever_reads_it() {
    let path = folder().unwrap().join(one_time_name().unwrap());
    let named = std::ffi::CString::new(path.to_str().unwrap()).unwrap();
    assert_eq!(unsafe { libc::mkfifo(named.as_ptr(), 0o600) }, 0);
    assert_eq!(
        crate::fsperm::mode(&std::fs::metadata(&path).unwrap()) & 0o777,
        0o600
    );
    let started = std::time::Instant::now();
    feed(&path, b"export A=1", Duration::from_millis(80));
    assert!(started.elapsed() < Duration::from_secs(5));
    std::fs::remove_file(&path).unwrap();
}

#[test]
fn a_host_keeps_them_in_a_private_file_the_line_deletes() {
    let home = tempfile::tempdir().unwrap();
    let sh = |script: &str| {
        let mut cmd = Command::new("sh");
        cmd.args(["-c", script]).env("HOME", home.path());
        cmd
    };
    let mut child = sh(&keeping("abc")).stdin(Stdio::piped()).spawn().unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(config::build_local_script(&secrets(), "").as_bytes())
        .unwrap();
    assert!(child.wait().unwrap().success());
    let kept = home.path().join(HOST_FOLDER).join("abc");
    assert_eq!(
        crate::fsperm::mode(&std::fs::metadata(&kept).unwrap()) & 0o777,
        0o600
    );
    let start = reading(&format!("\"$HOME\"/{HOST_FOLDER}/abc"));
    let out = sh(&format!("{start} && printenv STRIPE_KEY"))
        .output()
        .unwrap();
    assert_eq!(
        String::from_utf8_lossy(&out.stdout),
        "sk_live_it's $(whoami) \"9\"\n"
    );
    assert!(!kept.exists());
}
