//! When the notes key was last backed up from this computer (Settings › Backup &
//! transfer): the date, and a one-way mark of the key it was for, so a key that
//! changed since doesn't read as backed up. Never the key, nor where the file went.

use crate::fsatomic;
use crate::vault::KEY_LEN;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};

const FILE: &str = "vault-backup.json";

#[derive(Serialize, Deserialize)]
struct Record {
    at: i64,
    mark: String,
}

pub(crate) fn path() -> PathBuf {
    crate::config::lpm_dir().join(FILE)
}

fn mark(key: &[u8; KEY_LEN]) -> String {
    let mut hash = Sha256::new();
    hash.update(b"lpm-vault-backup");
    hash.update(key);
    hex::encode(&hash.finalize()[..8])
}

/// Notes that `key` was backed up at `at` (milliseconds).
pub(crate) fn record(path: &Path, key: &[u8; KEY_LEN], at: i64) -> std::io::Result<()> {
    let data = serde_json::to_vec(&Record {
        at,
        mark: mark(key),
    })?;
    fsatomic::write(path, &data, fsatomic::Mode::Exact(0o600))
}

/// When the key that is stored now was last backed up. `stored` is asked only once
/// there is a backup to compare it with: reading the key can make the OS ask.
pub(crate) fn last(path: &Path, stored: impl FnOnce() -> Option<[u8; KEY_LEN]>) -> Option<i64> {
    let record: Record = serde_json::from_slice(&std::fs::read(path).ok()?).ok()?;
    (mark(&stored()?) == record.mark).then_some(record.at)
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: [u8; KEY_LEN] = [7; KEY_LEN];

    #[test]
    fn a_backup_counts_only_for_the_key_it_was_made_of() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join(FILE);
        assert_eq!(last(&file, || panic!("no backup, so no key to read")), None);

        record(&file, &KEY, 1_000).unwrap();
        assert_eq!(last(&file, || Some(KEY)), Some(1_000));
        assert_eq!(last(&file, || Some([8; KEY_LEN])), None);
        assert_eq!(last(&file, || None), None);

        record(&file, &[8; KEY_LEN], 2_000).unwrap();
        assert_eq!(last(&file, || Some([8; KEY_LEN])), Some(2_000));
    }

    #[test]
    fn the_record_holds_a_date_and_nothing_of_the_key() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join(FILE);
        record(&file, &KEY, 1_000).unwrap();
        let saved: serde_json::Value =
            serde_json::from_slice(&std::fs::read(&file).unwrap()).unwrap();
        let fields: Vec<&String> = saved.as_object().unwrap().keys().collect();
        assert_eq!(fields, ["at", "mark"]);
        assert_eq!(saved["mark"].as_str().unwrap().len(), 16);
        assert!(!saved["mark"]
            .as_str()
            .unwrap()
            .contains(&hex::encode(&KEY[..4])));
    }

    #[test]
    fn a_damaged_record_is_no_backup() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join(FILE);
        std::fs::write(&file, "{").unwrap();
        assert_eq!(last(&file, || Some(KEY)), None);
    }
}
