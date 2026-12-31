//! New Folder… in the phone's folder picker: one folder made inside the one it
//! shows, answered with the new folder's own listing so the picker opens it.
use crate::file_ops::{checked_name, io_message};
use crate::files::{list_dirs, DirListing};
use serde_json::{json, Value};
use std::path::Path;

/// The phone may send `makeDir`.
pub const FEATURE: &str = "makeDir";

pub(super) fn reply(v: &Value) -> Value {
    let path = v["path"].as_str().unwrap_or_default();
    let name = v["name"].as_str().unwrap_or_default();
    match make(path, name) {
        Ok(d) => json!({ "t": "makeDir", "ok": true, "path": d.path,
            "parent": d.parent, "dirs": d.dirs }),
        Err(e) => json!({ "t": "makeDir", "ok": false, "error": e }),
    }
}

fn make(path: &str, name: &str) -> Result<DirListing, String> {
    let name = name.trim();
    checked_name(name)?;
    let dir = Path::new(&list_dirs(path.to_string())?.path).join(name);
    std::fs::create_dir(&dir).map_err(|e| io_message(name, e))?;
    list_dirs(dir.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn makes_the_folder_and_lists_it() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_str().unwrap();
        let made = reply(&json!({ "path": root, "name": " recipes " }));
        assert_eq!(made["ok"], true, "{made}");
        assert!(dir.path().join("recipes").is_dir());
        assert!(made["path"].as_str().unwrap().ends_with("recipes"));
        assert_eq!(made["dirs"], json!([]));
        assert_eq!(
            made["parent"],
            json!(list_dirs(root.to_string()).unwrap().path)
        );
    }

    #[test]
    fn a_name_taken_or_not_allowed_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().to_str().unwrap();
        std::fs::create_dir(dir.path().join("shop")).unwrap();
        for (name, why) in [
            ("shop", "shop already exists"),
            ("a/b", "A name can't contain / or \\"),
            ("..", "\"..\" isn't a valid name"),
            ("  ", "Enter a name"),
        ] {
            let refused = reply(&json!({ "path": root, "name": name }));
            assert_eq!(refused["ok"], false);
            assert_eq!(refused["error"], why);
        }
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}
