// Writing a file another program also writes: through a link to its target,
// replaced the way Claude Code replaces it, and only if nobody wrote it since it
// was read.
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

/// The file a write lands in: a link's target, so the link stays a link.
fn write_target(path: &Path) -> Result<PathBuf, String> {
    match std::fs::symlink_metadata(path) {
        Ok(meta) if meta.file_type().is_symlink() => std::fs::canonicalize(path)
            .map_err(|_| "is a link to a file that isn't there".to_string()),
        _ => Ok(path.to_path_buf()),
    }
}

static TEMP_SEQ: AtomicU64 = AtomicU64::new(0);

fn temp_beside(file: &Path) -> PathBuf {
    file.with_file_name(format!(
        "{}.lpm.{}.{}.tmp",
        file.file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(".claude.json"),
        std::process::id(),
        TEMP_SEQ.fetch_add(1, Ordering::Relaxed)
    ))
}

/// Replaces the file the way Claude Code does (a temp file renamed over it),
/// unless it changed since it was read; false means read it again. Not
/// `fsatomic`: its fsync would sit between the check and the rename, and
/// Claude Code's own write in that gap would be lost.
pub(crate) fn write_if_unchanged(
    file: &Path,
    meta: &std::fs::Metadata,
    text: &str,
) -> Result<bool, String> {
    let stamp = (meta.modified().ok(), meta.len());
    let tmp = temp_beside(file);
    std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
    let _ = crate::fsperm::set_mode(&tmp, crate::fsperm::mode(meta));
    let now = std::fs::metadata(file)
        .ok()
        .map(|m| (m.modified().ok(), m.len()));
    if now != Some(stamp) {
        let _ = std::fs::remove_file(&tmp);
        return Ok(false);
    }
    std::fs::rename(&tmp, file).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        e.to_string()
    })?;
    Ok(true)
}

/// What `edit_file` does when the file isn't there.
#[derive(Clone, Copy)]
pub(crate) enum Missing {
    Skip,
    /// Starts it from `empty` (`{}` for JSON), with these mode bits.
    Create {
        mode: u32,
        empty: &'static str,
    },
}

/// Applies `change` to the file's current text and writes the result if the
/// file is still as it was read, reading again when another program wrote it
/// in between. `change` returns None to leave the file alone, and gets the
/// `Missing::Create` text for a file being created. Whether it was written.
pub(crate) fn edit_file(
    file: &Path,
    missing: Missing,
    mut change: impl FnMut(&str) -> Result<Option<String>, String>,
) -> Result<bool, String> {
    static EDITING: Mutex<()> = Mutex::new(());
    let _editing = EDITING.lock().unwrap_or_else(|broken| broken.into_inner());
    let target = write_target(file)?;
    for _ in 0..5 {
        let meta = match std::fs::metadata(&target) {
            Ok(meta) => meta,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                let Missing::Create { mode, empty } = missing else {
                    return Ok(false);
                };
                let Some(next) = change(empty)? else {
                    return Ok(false);
                };
                return create(&target, &next, mode).map(|()| true);
            }
            Err(_) => return Err("couldn't be read".into()),
        };
        let text = std::fs::read_to_string(&target).map_err(|_| "couldn't be read".to_string())?;
        let Some(next) = change(&text)? else {
            return Ok(false);
        };
        if write_if_unchanged(&target, &meta, &next)? {
            return Ok(true);
        }
    }
    Err("kept changing while it was being updated".into())
}

fn create(file: &Path, text: &str, mode: u32) -> Result<(), String> {
    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir).map_err(|_| "its folder couldn't be made".to_string())?;
    }
    let tmp = temp_beside(file);
    std::fs::write(&tmp, text).map_err(|_| "couldn't be written".to_string())?;
    let _ = crate::fsperm::set_mode(&tmp, mode);
    if file.exists() {
        let _ = std::fs::remove_file(&tmp);
        return Err("modified".into());
    }
    std::fs::rename(&tmp, file).map_err(|_| {
        let _ = std::fs::remove_file(&tmp);
        "couldn't be written".to_string()
    })
}
