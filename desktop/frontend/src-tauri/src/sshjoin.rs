// The panes of one SSH host share a connection, but ssh only shares one that is
// already up. A project's tabs coming back together, after a restart or an outage,
// would each log in for themselves, and so would the git commands lpm runs for the
// project, while sshd turns logins away once about ten are under way (MaxStartups).
// So the first pane goes ahead and everything else waits for the connection it
// brings up.
use crate::config::{self, SshSettings};
use std::collections::HashMap;
use std::process::Stdio;
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};

/// How long anything waits on a pane's login. One that asks for a password, or
/// never gets through, holds the others back no longer than this.
const WAIT: Duration = Duration::from_secs(4);
const POLL: Duration = Duration::from_millis(150);
/// How far ahead the panes are let onto a connection that just came up. sshd takes
/// ten sessions on one, and a project's tabs need theirs before its git commands do.
const HEAD_START: Duration = Duration::from_millis(500);

struct Login {
    began: Instant,
    /// When its connection was found up. Held locked by whoever is looking, so that
    /// a crowd waiting on one login asks ssh about it once.
    up: Mutex<Option<Instant>>,
}

impl Login {
    /// When its connection was found up, or None when it isn't within WAIT.
    fn wait(&self, is_up: impl Fn() -> bool) -> Option<Instant> {
        let mut up = self.up.lock().unwrap();
        while up.is_none() && self.began.elapsed() < WAIT {
            if is_up() {
                *up = Some(Instant::now());
            } else {
                std::thread::sleep(POLL);
            }
        }
        *up
    }
}

#[derive(Default)]
struct Logins(HashMap<String, Arc<Login>>);

impl Logins {
    /// The login under way on `host`, or one that began too recently to tell.
    fn current(&self, host: &str, now: Instant) -> Option<Arc<Login>> {
        self.0
            .get(host)
            .filter(|login| now.duration_since(login.began) < WAIT)
            .cloned()
    }

    /// The login a pane for `host` should wait on, or None when it is the one to
    /// go ahead.
    fn follow(&mut self, host: &str, now: Instant) -> Option<Arc<Login>> {
        let login = self.current(host, now);
        if login.is_none() {
            let up = Mutex::new(None);
            self.0
                .insert(host.to_string(), Arc::new(Login { began: now, up }));
        }
        login
    }
}

static LOGINS: LazyLock<Mutex<Logins>> = LazyLock::new(Default::default);

/// Hold a pane about to open on `ssh` back while another is still logging in there.
/// True when it joins a connection that others bring up, false when it is to bring
/// one up itself.
pub fn enter(ssh: &SshSettings) -> bool {
    // Win32-OpenSSH can't share a connection, so there is nothing to wait for.
    if cfg!(windows) {
        return false;
    }
    let host = crate::sshexec::host_key(ssh);
    let ahead = LOGINS.lock().unwrap().follow(&host, Instant::now());
    match ahead {
        Some(login) => {
            login.wait(|| is_shared(ssh));
            true
        }
        None => is_shared(ssh),
    }
}

/// Hold a command about to run on `ssh` back while a pane is still logging in there.
pub fn wait_behind_panes(ssh: &SshSettings) {
    if cfg!(windows) {
        return;
    }
    let host = crate::sshexec::host_key(ssh);
    let login = LOGINS.lock().unwrap().current(&host, Instant::now());
    if let Some(up) = login.and_then(|login| login.wait(|| is_shared(ssh))) {
        std::thread::sleep(HEAD_START.saturating_sub(up.elapsed()));
    }
}

fn is_shared(ssh: &SshSettings) -> bool {
    crate::osproc::command("ssh")
        .args(["-O", "check"])
        .args(config::ssh_exec_args(ssh))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    #[test]
    fn the_first_pane_goes_ahead_and_the_rest_follow_it() {
        let mut logins = Logins::default();
        let start = Instant::now();
        let soon = start + Duration::from_millis(20);
        assert!(logins.follow("dev@box:22", start).is_none());
        assert_eq!(logins.follow("dev@box:22", soon).unwrap().began, start);
        assert_eq!(logins.follow("dev@box:22", soon).unwrap().began, start);
        assert!(
            logins.follow("dev@other:22", soon).is_none(),
            "another host has a login of its own"
        );
    }

    #[test]
    fn a_login_that_took_too_long_is_followed_no_more() {
        let mut logins = Logins::default();
        let start = Instant::now();
        let late = start + WAIT;
        assert!(logins.follow("dev@box:22", start).is_none());
        assert!(logins.follow("dev@box:22", late).is_none());
        assert_eq!(logins.follow("dev@box:22", late).unwrap().began, late);
    }

    #[test]
    fn a_command_waits_on_a_login_but_never_stands_for_one() {
        let mut logins = Logins::default();
        let start = Instant::now();
        assert!(logins.current("dev@box:22", start).is_none());
        assert!(
            logins.follow("dev@box:22", start).is_none(),
            "the pane still goes ahead"
        );
        assert!(logins.current("dev@box:22", start).is_some());
        assert!(logins.current("dev@box:22", start + WAIT).is_none());
    }

    #[test]
    fn a_login_that_never_gets_through_is_not_asked_about_again() {
        let login = Login {
            began: Instant::now() - WAIT,
            up: Mutex::new(None),
        };
        assert_eq!(login.wait(|| panic!("its time is up")), None);
    }

    #[test]
    fn a_crowd_asks_once_whether_the_connection_is_up() {
        let login = Login {
            began: Instant::now(),
            up: Mutex::new(None),
        };
        let asked = AtomicUsize::new(0);
        std::thread::scope(|scope| {
            for _ in 0..20 {
                scope.spawn(|| {
                    let up = login.wait(|| asked.fetch_add(1, Ordering::Relaxed) == 1);
                    assert!(up.is_some());
                });
            }
        });
        assert_eq!(asked.load(Ordering::Relaxed), 2);
    }
}
