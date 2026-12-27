use super::*;

fn write(dir: &Path, name: &str, text: &str) {
    let path = dir.join(name);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, text).unwrap();
}

#[test]
fn finds_the_folder_the_run_names_and_no_other() {
    let videos = tempfile::tempdir().unwrap();
    let before = SystemTime::now();
    for slug in ["coupon", "coupon-two", "someone-elses", "_takes"] {
        std::fs::create_dir(videos.path().join(slug)).unwrap();
    }
    let output = r#"{"text":"/Movies/explaincast/coupon-two/page.html and /_takes"}"#;
    assert_eq!(
        folder(videos.path(), || output, before),
        Some(videos.path().join("coupon-two"))
    );
    assert_eq!(folder(videos.path(), || "nothing yet", before), None);
    let later = SystemTime::now() + Duration::from_secs(60);
    assert_eq!(folder(videos.path(), || output, later), None);
}

#[test]
fn finds_the_folder_in_a_windows_path_as_json_spells_it() {
    let videos = tempfile::tempdir().unwrap();
    std::fs::create_dir(videos.path().join("coupon")).unwrap();
    let output = r#"{"text":"C:\\Users\\ada\\Videos\\explaincast\\coupon\\page.html"}"#;
    let long_ago = SystemTime::now() - Duration::from_secs(60);
    assert_eq!(
        folder(videos.path(), || output, long_ago),
        Some(videos.path().join("coupon"))
    );
}

#[test]
fn moves_on_as_the_files_come() {
    let dir = tempfile::tempdir().unwrap();
    let at = dir.path();
    write(
        at,
        "video.json",
        r#"{"narration":[{"id":"a","text":"One."},{"id":"b","text":"Two."},{"id":"rest","ms":300}]}"#,
    );
    assert_eq!(step(at), 0);
    write(at, "audio/a.words.json", "[]");
    assert_eq!(step(at), 1);
    write(at, "audio/b.words.json", "[]");
    assert_eq!(step(at), 2);
    write(at, "frames/00-stage.jpg", "jpg");
    write(at, "_takes/001-261224-0224-dry/record.mkv", "mkv");
    assert_eq!(step(at), 2);
    write(at, "_takes/002-261224-0231/video.json", "{}");
    assert_eq!(step(at), 3);
}

#[test]
fn shows_a_picture_from_halfway_through() {
    let dir = tempfile::tempdir().unwrap();
    assert_eq!(still(dir.path()), None);
    for name in ["00-stage.jpg", "02-off.jpg", "01-typed.jpg", "notes.txt"] {
        write(dir.path(), &format!("frames/{name}"), "x");
    }
    let middle = dir.path().join("frames").join("01-typed.jpg");
    assert_eq!(
        still(dir.path()),
        Some(middle.to_string_lossy().into_owned())
    );
}

#[test]
fn writes_the_chapters_a_private_video_comes_without() {
    let dir = tempfile::tempdir().unwrap();
    let script = r#"{"title":" A coupon ","narration":[
        {"id":"a","chapter":"Typed","text":"One."},{"id":"b","text":"Two."},
        {"id":"c","chapter":"Taken off","text":"Three."}]}"#;
    write(dir.path(), "video.json", script);
    write(
        dir.path(),
        "timeline.json",
        r#"{"lines":[{"id":"a","startMs":307},{"id":"b","startMs":9000},{"id":"c","startMs":65400.5}]}"#,
    );
    assert_eq!(
        chapters(dir.path()).as_deref(),
        Some("0:00 Typed\n1:05 Taken off\n")
    );
    assert_eq!(title(dir.path()).as_deref(), Some("A coupon"));
    let said = lines(dir.path());
    let said: Vec<_> = said.iter().map(|l| (l.at, l.text.as_str())).collect();
    assert_eq!(said, [(0.307, "One."), (9.0, "Two."), (65.4005, "Three.")]);
}
