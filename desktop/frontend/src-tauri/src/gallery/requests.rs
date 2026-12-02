//! The video requests lpm's message box sent, kept so a video explaincast made
//! afterwards can be put with the project it was asked for in: explaincast
//! itself doesn't record where it was asked from.
use super::GalleryItem;
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::PathBuf;

const KEEP: usize = 200;
const PROMPT_CHARS: usize = 2000;
// How long after a request its video's folder can still appear.
const WINDOW_SECS: i64 = 2 * 60 * 60;
// A folder made just before the request was noted still answers it.
const SLACK_SECS: i64 = 60;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub(super) struct Note {
    pub at: i64,
    pub project: String,
    #[serde(default)]
    pub agent: String,
    #[serde(default)]
    pub prompt: String,
}

fn log_path() -> PathBuf {
    crate::config::lpm_dir().join("video-requests.jsonl")
}

#[tauri::command(async)]
pub fn note_video_request(project: String, agent: String, prompt: String) {
    let note = Note {
        at: crate::generate::ledger::now(),
        project,
        agent,
        prompt: prompt.trim().chars().take(PROMPT_CHARS).collect(),
    };
    let Ok(line) = serde_json::to_string(&note) else {
        return;
    };
    let path = log_path();
    let mut notes = notes();
    if notes.len() >= KEEP * 2 {
        notes.drain(..notes.len() - KEEP);
        let text: String = notes
            .iter()
            .filter_map(|n| serde_json::to_string(n).ok())
            .map(|l| l + "\n")
            .collect();
        let _ = crate::fsatomic::write(&path, text.as_bytes(), crate::fsatomic::Mode::Exact(0o600));
    }
    let _ = std::fs::create_dir_all(crate::config::lpm_dir());
    let mut options = std::fs::OpenOptions::new();
    options.create(true).append(true);
    if let Ok(mut file) = crate::fsperm::open_mode(&mut options, 0o600).open(&path) {
        let _ = writeln!(file, "{line}");
    }
}

pub(super) fn notes() -> Vec<Note> {
    std::fs::read_to_string(log_path())
        .map(|text| {
            text.lines()
                .filter_map(|line| serde_json::from_str(line).ok())
                .collect()
        })
        .unwrap_or_default()
}

/// Each video, oldest first, answers the newest request not yet answered that
/// came before its folder did, within the window. One project asking at a time
/// is always matched right, and a request whose video never came is passed
/// over by the next one.
pub(super) fn attribute(videos: &mut [(i64, GalleryItem)], notes: &[Note]) {
    videos.sort_by_key(|(begun, _)| *begun);
    let mut answered = vec![false; notes.len()];
    for (begun, item) in videos.iter_mut() {
        let pick = notes
            .iter()
            .enumerate()
            .filter(|(i, n)| {
                !answered[*i] && n.at <= *begun + SLACK_SECS && *begun - n.at <= WINDOW_SECS
            })
            .max_by_key(|(_, n)| n.at)
            .map(|(i, _)| i);
        if let Some(i) = pick {
            answered[i] = true;
            item.project = notes[i].project.clone();
            item.agent = notes[i].agent.clone();
            item.prompt = notes[i].prompt.clone();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn note(at: i64, project: &str) -> Note {
        Note {
            at,
            project: project.into(),
            agent: "claude".into(),
            prompt: format!("ask from {project}"),
        }
    }

    fn videos(begun: &[i64]) -> Vec<(i64, GalleryItem)> {
        begun.iter().map(|&b| (b, GalleryItem::default())).collect()
    }

    fn projects(found: &[(i64, GalleryItem)]) -> Vec<&str> {
        found.iter().map(|(_, v)| v.project.as_str()).collect()
    }

    #[test]
    fn each_video_answers_the_request_before_it() {
        let notes = [note(100, "web"), note(5_000, "api")];
        let mut found = videos(&[5_300, 400]);
        attribute(&mut found, &notes);
        assert_eq!(projects(&found), ["web", "api"]);
        assert_eq!(found[0].1.prompt, "ask from web");
        assert_eq!(found[0].1.agent, "claude");
    }

    #[test]
    fn a_request_answers_one_video_only() {
        let notes = [note(100, "web")];
        let mut found = videos(&[200, 300]);
        attribute(&mut found, &notes);
        assert_eq!(projects(&found), ["web", ""]);
    }

    #[test]
    fn a_video_long_after_any_request_stays_unclaimed() {
        let notes = [note(100, "web")];
        let mut found = videos(&[100 + WINDOW_SECS + 1, 30]);
        attribute(&mut found, &notes);
        assert_eq!(projects(&found), ["", ""]);
    }

    #[test]
    fn a_request_with_no_video_is_passed_over() {
        let notes = [note(100, "web"), note(900, "api")];
        let mut found = videos(&[1_000]);
        attribute(&mut found, &notes);
        assert_eq!(projects(&found), ["api"]);
    }
}
