use super::*;
use crate::agentfiles::Policy;
use std::time::Duration;

fn computer(name: &str) -> Computer {
    Computer {
        slug: format!("{name}-slug"),
        name: name.into(),
        connected: true,
        supported: true,
        runs: true,
        takes_code: true,
        policy: Policy {
            run: true,
            ..Default::default()
        },
        platform: crate::peer::platform_id().into(),
        home: String::new(),
    }
}

#[test]
fn a_command_only_goes_where_it_may_and_could_run() {
    let mut offline = computer("offline");
    offline.connected = false;
    let mut closed = computer("closed");
    closed.policy.run = false;
    let mut old = computer("old");
    old.takes_code = false;
    let mut server = computer("server");
    server.platform = "plan9".into();
    let found = others(vec![offline, closed, old, server, computer("studio")]);
    let names: Vec<&str> = found.iter().map(|c| c.name.as_str()).collect();
    assert_eq!(names, ["studio"]);
}

#[test]
fn a_busy_word_reaches_only_the_run_that_waits_for_that_turn() {
    let (tx, rx) = channel();
    let unable = Unable::default();
    let place = Waiting {
        tx,
        i: 0,
        unable: unable.clone(),
    };
    waiting().lock().unwrap().insert("t1".into(), place);
    route_busy("other", true);
    assert!(unable.lock().unwrap().is_empty());
    route_busy("t1", true);
    assert!(unable.lock().unwrap().contains(&0), "short of memory");
    route_busy("t1", false);
    assert!(unable.lock().unwrap().is_empty(), "only behind another run");
    waiting().lock().unwrap().remove("t1");
    let told: Vec<_> = rx.try_iter().collect();
    assert!(matches!(told[..], [Event::Busy, Event::Busy]));
}

#[cfg(unix)]
mod here {
    use super::*;

    fn sleeper() -> std::process::Child {
        let mut cmd = crate::osproc::command("sleep");
        cmd.arg("30");
        crate::osproc::detach(&mut cmd).spawn().unwrap()
    }

    fn said(lines: &[String], peer: u32) -> bool {
        let mut lines = lines.iter().cloned().map(Ok);
        hold(&mut lines, Some(peer))
    }

    #[test]
    fn a_command_whose_lpm_exec_is_gone_is_stopped() {
        let mut child = sleeper();
        assert!(!said(&[format!("pid {}", child.id())], std::process::id()));
        let started = std::time::Instant::now();
        child.wait().unwrap();
        assert!(started.elapsed() < Duration::from_secs(20));
    }

    #[test]
    fn a_finished_command_and_one_of_somebody_elses_are_left_alone() {
        let mut child = sleeper();
        let pid = format!("pid {}", child.id());
        assert!(said(&[pid.clone(), "done".into()], std::process::id()));
        assert!(!said(&[pid], std::process::id() + 1));
        std::thread::sleep(Duration::from_millis(300));
        assert!(child.try_wait().unwrap().is_none());
        child.kill().unwrap();
        child.wait().unwrap();
    }
}
