// A screenshot the user takes for a support report, with the tool their
// system has for it: an area they drag out, or a window they pick.
use crate::support_attach::{attachment_path, discard};

#[cfg(target_os = "linux")]
#[path = "support_screenshot/portal.rs"]
mod portal;
#[cfg(target_os = "linux")]
use portal::capture;
#[cfg(windows)]
#[path = "support_screenshot/snip.rs"]
mod snip;
#[cfg(windows)]
use snip::capture;

/// The screenshot's path; empty when the user cancels.
#[tauri::command(async)]
pub fn take_support_screenshot() -> Result<String, String> {
    let path = attachment_path("screenshot.png")?;
    let taken = capture(&path);
    if taken.is_ok() && path.exists() {
        return Ok(path.to_string_lossy().into_owned());
    }
    discard(&path);
    taken.map(|()| String::new())
}

/// macOS: Space and a click pick a window instead of an area.
#[cfg(target_os = "macos")]
fn capture(path: &std::path::Path) -> Result<(), String> {
    crate::osproc::command("screencapture")
        .args(["-i", "-x"])
        .arg(path)
        .status()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(not(any(target_os = "macos", windows, target_os = "linux")))]
fn capture(_: &std::path::Path) -> Result<(), String> {
    Err("lpm can't take a screenshot here. Attach one with A file… instead.".into())
}
