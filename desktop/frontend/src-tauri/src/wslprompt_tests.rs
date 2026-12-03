use super::*;

#[test]
fn reads_the_distros_answer() {
    assert_eq!(
        parse("prompt\n/bin/bash -l \n"),
        Some(Foreground {
            at_prompt: true,
            command: "/bin/bash -l".into()
        })
    );
    assert_eq!(
        parse("busy\nnode /usr/bin/codex \n"),
        Some(Foreground {
            at_prompt: false,
            command: "node /usr/bin/codex".into()
        })
    );
    assert_eq!(
        parse("busy\n"),
        Some(Foreground {
            at_prompt: false,
            command: String::new()
        })
    );
}

#[test]
fn no_shell_or_a_failed_look_says_nothing() {
    assert_eq!(parse(""), None);
    assert_eq!(parse("sh: 1: grep: not found\n"), None);
}

/// The script against a real terminal: a login shell started the way a WSL
/// terminal's is, from a shell that exports LPM_PANE_ID and execs it.
#[cfg(target_os = "linux")]
#[test]
fn tells_a_real_shell_at_its_prompt_from_one_running_a_job() {
    use portable_pty::{native_pty_system, CommandBuilder, PtySize};
    use std::io::{Read, Write};
    use std::time::{Duration, Instant};

    let pane = format!("wslprompt-test-{}", std::process::id());
    let ask = || {
        let out = std::process::Command::new("sh")
            .args(["-c", SCRIPT, "sh", &pane])
            .output()
            .unwrap();
        parse(&String::from_utf8_lossy(&out.stdout))
    };
    let until = |want: &dyn Fn(&Foreground) -> bool| {
        let deadline = Instant::now() + Duration::from_secs(20);
        loop {
            let told = ask();
            if told.as_ref().is_some_and(want) || Instant::now() > deadline {
                return told;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    };

    let pair = native_pty_system()
        .openpty(PtySize {
            rows: 24,
            cols: 80,
            pixel_width: 0,
            pixel_height: 0,
        })
        .unwrap();
    let mut cmd = CommandBuilder::new("bash");
    let start = format!("export LPM_PANE_ID={pane} && exec bash --norc --noprofile -i");
    cmd.args(["--norc", "--noprofile", "-ic", &start]);
    let mut child = pair.slave.spawn_command(cmd).unwrap();
    drop(pair.slave);
    let mut reader = pair.master.try_clone_reader().unwrap();
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        while reader.read(&mut buf).is_ok_and(|n| n > 0) {}
    });
    let mut writer = pair.master.take_writer().unwrap();

    let idle = until(&|f| f.at_prompt);
    assert!(
        idle.as_ref()
            .is_some_and(|f| f.at_prompt && f.command.starts_with("bash")),
        "{idle:?}"
    );

    writer.write_all(b"(sleep 5 &); sleep 30\r").unwrap();
    let busy = until(&|f| !f.at_prompt);
    assert!(
        busy.as_ref().is_some_and(|f| f.command == "sleep 30"),
        "{busy:?}"
    );

    writer.write_all(b"\x03").unwrap();
    let back = until(&|f| f.at_prompt);
    assert!(back.as_ref().is_some_and(|f| f.at_prompt), "{back:?}");

    let _ = child.kill();
    let _ = child.wait();
    let deadline = Instant::now() + Duration::from_secs(20);
    while ask().is_some() && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(100));
    }
    assert_eq!(ask(), None, "no shell left for the pane");
}
