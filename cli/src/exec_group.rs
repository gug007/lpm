//! What a command run on this computer (exec_here.rs) starts stays together: it
//! gets a session of its own, without a terminal, as on another computer. A
//! Ctrl+C then reaches `lpm exec` alone, and the app, which hears it go, stops
//! the command with all it started. When the command's shell was hit too, it died
//! first, and what it had left in the background was nobody's to stop.
//!
//! Without the app, `lpm exec` stops that session itself as it goes. Windows has
//! no sessions: there the console still ends the command along with `lpm exec`.

use std::os::fd::{AsRawFd, RawFd};
use std::os::unix::net::UnixStream;
use std::os::unix::process::CommandExt;
use std::process::Command;
use std::sync::atomic::{AtomicI32, Ordering};

/// The session running now, and the connection to the app, for [`end`]. One
/// command runs here at a time.
static GROUP: AtomicI32 = AtomicI32::new(0);
static APP: AtomicI32 = AtomicI32::new(-1);

const ENDS_US: [libc::c_int; 4] = [libc::SIGINT, libc::SIGTERM, libc::SIGHUP, libc::SIGQUIT];

pub fn own_session(cmd: &mut Command) {
    unsafe {
        cmd.pre_exec(|| {
            libc::setsid();
            Ok(())
        });
    }
}

/// Stops the session `leader` began if this ends without the app, until dropped.
pub struct Watch;

impl Watch {
    pub fn over(leader: u32, app: &UnixStream) -> Watch {
        APP.store(app.as_raw_fd(), Ordering::SeqCst);
        GROUP.store(leader as i32, Ordering::SeqCst);
        ENDS_US.into_iter().for_each(catch);
        Watch
    }
}

impl Drop for Watch {
    fn drop(&mut self) {
        GROUP.store(0, Ordering::SeqCst);
    }
}

/// Have [`end`] run on `signal`, unless this was started to ignore it (`nohup`).
fn catch(signal: libc::c_int) {
    unsafe {
        let mut now: libc::sigaction = std::mem::zeroed();
        libc::sigaction(signal, std::ptr::null(), &mut now);
        if now.sa_sigaction == libc::SIG_DFL {
            libc::signal(signal, end as *const () as libc::sighandler_t);
        }
    }
}

/// Only what a signal handler may call.
extern "C" fn end(signal: libc::c_int) {
    let group = GROUP.swap(0, Ordering::SeqCst);
    unsafe {
        if group > 1 && gone(APP.load(Ordering::SeqCst)) {
            libc::kill(-group, libc::SIGHUP);
            libc::kill(-group, libc::SIGTERM);
        }
        libc::signal(signal, libc::SIG_DFL);
        libc::raise(signal);
    }
}

/// Whether the other end of `fd` is closed: there is nothing left to read, rather
/// than nothing yet.
fn gone(fd: RawFd) -> bool {
    let mut byte = 0u8;
    let flags = libc::MSG_PEEK | libc::MSG_DONTWAIT;
    unsafe { libc::recv(fd, (&mut byte as *mut u8).cast(), 1, flags) == 0 }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Shutdown;

    #[test]
    fn the_app_is_gone_once_it_closes_its_end() {
        let (app, here) = UnixStream::pair().unwrap();
        assert!(!gone(here.as_raw_fd()));
        // Not a drop: a process another test is starting can still hold a copy of it.
        app.shutdown(Shutdown::Both).unwrap();
        assert!(gone(here.as_raw_fd()));
    }

    #[test]
    fn a_command_leads_a_session_of_its_own() {
        let mut cmd = Command::new("/bin/sh");
        cmd.args(["-c", "sleep 30"]);
        own_session(&mut cmd);
        let mut child = cmd.spawn().unwrap();
        let pid = child.id() as i32;
        assert_eq!(unsafe { libc::getsid(pid) }, pid);
        unsafe { libc::kill(-pid, libc::SIGKILL) };
        child.wait().unwrap();
    }
}
