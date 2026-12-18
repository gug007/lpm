// What a user attaches to a support report: text they reviewed (log lines, a
// project's config), a screenshot of lpm, or any file. Kept beside the support
// chats, where the agent may read them.
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri_plugin_dialog::DialogExt;

use crate::rt::AppHandle;
use crate::support_sandbox::support_dir;

fn attachments_dir() -> Result<PathBuf, String> {
    let dir = support_dir().join("attachments");
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("could not create {}: {e}", dir.display()))?;
    Ok(dir)
}

/// `name` as a file name of its own: plain characters, made unique.
pub(crate) fn attachment_name(name: &str) -> String {
    let plain: String = name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') {
                c
            } else {
                '-'
            }
        })
        .take(60)
        .collect();
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis());
    format!("{stamp}-{}", plain.trim_matches(|c| c == '-' || c == '.'))
}

/// Keeps text the user attached as a file the agent can read; its path.
#[tauri::command(async)]
pub fn save_support_attachment(name: String, content: String) -> Result<String, String> {
    let path = attachments_dir()?.join(attachment_name(&name));
    std::fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

/// A screenshot the user takes: an area they drag out, or a window picked with
/// Space and a click. Empty when they cancel.
#[tauri::command(async)]
pub fn take_support_screenshot() -> Result<String, String> {
    #[cfg(target_os = "macos")]
    {
        let path = attachments_dir()?.join(attachment_name("screenshot.png"));
        crate::osproc::command("screencapture")
            .args(["-i", "-x"])
            .arg(&path)
            .status()
            .map_err(|e| e.to_string())?;
        Ok(if path.exists() {
            path.to_string_lossy().into_owned()
        } else {
            String::new()
        })
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err(
            "Taking a screenshot from lpm works on macOS for now. Attach one with A file… instead."
                .into(),
        )
    }
}

/// Any file the user picks; empty when they cancel.
#[tauri::command]
pub async fn pick_support_file(app: AppHandle) -> Result<String, String> {
    let picked = crate::files::pick_path(app, |app| {
        app.dialog()
            .file()
            .set_title("Attach a file")
            .blocking_pick_file()
    })
    .await?;
    Ok(picked
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default())
}

#[cfg(test)]
mod tests {
    use super::attachment_name;

    #[test]
    fn names_are_plain_and_their_own() {
        let name = attachment_name("lpm log/../../x y.txt");
        let (stamp, rest) = name.split_once('-').unwrap();
        assert!(stamp.chars().all(|c| c.is_ascii_digit()));
        assert_eq!(rest, "lpm-log-..-..-x-y.txt");
        assert!(!name.contains('/'));
    }
}
