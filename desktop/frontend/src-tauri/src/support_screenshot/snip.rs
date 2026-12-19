// The Snipping Tool's snip. It puts what the user snips on the clipboard, so
// the clipboard is watched until a picture lands there. Its overlay takes the
// front while it's open, so lpm in front again with no picture is a cancel.
use std::path::Path;
use std::time::{Duration, Instant};

use windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow;

use crate::clipboard::{picture_png, sequence};

const STEP: Duration = Duration::from_millis(100);
/// How soon the overlay comes up.
const OPENS: Duration = Duration::from_secs(5);
/// A snip's picture can land a moment after lpm is back in front.
const LANDS: Duration = Duration::from_millis(800);
const LONGEST: Duration = Duration::from_secs(300);

pub(super) fn capture(path: &Path) -> Result<(), String> {
    let lpm = unsafe { GetForegroundWindow() };
    let mut seen = sequence();
    tauri_plugin_opener::open_url("ms-screenclip:", None::<&str>)
        .map_err(|e| format!("Couldn't open the Snipping Tool: {e}"))?;
    let started = Instant::now();
    let mut away = false;
    let mut back: Option<Instant> = None;
    while started.elapsed() < LONGEST {
        std::thread::sleep(STEP);
        let now = sequence();
        if now != seen {
            seen = now;
            if let Some(png) = picture_png() {
                return std::fs::write(path, png?).map_err(|e| e.to_string());
            }
        }
        if unsafe { GetForegroundWindow() } != lpm {
            away = true;
            back = None;
        } else if away {
            if back.get_or_insert_with(Instant::now).elapsed() >= LANDS {
                return Ok(());
            }
        } else if started.elapsed() >= OPENS {
            return Err(
                "The Snipping Tool didn't open. Attach a screenshot with A file… instead.".into(),
            );
        }
    }
    Ok(())
}
