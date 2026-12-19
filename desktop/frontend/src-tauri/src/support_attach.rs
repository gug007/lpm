// What a user attaches to a support report: text they reviewed (log lines, a
// project's config), a screenshot of lpm (support_screenshot.rs), or any
// file. Kept beside the support chats, where the agent may read them.
use std::path::{Path, PathBuf};

use tauri_plugin_dialog::DialogExt;

use crate::rt::AppHandle;
use crate::support_sandbox::attachments_dir;

/// `name` as a file name of its own: plain characters only.
fn plain_name(name: &str) -> String {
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
    let plain = plain.trim_matches(|c| c == '-' || c == '.');
    if plain.is_empty() {
        "attachment"
    } else {
        plain
    }
    .to_string()
}

/// Where a new attachment called `name` goes: a folder of its own, so it ages
/// out with the chats.
pub(crate) fn attachment_path(name: &str) -> Result<PathBuf, String> {
    let dir = attachments_dir().join(uuid::Uuid::new_v4().simple().to_string());
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("could not create {}: {e}", dir.display()))?;
    Ok(dir.join(plain_name(name)))
}

/// Deletes the folder `attachment_path` made for `path`, when nothing was kept.
pub(crate) fn discard(path: &Path) {
    if let Some(dir) = path.parent() {
        let _ = crate::config::remove_folder(dir);
    }
}

/// Keeps text the user attached as a file the agent can read; its path.
#[tauri::command(async)]
pub fn save_support_attachment(name: String, content: String) -> Result<String, String> {
    let path = attachment_path(&name)?;
    std::fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().into_owned())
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
    use super::plain_name;

    #[test]
    fn names_are_plain() {
        assert_eq!(plain_name("lpm log/../../x y.txt"), "lpm-log-..-..-x-y.txt");
        assert_eq!(plain_name("../"), "attachment");
    }
}
