//! Settings › Backup & transfer: backing the notes key up to a password-protected
//! file, and restoring it from one.

use crate::notes_cmds::NotesState;
use crate::rt::AppHandle;
use crate::vault::{self, VaultError};
use crate::{config, vault_backup};
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::State;
use tauri_plugin_dialog::DialogExt;

/// A key backup is a few hundred bytes; anything far past that isn't one.
const MAX_BACKUP_BYTES: u64 = 64 * 1024;

/// Where the backup went, empty when no folder was picked.
#[tauri::command]
pub async fn vault_export_key(app: AppHandle, passphrase: String) -> Result<String, String> {
    let Some(dir) = crate::files::pick_path(app, |app| {
        app.dialog()
            .file()
            .set_title("Choose folder for lpm vault key")
            .blocking_pick_folder()
    })
    .await?
    else {
        return Ok(String::new());
    };
    let path = write_backup(&dir, &passphrase)?;
    Ok(path.to_string_lossy().into_owned())
}

fn write_backup(dir: &Path, passphrase: &str) -> Result<PathBuf, String> {
    let (data, key) = vault::export_key(passphrase)?;
    let host = config::sanitize_host(&config::hostname_or_mac());
    let now = chrono::Local::now();
    let path = dir.join(format!(
        "lpm-vault-{host}-{}.json",
        now.format("%Y%m%d-%H%M%S")
    ));
    if let Err(e) = std::fs::write(&path, data.as_bytes()) {
        let _ = std::fs::remove_file(&path);
        return Err(e.to_string());
    }
    let _ = crate::fsperm::set_mode(&path, 0o600);
    let _ = vault_backup::record(&vault_backup::path(), &key, now.timestamp_millis());
    Ok(path)
}

/// When the key stored now was last backed up here (milliseconds), or null.
#[tauri::command(async)]
pub fn vault_backed_up_at() -> Option<i64> {
    vault_backup::last(&vault_backup::path(), vault::stored_key)
}

#[derive(Serialize)]
pub struct PickedBackup {
    path: String,
    name: String,
}

/// The backup file to restore from, or null when none was picked.
#[tauri::command]
pub async fn vault_pick_backup(app: AppHandle) -> Result<Option<PickedBackup>, String> {
    let picked = crate::files::pick_path(app, |app| {
        app.dialog()
            .file()
            .add_filter("JSON", &["json"])
            .set_title("Import lpm vault key")
            .blocking_pick_file()
    })
    .await?;
    Ok(picked.map(|path| PickedBackup {
        name: path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default(),
        path: path.to_string_lossy().into_owned(),
    }))
}

/// How a restore ended, for the dialog to say beside what has to change.
#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum RestoreOutcome {
    Restored,
    WrongPassword,
    NotABackup,
    Unreadable,
    /// Another key is stored here already.
    OtherKey,
    /// The notes here were locked with another key.
    OtherNotes,
}

#[tauri::command(async)]
pub fn vault_import_key(
    state: State<'_, NotesState>,
    path: String,
    passphrase: String,
) -> Result<RestoreOutcome, String> {
    let outcome = restore(Path::new(&path), &passphrase, vault::import_key)?;
    if outcome == RestoreOutcome::Restored {
        state.invalidate_key();
    }
    Ok(outcome)
}

fn restore(
    path: &Path,
    passphrase: &str,
    import: impl FnOnce(&str, &[u8]) -> Result<(), VaultError>,
) -> Result<RestoreOutcome, String> {
    match std::fs::metadata(path) {
        Err(_) => return Ok(RestoreOutcome::Unreadable),
        Ok(meta) if !meta.is_file() || meta.len() > MAX_BACKUP_BYTES => {
            return Ok(RestoreOutcome::NotABackup)
        }
        Ok(_) => {}
    }
    let Ok(data) = std::fs::read(path) else {
        return Ok(RestoreOutcome::Unreadable);
    };
    match import(passphrase, &data) {
        Ok(()) => Ok(RestoreOutcome::Restored),
        Err(VaultError::WrongPassphrase | VaultError::EmptyPassphrase) => {
            Ok(RestoreOutcome::WrongPassword)
        }
        Err(VaultError::NotABackup(_)) => Ok(RestoreOutcome::NotABackup),
        Err(VaultError::KeyConflict) => Ok(RestoreOutcome::OtherKey),
        Err(VaultError::OtherNotesKey) => Ok(RestoreOutcome::OtherNotes),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault::{unwrap_key, wrap_key, KEY_LEN};

    fn open(passphrase: &str, data: &[u8]) -> Result<(), VaultError> {
        unwrap_key(passphrase, data).map(|_| ())
    }

    #[test]
    fn a_wrong_password_can_be_tried_again_on_the_same_file() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("lpm-vault-studio.json");
        std::fs::write(&file, wrap_key("hunter2pass", &[5; KEY_LEN]).unwrap()).unwrap();
        assert_eq!(
            restore(&file, "hunter2pas", open),
            Ok(RestoreOutcome::WrongPassword)
        );
        assert_eq!(
            restore(&file, "hunter2pass", open),
            Ok(RestoreOutcome::Restored)
        );
    }

    #[test]
    fn a_file_that_is_no_backup_is_told_from_one_that_cannot_be_read() {
        let dir = tempfile::tempdir().unwrap();
        let foreign = dir.path().join("package.json");
        std::fs::write(&foreign, r#"{"name":"app"}"#).unwrap();
        assert_eq!(
            restore(&foreign, "hunter2pass", open),
            Ok(RestoreOutcome::NotABackup)
        );

        let huge = dir.path().join("huge.json");
        std::fs::write(&huge, vec![b' '; MAX_BACKUP_BYTES as usize + 1]).unwrap();
        assert_eq!(
            restore(&huge, "hunter2pass", |_, _| panic!("read a huge file")),
            Ok(RestoreOutcome::NotABackup)
        );
        assert_eq!(
            restore(&dir.path().join("gone.json"), "hunter2pass", open),
            Ok(RestoreOutcome::Unreadable)
        );
    }

    #[test]
    fn a_key_or_notes_already_here_are_named() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("backup.json");
        std::fs::write(&file, "{}").unwrap();
        let refused = |e: fn() -> VaultError| restore(&file, "hunter2pass", move |_, _| Err(e()));
        assert_eq!(
            refused(|| VaultError::KeyConflict),
            Ok(RestoreOutcome::OtherKey)
        );
        assert_eq!(
            refused(|| VaultError::OtherNotesKey),
            Ok(RestoreOutcome::OtherNotes)
        );
        assert!(refused(|| VaultError::Denied).is_err());
    }
}
