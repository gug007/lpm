//! macOS starts an app with a soft limit of 256 open files, and every terminal
//! holds three (the pty plus the copies its reader and writer keep), so a few
//! dozen tabs next to sockets, watchers and git children ran the app out, and
//! any read then failed with "Too many open files". The hard limit is far
//! higher, so the soft one is raised once at startup. Children inherit it.

#[cfg(unix)]
const WANTED: libc::rlim_t = 10240;

#[cfg(unix)]
pub fn raise() {
    let Some(mut limit) = current() else {
        return;
    };
    if let Some(soft) = raised(limit.rlim_cur, ceiling(limit.rlim_max)) {
        limit.rlim_cur = soft;
        unsafe { libc::setrlimit(libc::RLIMIT_NOFILE, &limit) };
    }
}

/// Windows has no small per-process handle limit to raise.
#[cfg(not(unix))]
pub fn raise() {}

#[cfg(unix)]
fn current() -> Option<libc::rlimit> {
    let mut limit = libc::rlimit {
        rlim_cur: 0,
        rlim_max: 0,
    };
    (unsafe { libc::getrlimit(libc::RLIMIT_NOFILE, &mut limit) } == 0).then_some(limit)
}

#[cfg(unix)]
fn ceiling(hard: libc::rlim_t) -> libc::rlim_t {
    #[cfg(target_os = "macos")]
    if let Some(max) = per_process_max() {
        return hard.min(max);
    }
    hard
}

/// macOS refuses a soft limit above `kern.maxfilesperproc`, even when the hard
/// limit is unlimited.
#[cfg(target_os = "macos")]
fn per_process_max() -> Option<libc::rlim_t> {
    let mut value: libc::c_int = 0;
    let mut size = std::mem::size_of::<libc::c_int>();
    let ok = unsafe {
        libc::sysctlbyname(
            c"kern.maxfilesperproc".as_ptr(),
            (&mut value as *mut libc::c_int).cast(),
            &mut size,
            std::ptr::null_mut(),
            0,
        )
    } == 0;
    (ok && value > 0).then_some(value as libc::rlim_t)
}

#[cfg(unix)]
fn raised(soft: libc::rlim_t, ceiling: libc::rlim_t) -> Option<libc::rlim_t> {
    let wanted = WANTED.min(ceiling);
    (wanted > soft).then_some(wanted)
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn raises_toward_the_wanted_limit_within_the_ceiling_and_never_lowers() {
        for (soft, ceiling, expected) in [
            (256, libc::RLIM_INFINITY, Some(WANTED)),
            (1024, 524288, Some(WANTED)),
            (256, 4096, Some(4096)),
            (256, 256, None),
            (65536, libc::RLIM_INFINITY, None),
        ] {
            assert_eq!(
                raised(soft, ceiling),
                expected,
                "soft {soft}, ceiling {ceiling}"
            );
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn macos_caps_an_unlimited_hard_limit() {
        assert!(ceiling(libc::RLIM_INFINITY) < libc::RLIM_INFINITY);
    }

    #[test]
    fn raise_leaves_nothing_more_to_raise() {
        raise();
        let limit = current().unwrap();
        assert_eq!(raised(limit.rlim_cur, ceiling(limit.rlim_max)), None);
    }
}
