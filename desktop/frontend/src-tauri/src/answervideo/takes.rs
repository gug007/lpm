//! explaincast's takes: a new one moves the files of the one before it into that
//! take's own folder under `_takes`, the finished MP4 with them.
use crate::claude_dirs::modified;
use crate::detect::node::read_json;
use std::path::{Path, PathBuf};

const TAKES: &str = "_takes";
/// A take's own record of how it was made, which stays in its folder.
const ITS_OWN: [&str; 3] = ["video.json", "beats.js", "take.log"];

/// Whether `mp4` is there, once the take that made it is put back if a newer
/// one took its place.
pub(super) fn bring_back(mp4: &Path) -> bool {
    mp4.is_file() || (put_back(mp4).is_some() && mp4.is_file())
}

/// The ones earlier takes left of `mp4`, each in its take's folder.
pub(crate) fn shelved(mp4: &Path) -> Vec<PathBuf> {
    let (Some(folder), Some(name)) = (mp4.parent(), mp4.file_name()) else {
        return Vec::new();
    };
    let takes = files(&folder.join(TAKES)).into_iter();
    let kept = takes.map(|take| take.join(name));
    kept.filter(|mp4| mp4.is_file()).collect()
}

fn put_back(mp4: &Path) -> Option<()> {
    let folder = mp4.parent()?;
    let last = shelved(mp4).into_iter().max_by_key(|mp4| modified(mp4))?;
    let last = last.parent()?;
    let newer = read_json(&folder.join("timeline.json"))
        .and_then(|timeline| Some(folder.join(TAKES).join(timeline.get("take")?.as_str()?)))
        .filter(|take| take.is_dir() && take != last);
    for file in files(last) {
        let name = file.file_name()?;
        if ITS_OWN.iter().any(|own| name == *own) {
            continue;
        }
        let to = folder.join(name);
        if let Some(newer) = newer.as_ref().filter(|_| to.exists()) {
            let _ = std::fs::rename(&to, newer.join(name));
        }
        if !to.exists() {
            let _ = std::fs::rename(&file, &to);
        }
    }
    Some(())
}

fn files(dir: &Path) -> Vec<PathBuf> {
    let entries = std::fs::read_dir(dir).into_iter().flatten().flatten();
    entries.map(|entry| entry.path()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(path: PathBuf, text: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    }

    #[test]
    fn puts_the_finished_take_back_and_keeps_the_newer_recording() {
        let dir = tempfile::tempdir().unwrap();
        let at = |name: &str| dir.path().join(name);
        write(at("video.json"), "now");
        write(at("record.mkv"), "new");
        write(at("timeline.json"), r#"{"take":"002-b"}"#);
        write(at("_takes/002-b/take.log"), "new log");
        for (name, text) in [
            ("coupon.mp4", "old"),
            ("record.mkv", "old"),
            ("timeline.json", "{}"),
            ("chapters.txt", "0:00 Typed"),
            ("video.json", "then"),
        ] {
            write(at("_takes/001-a").join(name), text);
        }

        assert!(bring_back(&at("coupon.mp4")));
        let read = |name: &str| std::fs::read_to_string(at(name)).unwrap();
        assert_eq!(read("coupon.mp4"), "old");
        assert_eq!(read("record.mkv"), "old");
        assert_eq!(read("chapters.txt"), "0:00 Typed");
        assert_eq!(read("_takes/002-b/record.mkv"), "new");
        assert_eq!(read("video.json"), "now");
    }

    #[test]
    fn a_video_deleted_everywhere_does_not_come_back() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path().join("_takes/001-a/record.mkv"), "old");
        assert!(!bring_back(&dir.path().join("coupon.mp4")));
        assert!(dir.path().join("_takes/001-a/record.mkv").exists());
    }
}
