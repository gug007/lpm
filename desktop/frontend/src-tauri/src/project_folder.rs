//! A local project whose folder was moved, renamed or deleted outside lpm.
//! Nothing starts in one: a shell would quietly open in the home folder.
use crate::config;
use std::io::ErrorKind;
use std::path::Path;

pub(crate) fn is_gone(root: &str, is_remote: bool) -> bool {
    if is_remote || root.trim().is_empty() {
        return false;
    }
    match std::fs::metadata(Path::new(root)) {
        Ok(meta) => !meta.is_dir(),
        Err(e) => matches!(e.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory),
    }
}

pub(crate) fn ensure(root: &str, is_remote: bool) -> Result<(), String> {
    if !is_gone(root, is_remote) {
        return Ok(());
    }
    Err(format!(
        "lpm can't find {}. It may have been moved or deleted.",
        config::collapse_home(root)
    ))
}

/// Asked on its own by the page of a project, which the list of projects is too
/// much to read again for.
#[tauri::command(async)]
pub fn project_folder_gone(name: String) -> bool {
    config::project_root(&name).is_ok_and(|(root, is_remote)| is_gone(&root, is_remote))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_local_folder_that_isnt_there_is_gone() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("auth-service");
        let text = root.to_string_lossy().into_owned();
        assert!(is_gone(&text, false));
        assert!(ensure(&text, false).unwrap_err().contains("auth-service"));
        std::fs::create_dir(&root).unwrap();
        assert!(!is_gone(&text, false));
        assert_eq!(ensure(&text, false), Ok(()));
    }

    #[test]
    fn a_file_in_its_place_is_no_folder() {
        let tmp = tempfile::tempdir().unwrap();
        let file = tmp.path().join("notes");
        std::fs::write(&file, "").unwrap();
        assert!(is_gone(&file.to_string_lossy(), false));
        assert!(is_gone(&file.join("inside").to_string_lossy(), false));
    }

    #[test]
    fn a_server_or_a_project_without_a_folder_is_never_gone() {
        assert!(!is_gone("~/nowhere/at/all", true));
        assert!(!is_gone("", false));
    }
}
