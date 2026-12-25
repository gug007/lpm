use std::time::Duration;

/// How long since anyone used the keyboard, mouse or trackpad. None where the
/// system doesn't say.
#[cfg(target_os = "macos")]
pub(crate) fn away_for() -> Option<Duration> {
    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventSourceSecondsSinceLastEventType(state: i32, event_type: u32) -> f64;
    }
    const COMBINED_SESSION_STATE: i32 = 0;
    const ANY_INPUT_EVENT: u32 = u32::MAX;
    let secs =
        unsafe { CGEventSourceSecondsSinceLastEventType(COMBINED_SESSION_STATE, ANY_INPUT_EVENT) };
    Some(Duration::try_from_secs_f64(secs).unwrap_or_default())
}

#[cfg(windows)]
pub(crate) fn away_for() -> Option<Duration> {
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    let mut last = LASTINPUTINFO {
        cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    if unsafe { GetLastInputInfo(&mut last) } == 0 {
        return Some(Duration::ZERO);
    }
    Some(Duration::from_millis(u64::from(
        unsafe { GetTickCount() }.wrapping_sub(last.dwTime),
    )))
}

#[cfg(not(any(target_os = "macos", windows)))]
pub(crate) fn away_for() -> Option<Duration> {
    None
}
