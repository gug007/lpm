// What lpm needs from the machine before it can open a window: a display on
// Linux, the WebView2 runtime on Windows. Tauri panics without them, which is
// reported as a crash and, on Linux, never says what to do about it.

/// Says what is missing and ends the process. The exit code stays a failure, so
/// a host's supervisor tries again as it does after a crash.
#[cfg(any(target_os = "linux", windows))]
pub fn require_window_system() {
    // Both are the calls Tauri makes a moment later, on the same thread, so
    // this can't turn away a machine that Tauri would have started on.
    #[cfg(target_os = "linux")]
    let missing = gtk::init().is_err();
    #[cfg(windows)]
    let missing = tauri::webview_version().is_err();

    if missing {
        explain();
        std::process::exit(1);
    }
}

#[cfg(target_os = "linux")]
fn explain() {
    let set = |name: &str| std::env::var(name).ok().filter(|v| !v.is_empty());
    let display = set("WAYLAND_DISPLAY").or_else(|| set("DISPLAY"));
    eprintln!("{}", no_display(display.as_deref(), crate::sys::headless()));
}

#[cfg(any(target_os = "linux", test))]
fn no_display(display: Option<&str>, headless: bool) -> String {
    let problem = match display {
        Some(display) => format!("lpm can't open the display {display}."),
        None => "lpm can't open a window: no display is set.".to_string(),
    };
    let remedy = if headless {
        "On a server lpm runs as a service with a display of its own.\n\
         Start it with: systemctl start lpm (in a container: lpm-host start)\n\
         See what's wrong with: systemctl status lpm-xvfb lpm-wm lpm (in a container: lpm-host status)"
    } else {
        "Open lpm from your desktop session."
    };
    format!("{problem}\n{remedy}")
}

#[cfg(windows)]
fn explain() {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        MessageBoxW, IDOK, MB_ICONERROR, MB_OKCANCEL, MB_SETFOREGROUND,
    };

    const DOWNLOAD: &str = "https://developer.microsoft.com/en-us/microsoft-edge/webview2";
    const MISSING: &str = "lpm needs the Microsoft Edge WebView2 Runtime, and it isn't installed \
                           for this Windows account.";

    if crate::sys::headless() {
        eprintln!("{MISSING}\nGet it from {DOWNLOAD}");
        return;
    }
    let wide = |s: &str| -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() };
    let text = wide(&format!(
        "{MISSING}\n\nPress OK to open its download page. Once it's installed, open lpm again."
    ));
    let caption = wide("lpm");
    let answer = unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            text.as_ptr(),
            caption.as_ptr(),
            MB_OKCANCEL | MB_ICONERROR | MB_SETFOREGROUND,
        )
    };
    if answer == IDOK {
        let _ = tauri_plugin_opener::open_url(DOWNLOAD, None::<&str>);
    }
}

#[cfg(test)]
mod tests {
    use super::no_display;

    #[test]
    fn a_host_is_told_to_use_its_service() {
        let text = no_display(None, true);
        assert!(text.contains("no display is set"), "{text}");
        assert!(text.contains("systemctl start lpm"), "{text}");
        assert!(text.contains("lpm-host start"), "{text}");
    }

    #[test]
    fn a_display_that_does_not_answer_is_named() {
        let text = no_display(Some(":99"), true);
        assert!(text.contains("the display :99"), "{text}");
        assert!(text.contains("systemctl status lpm-xvfb"), "{text}");
    }

    #[test]
    fn a_desktop_is_not_sent_to_a_service() {
        let text = no_display(Some(":0"), false);
        assert!(text.contains("desktop session"), "{text}");
        assert!(!text.contains("systemctl"), "{text}");
    }
}
