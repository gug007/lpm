// Opening the main window on Windows. WebView2 turns a page down while another
// process holds lpm's browser data folder, or when that folder is damaged, and
// Tauri ends the app on the first refusal without a word to the user. So Tauri
// leaves the window to lpm, which tries again for a while, then says what is
// wrong and how to get past it.

use std::time::Duration;

/// Each try can take WebView2 a few seconds more to turn down.
const GIVE_UP_AFTER: Duration = Duration::from_secs(15);
const BETWEEN_TRIES: Duration = Duration::from_millis(500);

/// ERROR_BUSY: the data folder can't be taken.
/// ERROR_INVALID_STATE: it is in use by a WebView2 started with other options.
const FOLDER_TAKEN: &[&str] = &["0x800700AA", "0x8007139F"];

/// Tauri boxes WebView2's error, so its code is only to be had as text.
fn folder_taken(error: &str) -> bool {
    FOLDER_TAKEN.iter().any(|code| error.contains(code))
}

/// Runs `attempt`, told whether it is the first, until it works, fails for
/// another reason or `GIVE_UP_AFTER` has passed.
fn keep_trying<T, E: std::fmt::Display>(
    mut attempt: impl FnMut(bool) -> Result<T, E>,
    passed: impl Fn() -> Duration,
    wait: impl Fn(Duration),
) -> Result<T, E> {
    let mut result = attempt(true);
    while matches!(&result, Err(e) if folder_taken(&e.to_string())) && passed() < GIVE_UP_AFTER {
        wait(BETWEEN_TRIES);
        result = attempt(false);
    }
    result
}

fn explanation(folder: &str) -> String {
    format!(
        "lpm can't open its window: another program is using its browser data folder, or the \
         folder is damaged.\n\n\
         Restart Windows and open lpm again. If that doesn't help, rename this folder, and lpm \
         makes a new one:\n\n{folder}\n\n\
         Your projects and settings are kept somewhere else."
    )
}

#[cfg(windows)]
pub use win::*;

#[cfg(windows)]
mod win {
    use super::*;
    use crate::rt::{Rt, WebviewWindow};
    use tauri::{App, Context, Manager, WebviewWindowBuilder};

    /// Keeps Tauri from creating the windows in its config, for `open` to.
    pub fn leave_to_lpm(mut context: Context<Rt>) -> Context<Rt> {
        for window in &mut context.config_mut().app.windows {
            window.create = false;
        }
        context
    }

    pub fn open(app: &App<Rt>) -> tauri::Result<()> {
        for window in &app.config().app.windows {
            let started = std::time::Instant::now();
            keep_trying(
                |first| -> tauri::Result<WebviewWindow> {
                    let builder = WebviewWindowBuilder::from_config(app.handle(), window)?;
                    if first {
                        return builder.build();
                    }
                    // Out of sight until it holds a page: each refused try
                    // would otherwise flash an empty window.
                    let opened = builder.visible(false).build()?;
                    let _ = opened.show();
                    let _ = opened.set_focus();
                    Ok(opened)
                },
                || started.elapsed(),
                std::thread::sleep,
            )
            .inspect_err(|e| {
                if folder_taken(&e.to_string()) {
                    explain(app);
                }
            })?;
        }
        Ok(())
    }

    fn explain(app: &App<Rt>) {
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            MessageBoxW, MB_ICONERROR, MB_OK, MB_SETFOREGROUND,
        };
        let Ok(folder) = app.path().app_local_data_dir() else {
            return;
        };
        let text = explanation(&folder.display().to_string());
        if crate::sys::headless() {
            eprintln!("{text}");
            return;
        }
        let text = crate::sys::wide(text);
        let caption = crate::sys::wide("lpm");
        unsafe {
            MessageBoxW(
                std::ptr::null_mut(),
                text.as_ptr(),
                caption.as_ptr(),
                MB_OK | MB_ICONERROR | MB_SETFOREGROUND,
            );
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    // As Tauri reported it in LPM-DESKTOP-1A.
    const BUSY: &str = "runtime error: failed to create webview: WebView2 error: \
        WindowsError(Error { code: HRESULT(0x800700AA), message: \"The requested resource is in use.\" })";
    const MISSING: &str =
        "runtime error: Could not find the webview runtime, make sure it is installed";

    const REFUSAL_TAKES: Duration = Duration::from_secs(3);

    /// What came of it and how many tries it took, `answers` given how long it
    /// has been since the first one started.
    fn run(
        answers: impl Fn(Duration) -> Result<(), &'static str>,
    ) -> (Result<(), &'static str>, u32) {
        let (now, tries) = (Cell::new(Duration::ZERO), Cell::new(0));
        let result = keep_trying(
            |first| {
                assert_eq!(first, tries.get() == 0);
                tries.set(tries.get() + 1);
                let answer = answers(now.get());
                if answer.is_err() {
                    now.set(now.get() + REFUSAL_TAKES);
                }
                answer
            },
            || now.get(),
            |pause| now.set(now.get() + pause),
        );
        assert!(now.get() <= GIVE_UP_AFTER + BETWEEN_TRIES + REFUSAL_TAKES);
        (result, tries.get())
    }

    #[test]
    fn a_folder_let_go_in_time_opens_the_window() {
        let let_go = Duration::from_secs(8);
        let answer = |now| if now < let_go { Err(BUSY) } else { Ok(()) };
        assert_eq!(run(answer), (Ok(()), 4));
    }

    #[test]
    fn a_folder_that_stays_taken_is_given_up_on() {
        assert_eq!(run(|_| Err(BUSY)), (Err(BUSY), 5));
    }

    #[test]
    fn another_failure_is_not_tried_again() {
        assert_eq!(run(|_| Err(MISSING)), (Err(MISSING), 1));
        assert_eq!(run(|_| Ok(())), (Ok(()), 1));
    }

    #[test]
    fn the_folder_to_rename_is_named() {
        let folder = r"C:\Users\A B\AppData\Local\cx.lpm.desktop";
        assert!(explanation(folder).contains(folder));
    }
}
