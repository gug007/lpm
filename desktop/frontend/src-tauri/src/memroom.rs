//! Whether this computer is short of memory, by its system's own account. Heavy
//! work that another computer could take isn't started here then (runqueue.rs).

/// macOS's own warning comes while much can still be freed (seen at 42%), so only
/// its critical level counts, or little left.
#[cfg(target_os = "macos")]
pub(crate) fn short() -> bool {
    const CRITICAL: i32 = 4;
    const FREE_PERCENT: i32 = 20;
    let read = |name: &std::ffi::CStr| {
        let mut value: libc::c_int = 0;
        let mut size = std::mem::size_of::<libc::c_int>();
        let rc = unsafe {
            libc::sysctlbyname(
                name.as_ptr(),
                (&mut value as *mut libc::c_int).cast(),
                &mut size,
                std::ptr::null_mut(),
                0,
            )
        };
        (rc == 0).then_some(value)
    };
    read(c"kern.memorystatus_vm_pressure_level").is_some_and(|level| level >= CRITICAL)
        || read(c"kern.memorystatus_level").is_some_and(|free| free < FREE_PERCENT)
}

#[cfg(target_os = "linux")]
pub(crate) fn short() -> bool {
    std::fs::read_to_string("/proc/meminfo").is_ok_and(|info| little_available(&info))
}

/// Whether `/proc/meminfo` says less than a tenth can still be had.
#[cfg(any(target_os = "linux", test))]
fn little_available(info: &str) -> bool {
    let kb = |key: &str| -> Option<u64> {
        let line = info.lines().find_map(|l| l.strip_prefix(key))?;
        line.trim_start_matches(':')
            .split_whitespace()
            .next()?
            .parse()
            .ok()
    };
    match (kb("MemAvailable"), kb("MemTotal")) {
        (Some(available), Some(total)) => available * 10 < total,
        _ => false,
    }
}

#[cfg(windows)]
pub(crate) fn short() -> bool {
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    const USED_PERCENT: u32 = 90;
    let mut status: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
    status.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
    unsafe { GlobalMemoryStatusEx(&mut status) != 0 && status.dwMemoryLoad >= USED_PERCENT }
}

#[cfg(not(any(target_os = "macos", target_os = "linux", windows)))]
pub(crate) fn short() -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn linux_is_short_below_a_tenth() {
        let info = |kb: u64| format!("MemTotal:  1000 kB\nMemFree: 5 kB\nMemAvailable:  {kb} kB\n");
        assert!(little_available(&info(99)));
        assert!(!little_available(&info(100)));
        assert!(!little_available("MemTotal: 1000 kB\n"), "unknown");
    }
}
