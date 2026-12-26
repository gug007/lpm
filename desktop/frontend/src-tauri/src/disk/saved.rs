//! What is remembered about cleaning up, one small file each in lpm's folder.
use crate::{config, fsatomic};
use serde::de::DeserializeOwned;
use serde::Serialize;
use std::marker::PhantomData;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// The file `name`, which holds a `T`: `what` says so when it can't be read.
pub(crate) struct Saved<T> {
    name: &'static str,
    what: &'static str,
    changing: Mutex<()>,
    holds: PhantomData<fn() -> T>,
}

impl<T: DeserializeOwned + Default + Serialize> Saved<T> {
    pub(crate) const fn new(name: &'static str, what: &'static str) -> Self {
        Saved {
            name,
            what,
            changing: Mutex::new(()),
            holds: PhantomData,
        }
    }

    fn file(&self) -> PathBuf {
        config::lpm_dir().join(self.name)
    }

    pub(crate) fn load(&self) -> Result<T, String> {
        load(&self.file(), self.what)
    }

    /// Saves what `change` makes of it, one change after another. An error from it
    /// leaves the file as it was.
    pub(crate) fn change(
        &self,
        change: impl FnOnce(Result<T, String>) -> Result<T, String>,
    ) -> Result<(), String> {
        let _one = self.changing.lock().unwrap_or_else(|e| e.into_inner());
        save(&self.file(), &change(self.load())?)
    }
}

/// What `file` holds, or nothing yet. One that can't be read is an error, as lpm
/// would otherwise go against what the owner chose. `what` names it for them.
pub(crate) fn load<T: DeserializeOwned + Default>(file: &Path, what: &str) -> Result<T, String> {
    let unread = |e: &dyn std::fmt::Display| format!("{what} couldn't be read: {e}");
    match std::fs::read(file) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| unread(&e)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(T::default()),
        Err(e) => Err(unread(&e)),
    }
}

pub(crate) fn save<T: Serialize>(file: &Path, value: &T) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(value).map_err(|e| e.to_string())?;
    fsatomic::write(file, &bytes, fsatomic::Mode::Preserve(0o644)).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_that_cannot_be_read_is_an_error_and_a_missing_one_is_not() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("list.json");
        assert_eq!(load::<Vec<u64>>(&file, "the list"), Ok(Vec::new()));
        save(&file, &vec![1, 2]).unwrap();
        assert_eq!(load::<Vec<u64>>(&file, "the list"), Ok(vec![1, 2]));
        std::fs::write(&file, "{").unwrap();
        let why = load::<Vec<u64>>(&file, "the list").unwrap_err();
        assert!(why.starts_with("the list couldn't be read"), "{why}");
    }
}
