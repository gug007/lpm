use super::*;

fn typed(host: &str, user: &str) -> SshConfig {
    SshConfig {
        host: host.into(),
        user: user.into(),
        port: 2222,
        key: String::new(),
        dir: String::new(),
    }
}

fn staging() -> SshSettings {
    settings(typed("staging", "deploy")).unwrap()
}

#[test]
fn nothing_typed_as_the_server_can_be_an_option_of_ssh() {
    assert!(settings(typed(" staging ", "deploy")).is_ok());
    for (host, user) in [
        ("", "deploy"),
        ("staging", " "),
        ("staging", "-oProxyCommand=id"),
        ("-oProxyCommand=id", "deploy"),
        ("staging id", "deploy"),
        ("staging", "de\nploy"),
    ] {
        assert!(settings(typed(host, user)).is_err(), "{user:?} {host:?}");
    }
}

#[test]
fn ssh_never_asks_and_trusts_a_new_server_only_when_told_to() {
    let unasked = options(false).join(" ");
    assert!(unasked.contains("BatchMode=yes"), "{unasked}");
    assert!(!unasked.contains("StrictHostKeyChecking"), "{unasked}");
    // accept-new, never "no": a server that changed is refused all the same.
    assert!(options(true).contains(&"StrictHostKeyChecking=accept-new"));
}

#[test]
fn a_server_that_changed_comes_back_with_how_to_check_it() {
    let stderr = "@@@ WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED! @@@\n\
                  Host key verification failed.";
    for trusted in [false, true] {
        let answer = not_in(&staging(), stderr, trusted).unwrap();
        assert_eq!(answer["identity"]["kind"], json!("changed"), "{trusted}");
    }
}

#[test]
fn a_refusal_says_what_to_do_instead() {
    let refused = |ssh: &SshSettings, stderr: &str| not_in(ssh, stderr, true).unwrap_err();
    let password = refused(
        &staging(),
        "deploy@staging: Permission denied (publickey,password).",
    );
    assert!(
        password.contains("asks for a password or a code"),
        "{password}"
    );
    let key = refused(&staging(), "deploy@staging: Permission denied (publickey).");
    assert!(key.contains("only accepts SSH keys"), "{key}");
    let port = refused(
        &staging(),
        "ssh: connect to host staging port 2222: Connection refused",
    );
    assert!(port.contains("Check the port"), "{port}");
    assert!(refused(&staging(), "").contains("didn't list its folders"));
    let jump = refused(&staging(), "Host key verification failed.");
    assert!(jump.contains("ssh deploy@staging"), "{jump}");
    let gone = SshSettings {
        key: "~/no/such/key-lpm-test".into(),
        ..staging()
    };
    let gone = refused(&gone, "deploy@staging: Permission denied (publickey).");
    assert_eq!(
        gone,
        "There is no identity file ~/no/such/key-lpm-test on this computer."
    );
}

#[cfg(unix)]
mod running {
    use super::*;
    use std::time::Instant;

    fn sh(script: &str) -> Command {
        let mut cmd = crate::osproc::command("sh");
        cmd.args(["-c", script]);
        cmd
    }

    #[test]
    fn a_useless_answer_comes_with_what_ssh_said() {
        let end = run(
            "t-said",
            sh("echo hello; echo 'No route to host' >&2"),
            LIMIT,
        );
        assert_eq!(
            end,
            Ok(End::Answer(b"hello\n".to_vec(), "No route to host".into()))
        );
    }

    #[test]
    fn one_that_hangs_is_given_up_on() {
        let start = Instant::now();
        let end = run("t-slow", sh("sleep 60"), Duration::from_millis(100));
        assert_eq!(end, Ok(End::TimedOut));
        assert!(start.elapsed() < Duration::from_secs(10));
        assert!(!runs().contains_key("t-slow"));
    }

    #[test]
    fn cancelling_ends_it_and_what_it_started() {
        let dir = tempfile::tempdir().unwrap();
        let pid_file = dir.path().join("pid");
        let script = format!("sleep 60 & echo $! > {}; wait", pid_file.display());
        let running = std::thread::spawn(move || run("t-cancel", sh(&script), LIMIT));
        let wait_for = |what: &dyn Fn() -> bool| {
            let deadline = Instant::now() + Duration::from_secs(10);
            while !what() && Instant::now() < deadline {
                std::thread::sleep(Duration::from_millis(20));
            }
            assert!(what());
        };
        let pid = || -> Option<i32> {
            let text = std::fs::read_to_string(&pid_file).ok()?;
            text.trim().parse().ok()
        };
        wait_for(&|| pid().is_some());
        let pid = pid().unwrap();
        cancel_ssh_list_folders("t-cancel".into());
        assert_eq!(running.join().unwrap(), Ok(End::Cancelled));
        wait_for(&|| unsafe { libc::kill(pid, 0) } != 0);
    }
}
