// Bringing another program's window in front of lpm's, which the system allows
// only at the word of the program in front.

/// Let whichever program is asked next come forward. Windows only flashes a
/// background program's taskbar button without it.
pub fn allow() {
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::UI::WindowsAndMessaging::{AllowSetForegroundWindow, ASFW_ANY};
        AllowSetForegroundWindow(ASFW_ANY);
    }
}
