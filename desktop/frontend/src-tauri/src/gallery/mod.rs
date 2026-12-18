//! What agents made with lpm, for the Gallery: the images in the generate log
//! whose files are still there, and the videos explaincast made.
mod mp4;
mod requests;
pub(crate) mod videos;

use crate::generate::ledger::{self, Record};
use crate::rt::AppHandle;
use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use tauri::Emitter;

pub use requests::note_video_request;

/// What lpm made changed, so a Gallery reads it again now rather than at its
/// next look. explaincast's videos have no such signal and are polled for.
const CHANGED_EVENT: &str = "gallery-changed";

pub(crate) fn announce(app: &AppHandle) {
    let _ = app.emit(CHANGED_EVENT, ());
}

#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct Chapter {
    pub at: u32,
    pub title: String,
}

/// One image or video. `at` is in epoch seconds; a video's `project` is empty
/// when no request from lpm explains it.
#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct GalleryItem {
    pub kind: &'static str,
    pub path: String,
    pub at: i64,
    pub title: String,
    pub prompt: String,
    pub project: String,
    pub agent: String,
    pub model: String,
    pub cents: f64,
    pub bytes: u64,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub duration: Option<f64>,
    pub poster: Option<String>,
    pub captions: Option<String>,
    pub chapters: Vec<Chapter>,
}

#[tauri::command(async)]
pub fn gallery_media() -> Vec<GalleryItem> {
    let mut items = images(ledger::records());
    if let Some(root) = videos::root() {
        items.extend(videos::scan(&root, &requests::notes()));
    }
    items
}

/// Moves something the Gallery lists to the Trash: an image's file, or a
/// video's whole folder, since what explaincast kept beside it is that video's.
#[tauri::command(async)]
pub fn gallery_trash(path: String) -> Result<(), String> {
    let video = videos::root().and_then(|root| videos::folder_of(&root, Path::new(&path)));
    let target = match video {
        Some(folder) => folder,
        None if ledger::for_path(&path).is_some_and(|r| r.kind == "image") => PathBuf::from(&path),
        None => return Err("That file is no longer in the Gallery".into()),
    };
    crate::trash::move_to_trash(&target)
}

fn images(records: Vec<Record>) -> Vec<GalleryItem> {
    let mut seen = HashSet::new();
    records
        .into_iter()
        .rev()
        .filter(|r| r.kind == "image" && seen.insert(r.path.clone()))
        .filter(|r| Path::new(&r.path).is_file())
        .map(|r| GalleryItem {
            kind: "image",
            model: if r.label.is_empty() { r.model } else { r.label },
            path: r.path,
            at: r.at,
            prompt: r.prompt,
            project: r.project,
            agent: r.agent,
            cents: r.cents,
            bytes: r.bytes,
            width: r.width,
            height: r.height,
            ..GalleryItem::default()
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn record(at: i64, kind: &str, path: &str) -> Record {
        Record {
            at,
            kind: kind.into(),
            model: "gpt-image-1".into(),
            label: "GPT Image".into(),
            prompt: format!("prompt {at}"),
            path: path.into(),
            project: "web".into(),
            ..Record::default()
        }
    }

    #[test]
    fn lists_each_image_still_on_disk_once_newest_first() {
        let dir = tempfile::tempdir().unwrap();
        let kept = dir.path().join("hero.png");
        std::fs::write(&kept, b"png").unwrap();
        let kept = kept.to_string_lossy().into_owned();
        let gone = dir.path().join("gone.png").to_string_lossy().into_owned();
        let speech = dir.path().join("hello.mp3");
        std::fs::write(&speech, b"mp3").unwrap();

        let items = images(vec![
            record(1, "image", &kept),
            record(2, "image", &gone),
            record(3, "speech", &speech.to_string_lossy()),
            record(4, "image", &kept),
        ]);

        assert_eq!(items.len(), 1);
        assert_eq!(items[0].kind, "image");
        assert_eq!(items[0].at, 4);
        assert_eq!(items[0].prompt, "prompt 4");
        assert_eq!(items[0].model, "GPT Image");
        assert_eq!(items[0].project, "web");
    }
}
