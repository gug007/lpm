// A short screen recording of lpm for a support report: a video of lpm's
// window, and a picture of it after each click, which the agent can read where
// it can't watch the video. macOS 15 and later records it
// (support_recording/macos.rs); elsewhere it isn't offered.
use crate::rt::AppHandle;

#[cfg(target_os = "macos")]
#[path = "support_recording/macos.rs"]
mod macos;

#[cfg(not(target_os = "macos"))]
const ELSEWHERE: &str = "Recording lpm works on macOS 15 and later.";

#[tauri::command]
pub fn support_recording_available() -> bool {
    #[cfg(target_os = "macos")]
    return macos::available();
    #[cfg(not(target_os = "macos"))]
    false
}

/// Starts recording lpm's window, for `limit_ms` at most when no stop comes.
#[tauri::command(async)]
pub fn start_support_recording(app: AppHandle, limit_ms: u64) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return macos::begin(&app, std::time::Duration::from_millis(limit_ms));
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, limit_ms);
        Err(ELSEWHERE.into())
    }
}

/// A picture of lpm's window as it is now, beside the video; its path.
#[tauri::command(async)]
pub fn support_recording_frame() -> Result<String, String> {
    #[cfg(target_os = "macos")]
    return macos::frame();
    #[cfg(not(target_os = "macos"))]
    Err(ELSEWHERE.into())
}

/// Ends the recording; the video's path.
#[tauri::command(async)]
pub fn stop_support_recording() -> Result<String, String> {
    #[cfg(target_os = "macos")]
    return macos::end();
    #[cfg(not(target_os = "macos"))]
    Err(ELSEWHERE.into())
}
