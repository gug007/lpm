//! explaincast's videos: a folder each, named for the video, holding the MP4
//! with its captions, chapters and thumbnail beside it. Folders starting with
//! `_` hold its working files.
use super::requests::{attribute, Note};
use super::{Chapter, GalleryItem};
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

#[cfg(target_os = "macos")]
pub(crate) fn root() -> Option<PathBuf> {
    crate::video_settings::videos_dir().map(PathBuf::from)
}

// explaincast records on macOS only.
#[cfg(not(target_os = "macos"))]
pub(crate) fn root() -> Option<PathBuf> {
    None
}

pub(super) fn scan(root: &Path, notes: &[Note]) -> Vec<GalleryItem> {
    let Ok(entries) = std::fs::read_dir(root) else {
        return Vec::new();
    };
    let mut found: Vec<(i64, GalleryItem)> =
        entries.flatten().filter_map(|e| video(&e.path())).collect();
    attribute(&mut found, notes);
    found.into_iter().map(|(_, item)| item).collect()
}

/// The folder of the video at `path`, when it is one `scan` lists.
pub(super) fn folder_of(root: &Path, path: &Path) -> Option<PathBuf> {
    let dir = path.parent()?;
    let slug = dir.file_name()?.to_str()?;
    let listed = dir.parent() == Some(root)
        && !slug.starts_with(['_', '.'])
        && path.file_name()?.to_str()? == format!("{slug}.mp4")
        && path.is_file();
    listed.then(|| dir.to_path_buf())
}

/// The video in `dir` and when its folder was made, which is when the agent
/// began it.
fn video(dir: &Path) -> Option<(i64, GalleryItem)> {
    let slug = dir.file_name()?.to_str()?;
    if slug.starts_with(['_', '.']) {
        return None;
    }
    let mp4 = dir.join(format!("{slug}.mp4"));
    let meta = std::fs::metadata(&mp4).ok().filter(|m| m.is_file())?;
    let made = meta.modified().map(secs).unwrap_or_default();
    let begun = std::fs::metadata(dir)
        .and_then(|m| m.created())
        .map(secs)
        .unwrap_or(made);
    let title = std::fs::read_to_string(dir.join("video.json"))
        .ok()
        .and_then(|text| serde_json::from_str::<Value>(&text).ok())
        .and_then(|v| v.get("title")?.as_str().map(str::to_string))
        .filter(|t| !t.trim().is_empty())
        .unwrap_or_else(|| slug.to_string());
    let extras = extras(&mp4);
    let item = GalleryItem {
        kind: "video",
        path: mp4.to_string_lossy().into_owned(),
        at: made,
        title,
        model: "explaincast".into(),
        bytes: meta.len(),
        duration: extras.duration,
        poster: extras.poster.or_else(|| crate::answervideo::still(dir)),
        captions: file_in(dir, &format!("{slug}.vtt")),
        chapters: extras.chapters,
        ..GalleryItem::default()
    };
    Some((begun, item))
}

/// What explaincast keeps with a video, wherever its MP4 is.
pub(crate) struct Extras {
    pub(crate) duration: Option<f64>,
    pub(crate) poster: Option<String>,
    pub(crate) chapters: Vec<Chapter>,
}

pub(crate) fn extras(mp4: &Path) -> Extras {
    let dir = mp4.parent().unwrap_or(Path::new(""));
    Extras {
        duration: super::mp4::duration_secs(mp4),
        poster: file_in(dir, "thumbnail.jpg"),
        chapters: std::fs::read_to_string(dir.join("chapters.txt"))
            .map(|text| chapters(&text))
            .unwrap_or_default(),
    }
}

fn file_in(dir: &Path, name: &str) -> Option<String> {
    let path = dir.join(name);
    path.is_file().then(|| path.to_string_lossy().into_owned())
}

fn secs(time: SystemTime) -> i64 {
    time.duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or_default()
}

/// `0:00 Intro` lines, as explaincast writes them for YouTube.
fn chapters(text: &str) -> Vec<Chapter> {
    text.lines()
        .filter_map(|line| {
            let (stamp, title) = line.trim().split_once(char::is_whitespace)?;
            if !stamp.contains(':') {
                return None;
            }
            let at = stamp
                .split(':')
                .try_fold(0u32, |acc, part| Some(acc * 60 + part.parse::<u32>().ok()?))?;
            let title = title.trim();
            (!title.is_empty()).then(|| Chapter {
                at,
                title: title.to_string(),
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_chapter_lines() {
        let text = "0:00 Intro\n1:05  Open Billing\n1:02:03 Wrap up\nnot a chapter\n2:00\n";
        assert_eq!(
            chapters(text),
            vec![
                Chapter {
                    at: 0,
                    title: "Intro".into()
                },
                Chapter {
                    at: 65,
                    title: "Open Billing".into()
                },
                Chapter {
                    at: 3723,
                    title: "Wrap up".into()
                },
            ]
        );
    }

    #[test]
    fn lists_finished_videos_with_what_sits_beside_them() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("billing-tour");
        std::fs::create_dir(&dir).unwrap();
        std::fs::write(dir.join("billing-tour.mp4"), b"mp4").unwrap();
        std::fs::write(dir.join("billing-tour.vtt"), b"WEBVTT").unwrap();
        std::fs::write(dir.join("thumbnail.jpg"), b"jpg").unwrap();
        std::fs::write(dir.join("chapters.txt"), "0:00 Intro\n0:12 Plans\n").unwrap();
        std::fs::write(dir.join("video.json"), r#"{"title":"Switching plans"}"#).unwrap();

        let unfinished = root.path().join("still-recording");
        std::fs::create_dir(&unfinished).unwrap();
        std::fs::write(unfinished.join("record.mkv"), b"mkv").unwrap();
        let work = root.path().join("_takes");
        std::fs::create_dir(&work).unwrap();
        std::fs::write(work.join("_takes.mp4"), b"mp4").unwrap();

        let items = scan(root.path(), &[]);
        assert_eq!(items.len(), 1);
        let item = &items[0];
        assert_eq!(item.kind, "video");
        assert_eq!(item.title, "Switching plans");
        assert!(item.path.ends_with("billing-tour.mp4"));
        assert!(item
            .captions
            .as_deref()
            .is_some_and(|p| p.ends_with("billing-tour.vtt")));
        assert!(item
            .poster
            .as_deref()
            .is_some_and(|p| p.ends_with("thumbnail.jpg")));
        assert_eq!(item.chapters.len(), 2);
        assert_eq!(item.bytes, 3);
        assert!(item.project.is_empty());
    }

    #[test]
    fn a_video_without_a_thumbnail_shows_one_of_its_stills() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("answer");
        std::fs::create_dir_all(dir.join("frames")).unwrap();
        std::fs::write(dir.join("answer.mp4"), b"mp4").unwrap();
        for still in ["00-start.jpg", "01-middle.jpg", "02-end.jpg"] {
            std::fs::write(dir.join("frames").join(still), b"jpg").unwrap();
        }
        let poster = || scan(root.path(), &[])[0].poster.clone().unwrap();
        assert!(poster().ends_with("01-middle.jpg"));
        std::fs::write(dir.join("thumbnail.jpg"), b"jpg").unwrap();
        assert!(poster().ends_with("thumbnail.jpg"));
    }

    #[test]
    fn only_a_listed_video_has_a_folder_to_trash() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("tour");
        std::fs::create_dir(&dir).unwrap();
        std::fs::write(dir.join("tour.mp4"), b"mp4").unwrap();
        std::fs::write(dir.join("record.mp4"), b"mp4").unwrap();
        assert_eq!(
            folder_of(root.path(), &dir.join("tour.mp4")),
            Some(dir.clone())
        );
        assert_eq!(folder_of(root.path(), &dir.join("record.mp4")), None);
        assert_eq!(folder_of(root.path(), &dir.join("gone.mp4")), None);
        assert_eq!(folder_of(&dir, &dir.join("tour.mp4")), None);
    }

    #[test]
    fn a_video_without_a_title_goes_by_its_folder() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("quickstart");
        std::fs::create_dir(&dir).unwrap();
        std::fs::write(dir.join("quickstart.mp4"), b"mp4").unwrap();
        let items = scan(root.path(), &[]);
        assert_eq!(items[0].title, "quickstart");
        assert_eq!(items[0].poster, None);
        assert!(items[0].chapters.is_empty());
    }
}
