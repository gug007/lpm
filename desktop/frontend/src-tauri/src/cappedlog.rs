//! A record of one JSON line per entry, only for this account to read, that never
//! grows without end.
use serde::Serialize;
use std::io::Write;
use std::path::Path;
use std::sync::Mutex;

/// Add `entry` to the record at `path`, cut back to its newer half first
/// when it holds more than `max` bytes.
pub(crate) fn append(path: &Path, max: u64, entry: &impl Serialize) {
    let Ok(entry) = serde_json::to_string(entry) else {
        return;
    };
    static ONE: Mutex<()> = Mutex::new(());
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    if std::fs::metadata(path).is_ok_and(|m| m.len() > max) {
        if let Ok(bytes) = std::fs::read(path) {
            let keep = bytes.len() / 2;
            let cut = bytes[keep..]
                .iter()
                .position(|&b| b == b'\n')
                .map_or(bytes.len(), |i| keep + i + 1);
            let _ =
                crate::fsatomic::write(path, &bytes[cut..], crate::fsatomic::Mode::Exact(0o600));
        }
    }
    let mut options = std::fs::OpenOptions::new();
    options.create(true).append(true);
    if let Ok(mut file) = crate::fsperm::open_mode(&mut options, 0o600).open(path) {
        let _ = file.write_all(format!("{entry}\n").as_bytes());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_full_record_keeps_its_newer_lines_whole() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("log.jsonl");
        for n in 0..10 {
            append(&path, 1000, &n);
        }
        append(&path, 10, &10);
        let kept = std::fs::read_to_string(&path).unwrap();
        assert_eq!(kept, "6\n7\n8\n9\n10\n");
    }
}
