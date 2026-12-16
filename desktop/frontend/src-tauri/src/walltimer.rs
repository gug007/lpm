//! One timer that runs a hook at a time of day. A plain wait counts only the
//! time the machine was awake, so one that slept past the moment would be hours
//! late. The system's own wall-clock timer isn't: it goes off as the machine
//! wakes, and as soon as a clock set by hand passes it. Nothing ticks meanwhile.

use std::sync::OnceLock;

static HOOK: OnceLock<fn()> = OnceLock::new();

/// Runs `hook` each time an aimed-at moment arrives, on a thread of the
/// system's or the timer's own. Only the first call takes effect.
pub fn start(hook: fn()) {
    if HOOK.set(hook).is_ok() {
        platform::start();
    }
}

/// Points the timer at `at` (Unix seconds), or at nothing. One already past
/// goes off at once.
pub fn aim(at: Option<i64>) {
    platform::aim(at);
}

fn run_hook() {
    if let Some(hook) = HOOK.get() {
        hook();
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use std::ffi::c_void;
    use std::sync::OnceLock;

    type Object = *mut c_void;

    #[repr(C)]
    struct SourceType {
        _opaque: [u8; 0],
    }

    const FOREVER: u64 = u64::MAX;
    const LEEWAY_NS: u64 = 1_000_000_000;

    extern "C" {
        static _dispatch_source_type_timer: SourceType;
        fn dispatch_source_create(
            kind: *const SourceType,
            handle: usize,
            mask: usize,
            queue: Object,
        ) -> Object;
        fn dispatch_source_set_event_handler_f(source: Object, handler: extern "C" fn(Object));
        fn dispatch_source_set_timer(source: Object, start: u64, interval: u64, leeway: u64);
        fn dispatch_walltime(when: *const libc::timespec, delta: i64) -> u64;
        fn dispatch_resume(object: Object);
    }

    struct Timer(Object);
    unsafe impl Send for Timer {}
    unsafe impl Sync for Timer {}

    static TIMER: OnceLock<Timer> = OnceLock::new();

    extern "C" fn on_time(_: Object) {
        super::run_hook();
    }

    pub fn start() {
        TIMER.get_or_init(|| unsafe {
            let source = dispatch_source_create(
                &raw const _dispatch_source_type_timer,
                0,
                0,
                std::ptr::null_mut(),
            );
            if !source.is_null() {
                dispatch_source_set_event_handler_f(source, on_time);
                dispatch_source_set_timer(source, FOREVER, FOREVER, 0);
                dispatch_resume(source);
            }
            Timer(source)
        });
    }

    pub fn aim(at: Option<i64>) {
        let Some(Timer(source)) = TIMER.get().filter(|t| !t.0.is_null()) else {
            return;
        };
        let start = at.map_or(FOREVER, |at| {
            let when = libc::timespec {
                tv_sec: at,
                tv_nsec: 0,
            };
            unsafe { dispatch_walltime(&when, 0) }
        });
        unsafe { dispatch_source_set_timer(*source, start, FOREVER, LEEWAY_NS) };
    }
}

#[cfg(all(unix, not(target_os = "macos")))]
mod platform {
    use std::fs::File;
    use std::io::{ErrorKind, Read};
    use std::os::fd::{AsRawFd, FromRawFd};
    use std::sync::OnceLock;

    static TIMER: OnceLock<File> = OnceLock::new();

    pub fn start() {
        let fd = unsafe { libc::timerfd_create(libc::CLOCK_REALTIME, libc::TFD_CLOEXEC) };
        if fd < 0 {
            eprintln!("warning: couldn't set up the wall-clock timer");
            return;
        }
        let timer = TIMER.get_or_init(|| unsafe { File::from_raw_fd(fd) });
        std::thread::Builder::new()
            .name("walltimer".into())
            .spawn(move || {
                let mut expirations = [0u8; 8];
                let mut reader = timer;
                loop {
                    match reader.read(&mut expirations) {
                        Ok(_) => super::run_hook(),
                        // The clock was set, or jumped as the machine woke.
                        Err(e) if e.raw_os_error() == Some(libc::ECANCELED) => super::run_hook(),
                        Err(e) if e.kind() == ErrorKind::Interrupted => {}
                        Err(_) => return,
                    }
                }
            })
            .ok();
    }

    pub fn aim(at: Option<i64>) {
        let Some(timer) = TIMER.get() else {
            return;
        };
        let mut spec: libc::itimerspec = unsafe { std::mem::zeroed() };
        // All zeros turns it off.
        spec.it_value.tv_sec = at.map_or(0, |at| at.max(1)) as libc::time_t;
        unsafe {
            libc::timerfd_settime(
                timer.as_raw_fd(),
                libc::TFD_TIMER_ABSTIME | libc::TFD_TIMER_CANCEL_ON_SET,
                &spec,
                std::ptr::null_mut(),
            );
        }
    }
}

#[cfg(windows)]
mod platform {
    use std::sync::OnceLock;
    use windows_sys::Win32::Foundation::{HANDLE, WAIT_OBJECT_0};
    use windows_sys::Win32::System::Threading::{
        CancelWaitableTimer, CreateWaitableTimerW, SetWaitableTimer, WaitForSingleObject, INFINITE,
    };

    /// Seconds from Windows' epoch, 1601, to Unix's.
    const EPOCH_GAP_SECS: i64 = 11_644_473_600;
    const TICKS_PER_SEC: i64 = 10_000_000;

    struct Timer(HANDLE);
    unsafe impl Send for Timer {}
    unsafe impl Sync for Timer {}

    static TIMER: OnceLock<Timer> = OnceLock::new();

    pub fn start() {
        let Timer(timer) = TIMER.get_or_init(|| {
            Timer(unsafe { CreateWaitableTimerW(std::ptr::null(), 0, std::ptr::null()) })
        });
        if timer.is_null() {
            eprintln!("warning: couldn't set up the wall-clock timer");
            return;
        }
        std::thread::Builder::new()
            .name("walltimer".into())
            .spawn(|| {
                let Some(Timer(timer)) = TIMER.get() else {
                    return;
                };
                while unsafe { WaitForSingleObject(*timer, INFINITE) } == WAIT_OBJECT_0 {
                    super::run_hook();
                }
            })
            .ok();
    }

    pub fn aim(at: Option<i64>) {
        let Some(Timer(timer)) = TIMER.get().filter(|t| !t.0.is_null()) else {
            return;
        };
        unsafe {
            match at {
                // A positive due time is a moment in UTC; a negative one a wait.
                Some(at) => {
                    let due = (at + EPOCH_GAP_SECS) * TICKS_PER_SEC;
                    SetWaitableTimer(*timer, &due, 0, None, std::ptr::null(), 0);
                }
                None => {
                    CancelWaitableTimer(*timer);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::time::{Duration, Instant};

    static RAN: AtomicUsize = AtomicUsize::new(0);

    fn now() -> i64 {
        crate::status::now_millis() / 1000
    }

    fn runs_within(limit: Duration) -> bool {
        let before = RAN.load(Ordering::SeqCst);
        let started = Instant::now();
        while started.elapsed() < limit {
            if RAN.load(Ordering::SeqCst) > before {
                return true;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        false
    }

    #[test]
    fn it_goes_off_at_the_moment_it_was_last_aimed_at() {
        start(|| {
            RAN.fetch_add(1, Ordering::SeqCst);
        });
        aim(Some(now() + 3600));
        assert!(!runs_within(Duration::from_millis(300)), "an hour off");
        aim(Some(now() + 1));
        assert!(runs_within(Duration::from_secs(10)), "aimed nearer");
        assert!(!runs_within(Duration::from_millis(1500)), "only once");
        aim(Some(now() - 60));
        assert!(runs_within(Duration::from_secs(10)), "already past");
        aim(Some(now() + 1));
        aim(None);
        assert!(
            !runs_within(Duration::from_millis(2500)),
            "aimed at nothing"
        );
    }
}
