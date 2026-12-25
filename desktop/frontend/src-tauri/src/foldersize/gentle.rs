//! Reading the disk behind everything else, for work nobody is waiting for
//! while somebody uses the computer.
use std::cell::Cell;

thread_local! {
    static GENTLE: Cell<bool> = const { Cell::new(false) };
}

/// Runs `work` with this thread, and those `measure` starts from it, reading the
/// disk at low priority. A system that won't have it runs `work` as usual.
pub(crate) fn gently<T>(work: impl FnOnce() -> T) -> T {
    let _until_done = Lowered {
        was_gentle: GENTLE.replace(true),
        before: system::lower(),
    };
    work()
}

pub(super) fn is_gentle() -> bool {
    GENTLE.get()
}

struct Lowered {
    was_gentle: bool,
    before: Option<system::Priority>,
}

impl Drop for Lowered {
    fn drop(&mut self) {
        GENTLE.set(self.was_gentle);
        if let Some(before) = self.before {
            system::restore(before);
        }
    }
}

#[cfg(target_os = "macos")]
mod system {
    use libc::c_int;

    pub(super) type Priority = c_int;

    // <sys/resource.h>, which libc leaves out.
    const IOPOL_TYPE_DISK: c_int = 0;
    const IOPOL_SCOPE_THREAD: c_int = 1;
    const IOPOL_UTILITY: c_int = 4;

    extern "C" {
        fn getiopolicy_np(kind: c_int, scope: c_int) -> c_int;
        fn setiopolicy_np(kind: c_int, scope: c_int, policy: c_int) -> c_int;
    }

    pub(super) fn current() -> Option<Priority> {
        let policy = unsafe { getiopolicy_np(IOPOL_TYPE_DISK, IOPOL_SCOPE_THREAD) };
        (policy >= 0).then_some(policy)
    }

    pub(super) fn lower() -> Option<Priority> {
        let before = current()?;
        restore(IOPOL_UTILITY).then_some(before)
    }

    pub(super) fn restore(policy: Priority) -> bool {
        unsafe { setiopolicy_np(IOPOL_TYPE_DISK, IOPOL_SCOPE_THREAD, policy) == 0 }
    }
}

#[cfg(target_os = "linux")]
mod system {
    use libc::{c_int, c_long};

    pub(super) type Priority = c_int;

    // <linux/ioprio.h>. Nobody, as a process, is the calling thread.
    const IOPRIO_WHO_PROCESS: c_int = 1;
    const CALLER: c_int = 0;
    const LAST_BEST_EFFORT: c_int = (2 << 13) | 7;

    pub(super) fn current() -> Option<Priority> {
        let said = unsafe { libc::syscall(libc::SYS_ioprio_get, IOPRIO_WHO_PROCESS, CALLER) };
        Priority::try_from(said).ok().filter(|said| *said >= 0)
    }

    pub(super) fn lower() -> Option<Priority> {
        let before = current()?;
        restore(LAST_BEST_EFFORT).then_some(before)
    }

    pub(super) fn restore(priority: Priority) -> bool {
        const DONE: c_long = 0;
        let set = libc::SYS_ioprio_set;
        unsafe { libc::syscall(set, IOPRIO_WHO_PROCESS, CALLER, priority) == DONE }
    }
}

#[cfg(windows)]
mod system {
    use windows_sys::Win32::System::Threading::{
        GetCurrentThread, SetThreadPriority, THREAD_MODE_BACKGROUND_BEGIN,
        THREAD_MODE_BACKGROUND_END,
    };

    /// Windows remembers what it was itself.
    pub(super) type Priority = ();

    /// None too when it's in the background already, which then isn't ours to end.
    pub(super) fn lower() -> Option<Priority> {
        let begun = unsafe { SetThreadPriority(GetCurrentThread(), THREAD_MODE_BACKGROUND_BEGIN) };
        (begun != 0).then_some(())
    }

    pub(super) fn restore((): Priority) -> bool {
        unsafe { SetThreadPriority(GetCurrentThread(), THREAD_MODE_BACKGROUND_END) != 0 }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    use system::current;

    #[cfg(windows)]
    fn current() -> Option<i32> {
        use windows_sys::Win32::System::Threading::{GetCurrentThread, GetThreadPriority};
        Some(unsafe { GetThreadPriority(GetCurrentThread()) })
    }

    #[test]
    fn the_priority_is_back_afterwards() {
        let before = current();
        assert!(!is_gentle());
        let (during, answer) = gently(|| {
            assert!(is_gentle());
            let outer = current();
            gently(|| ());
            assert!(is_gentle(), "one inside another ends only itself");
            assert_eq!(current(), outer);
            (outer, 7)
        });
        assert_eq!(answer, 7);
        assert_eq!(current(), before);
        assert!(!is_gentle());
        #[cfg(target_os = "macos")]
        assert_ne!(during, before);
        let _ = during;
    }

    #[test]
    fn the_priority_is_back_after_a_panic() {
        let before = current();
        let failed = std::panic::catch_unwind(|| gently(|| panic!("on purpose")));
        assert!(failed.is_err());
        assert_eq!(current(), before);
        assert!(!is_gentle());
    }
}
