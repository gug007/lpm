use super::*;
use serde_json::{json, Value};

const MIN: i64 = 60_000;

struct Videos {
    root: tempfile::TempDir,
    folders: Folders,
    at: i64,
}

impl Videos {
    fn new() -> Self {
        Self {
            root: tempfile::tempdir().unwrap(),
            folders: Folders::default(),
            at: crate::status::now_millis(),
        }
    }

    fn says(&mut self, slug: &str, changes: Value) {
        let when = chrono::DateTime::from_timestamp_millis(self.at).unwrap();
        let mut file = json!({
            "run": "video", "state": "working", "label": "recording the screen",
            "percent": 20, "secondsLeft": 300, "startedAt": when.to_rfc3339(),
            "updatedAt": when.to_rfc3339(), "pid": std::process::id(),
            "project": "web", "tab": "t1",
        });
        for (key, value) in changes.as_object().unwrap() {
            file[key] = value.clone();
        }
        file.as_object_mut().unwrap().retain(|_, v| !v.is_null());
        let folder = self.root.path().join(slug);
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("video.json"), r#"{"title":"Sample: Export"}"#).unwrap();
        std::fs::write(folder.join(FILE), file.to_string()).unwrap();
        self.folders.read(folder);
    }

    fn after(&mut self, minutes: i64, agent: Agent) -> Vec<MakingVideo> {
        self.folders.settle(self.at + minutes * MIN, |_| agent);
        self.folders.list()
    }
}

#[test]
fn a_run_is_shown_with_its_project_and_tab_until_the_video_is_ready() {
    let mut videos = Videos::new();
    videos.says("export", json!({}));
    let shown = videos.after(0, Agent::Busy);
    assert_eq!(shown.len(), 1);
    assert_eq!(shown[0].project, "web");
    assert_eq!(shown[0].title, "Sample: Export");
    assert_eq!((shown[0].stage, shown[0].step), (Stage::Making, 3));
    assert_eq!(shown[0].terminal_id.as_deref(), Some("t1"));
    assert_eq!(shown[0].now.as_ref().unwrap().percent, Some(20));

    let mp4 = videos.root.path().join("export").join("export.mp4");
    std::fs::write(&mp4, b"mp4").unwrap();
    videos.says("export", json!({ "state": "done", "percent": 100 }));
    let shown = videos.after(1, Agent::Busy);
    assert_eq!(shown[0].stage, Stage::Ready);
    assert_eq!(shown[0].path.as_deref(), Some(&*mp4.to_string_lossy()));
    assert_eq!(shown[0].ended_at, Some(videos.at));
    assert!(videos.after(25 * 60, Agent::Idle).is_empty(), "a day later");
}

#[test]
fn between_runs_it_is_still_being_made_while_its_agent_works() {
    let mut videos = Videos::new();
    videos.says(
        "a",
        json!({ "run": "dry run", "state": "failed", "error": "no button" }),
    );
    assert_eq!(videos.after(30, Agent::Busy)[0].stage, Stage::Making);
    assert_eq!(videos.after(31, Agent::Idle)[0].stage, Stage::Making);
    let ended = videos.after(33, Agent::Idle);
    assert_eq!(ended[0].stage, Stage::Failed);
    assert_eq!(ended[0].error.as_deref(), Some("no button"));

    videos.says("a", json!({ "run": "video" }));
    assert_eq!(videos.after(33, Agent::Busy)[0].stage, Stage::Making);
}

#[test]
fn one_stopped_on_purpose_or_never_made_just_goes() {
    let mut videos = Videos::new();
    videos.says("a", json!({ "state": "stopped" }));
    videos.says("b", json!({ "run": "voice", "state": "done" }));
    videos.says("c", json!({ "run": "script", "pid": null }));
    assert_eq!(videos.after(1, Agent::Idle).len(), 3);
    assert!(videos.after(3, Agent::Idle).is_empty());
}

#[test]
fn an_automation_with_no_tab_gets_longer_between_runs() {
    let mut videos = Videos::new();
    videos.says("a", json!({ "state": "failed", "tab": null }));
    assert_eq!(videos.after(14, Agent::Unknown)[0].stage, Stage::Making);
    let ended = videos.after(16, Agent::Unknown);
    assert_eq!(
        (ended[0].stage, ended[0].terminal_id.clone()),
        (Stage::Failed, None)
    );
}

#[test]
fn folders_of_other_projects_working_files_and_answers_are_left_out() {
    let mut videos = Videos::new();
    videos.says("a", json!({ "project": null }));
    videos.says("b", json!({}));
    std::fs::remove_dir_all(videos.root.path().join("b")).unwrap();
    assert!(videos.after(0, Agent::Busy).is_empty());

    let root = videos.root.path();
    assert_eq!(slug_of(root, &root.join("a/progress.json")), Some("a"));
    assert_eq!(slug_of(root, &root.join("a/video.json")), None);
    assert_eq!(slug_of(root, &root.join("a/_takes/progress.json")), None);
    assert_eq!(slug_of(root, &root.join("_work/progress.json")), None);
}

#[test]
fn a_start_finds_the_ones_that_changed_lately() {
    let mut videos = Videos::new();
    videos.says("a", json!({}));
    videos.folders = Folders::default();
    videos
        .folders
        .scan(videos.root.path(), videos.at + 25 * 60 * MIN);
    assert!(videos.after(0, Agent::Busy).is_empty());
    videos.folders.scan(videos.root.path(), videos.at + MIN);
    assert_eq!(videos.after(0, Agent::Busy).len(), 1);
}
