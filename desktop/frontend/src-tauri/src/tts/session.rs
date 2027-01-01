// The one Kokoro speaking at a time. Starting one takes a while (its Python is
// looked for, then started), and a Stop or a newer reading in the meantime must
// win, so a reading is numbered before that and kept only while it's the newest.
use std::process::Child;
use std::sync::{Arc, Mutex, MutexGuard};

#[derive(Clone, Default)]
pub struct TtsState(Arc<Mutex<Speaking>>);

#[derive(Default)]
struct Speaking {
    newest: u64,
    session: Option<Session>,
}

struct Session {
    child: Child,
    paused: bool,
    id: u64,
}

impl TtsState {
    fn lock(&self) -> MutexGuard<'_, Speaking> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Numbers a reading about to start, which makes any other stale.
    pub(super) fn claim(&self) -> u64 {
        let mut speaking = self.lock();
        speaking.newest += 1;
        speaking.newest
    }

    /// Ends the Kokoro that's speaking. Says whether there was one.
    pub(super) fn end(&self) -> bool {
        let session = self.lock().session.take();
        let Some(mut session) = session else {
            return false;
        };
        kill(&mut session.child);
        true
    }

    /// Ends the Kokoro that's speaking, and any still starting once it has.
    pub(super) fn stop(&self) -> bool {
        self.claim();
        self.end()
    }

    /// Makes `child` the one speaking, unless it was stopped or replaced while
    /// it was starting: then it ends here.
    pub(super) fn keep(&self, mut child: Child, id: u64) -> bool {
        let mut speaking = self.lock();
        if speaking.newest != id {
            drop(speaking);
            kill(&mut child);
            return false;
        }
        speaking.session = Some(Session {
            child,
            paused: false,
            id,
        });
        true
    }

    pub(super) fn is_current(&self, id: u64) -> bool {
        self.lock().session.as_ref().is_some_and(|s| s.id == id)
    }

    /// Reaps reading `id` once its output ends, and says whether it was playing
    /// rather than paused. None when a Stop or a new reading already took it.
    pub(super) fn finished(&self, id: u64) -> Option<bool> {
        let mut session = {
            let mut speaking = self.lock();
            speaking.session.take_if(|s| s.id == id)?
        };
        let _ = session.child.wait();
        Some(!session.paused)
    }

    pub(super) fn pause(&self, pause: bool) -> Result<(), String> {
        let mut speaking = self.lock();
        let session = speaking.session.as_mut().ok_or("no active tts session")?;
        if session.paused == pause {
            let state = if pause { "paused" } else { "playing" };
            return Err(format!("tts is already {state}"));
        }
        let verb = if pause { "pause" } else { "resume" };
        freeze(session.child.id(), pause).map_err(|e| format!("{verb} tts: {e}"))?;
        session.paused = pause;
        Ok(())
    }
}

/// SIGKILL ends a stopped process too, and TerminateProcess a suspended one.
fn kill(child: &mut Child) {
    let _ = child.kill();
    let _ = child.wait();
}

/// Stop (`true`) or continue the synthesizer: SIGSTOP/SIGCONT, or on Windows
/// suspending/resuming every thread of the process.
fn freeze(pid: u32, stop: bool) -> std::io::Result<()> {
    #[cfg(unix)]
    {
        let sig = if stop { libc::SIGSTOP } else { libc::SIGCONT };
        if unsafe { libc::kill(pid as i32, sig) } != 0 {
            return Err(std::io::Error::last_os_error());
        }
        Ok(())
    }
    #[cfg(windows)]
    crate::procwin::suspend(pid, stop)
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::process::{Command, Stdio};

    fn kokoro() -> Child {
        Command::new("sleep")
            .arg("60")
            .stdout(Stdio::null())
            .spawn()
            .unwrap()
    }

    fn running(pid: u32) -> bool {
        unsafe { libc::kill(pid as i32, 0) == 0 }
    }

    #[test]
    fn a_stop_while_kokoro_starts_ends_it() {
        let state = TtsState::default();
        let id = state.claim();
        assert!(!state.stop());
        let child = kokoro();
        let pid = child.id();
        let kept = state.keep(child, id);
        let left = running(pid);
        state.end();
        assert!(!kept && !left, "stopped while starting, and still speaking");
    }

    #[test]
    fn the_newer_of_two_quick_readings_is_the_one_kept() {
        let state = TtsState::default();
        let older = state.claim();
        let newer = state.claim();
        assert!(state.keep(kokoro(), newer));
        let late = kokoro();
        let pid = late.id();
        let kept = state.keep(late, older);
        let current = state.is_current(newer);
        let left = running(pid);
        state.end();
        assert!(!kept && !left && current, "the older reading took over");
    }

    #[test]
    fn a_paused_kokoro_ends_on_stop() {
        let state = TtsState::default();
        let child = kokoro();
        let pid = child.id();
        assert!(state.keep(child, state.claim()));
        state.pause(true).unwrap();
        assert!(state.pause(true).is_err());
        assert!(state.stop());
        assert!(!running(pid));
    }

    #[test]
    fn a_reading_that_ends_is_reaped_once() {
        let state = TtsState::default();
        let id = state.claim();
        let child = Command::new("true").spawn().unwrap();
        assert!(state.keep(child, id));
        assert_eq!(state.finished(id + 1), None);
        assert_eq!(state.finished(id), Some(true));
        assert_eq!(state.finished(id), None);
    }
}
