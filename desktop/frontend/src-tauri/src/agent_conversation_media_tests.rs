use super::*;
use std::fs;

fn png(width: u32, height: u32) -> Vec<u8> {
    let mut b = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
    b.extend(width.to_be_bytes());
    b.extend(height.to_be_bytes());
    b
}

fn found_in(text: &str, root: &Path, made: &[&str]) -> Vec<Media> {
    let root = root.to_path_buf();
    find(text, &mut || Some(root.clone()), &mut |p| made.contains(&p))
}

#[test]
fn reads_paths_in_sentences_and_on_their_own_line() {
    let text = "Saved `/tmp/a b/hero.png` and ./shots/home.jpg:12.\n\n\
                /Users/me/Movies/Explainers/My Video/my-video.mp4\n\
                See [the logo](assets/logo.webp), not https://x.dev/y.png or notes.txt";
    let written = written(text);
    let at = |path: &str| written.iter().position(|w| w == path);
    assert!(at("/tmp/a b/hero.png") < at("./shots/home.jpg"));
    assert!(at("./shots/home.jpg") < at("/Users/me/Movies/Explainers/My Video/my-video.mp4"));
    assert!(at("assets/logo.webp").is_some());
    assert!(!written
        .iter()
        .any(|w| w.contains("x.dev") || w.ends_with(".txt")));
}

#[test]
fn a_name_with_spaces_is_read_whole() {
    let dir = tempfile::tempdir().unwrap();
    let folder = dir.path().join("My Video");
    fs::create_dir(&folder).unwrap();
    fs::write(folder.join("my-video.mp4"), b"").unwrap();
    fs::create_dir(dir.path().join("Video")).unwrap();
    fs::write(dir.path().join("Video/my-video.mp4"), b"").unwrap();

    let text = format!("Your video:\n{}", folder.join("my-video.mp4").display());
    let media = found_in(&text, dir.path(), &[]);
    assert_eq!(media.len(), 1);
    assert_eq!(media[0].path, folder.join("my-video.mp4").to_string_lossy());

    let text = format!("Saved `{}`.", folder.join("my-video.mp4").display());
    assert_eq!(found_in(&text, dir.path(), &[]).len(), 1);
}

#[test]
fn words_are_tried_when_a_whole_line_isnt_a_file() {
    let dir = tempfile::tempdir().unwrap();
    let (a, b) = (dir.path().join("a.png"), dir.path().join("b.png"));
    fs::write(&a, png(1, 1)).unwrap();
    fs::write(&b, png(1, 1)).unwrap();
    let text = format!("{} and {}", a.display(), b.display());
    assert_eq!(found_in(&text, dir.path(), &[]).len(), 2);
}

#[test]
fn keeps_only_files_that_are_there_in_the_order_named() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir(dir.path().join("shots")).unwrap();
    fs::write(dir.path().join("shots/home.png"), png(1440, 900)).unwrap();
    let made = dir.path().join("hero.png");
    fs::write(&made, png(1536, 1024)).unwrap();
    let made = made.to_string_lossy().into_owned();

    let text = format!("Here it is:\n{made}\n\nAlso shots/home.png and shots/gone.png");
    let media = found_in(&text, dir.path(), &[made.as_str()]);

    assert_eq!(media.len(), 2);
    assert_eq!(media[0].path, made);
    assert!(media[0].made);
    assert_eq!((media[0].width, media[0].height), (Some(1536), Some(1024)));
    assert_eq!(
        media[1].path,
        dir.path().join("shots/home.png").to_string_lossy()
    );
    assert!(!media[1].made);
    assert_eq!(media[1].kind, Kind::Image);
}

#[test]
fn names_a_file_once() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("a.png");
    fs::write(&file, png(10, 10)).unwrap();
    let file = file.to_string_lossy().into_owned();
    let text = format!("{file}\n\nThat's `{file}`.");
    assert_eq!(found_in(&text, dir.path(), &[]).len(), 1);
}

#[test]
fn a_file_written_again_is_another_version() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("shot.png");
    let text = format!("Saved {}", file.display());
    let written = |at: u64| {
        fs::write(&file, png(10, 10)).unwrap();
        let at = std::time::UNIX_EPOCH + std::time::Duration::from_secs(at);
        let open = fs::File::options().write(true).open(&file).unwrap();
        open.set_modified(at).unwrap();
        found_in(&text, dir.path(), &[]).remove(0)
    };
    assert_eq!(written(100).version, Some(100_000));
    let again = written(200);
    assert_eq!(again.version, Some(200_000));
    assert_eq!(serde_json::to_value(&again).unwrap()["version"], 200_000);
}

#[test]
fn a_video_brings_its_poster_and_chapters() {
    let dir = tempfile::tempdir().unwrap();
    let folder = dir.path().join("how-lpm-works");
    fs::create_dir(&folder).unwrap();
    fs::write(folder.join("how-lpm-works.mp4"), b"not really a video").unwrap();
    fs::write(folder.join("thumbnail.jpg"), b"jpg").unwrap();
    fs::write(folder.join("chapters.txt"), "0:00 Intro\n0:42 Projects\n").unwrap();

    let text = format!(
        "Your video:\n{}",
        folder.join("how-lpm-works.mp4").display()
    );
    let media = found_in(&text, dir.path(), &[]);

    assert_eq!(media.len(), 1);
    assert_eq!(media[0].kind, Kind::Video);
    assert!(media[0].made);
    assert_eq!(
        media[0].poster.as_deref(),
        Some(folder.join("thumbnail.jpg").to_string_lossy().as_ref())
    );
    assert_eq!(media[0].chapters.len(), 2);
    assert_eq!(media[0].chapters[1].title, "Projects");
}

#[test]
fn a_relative_path_needs_the_project_folder() {
    let mut asked = 0;
    let media = find(
        "Saved shots/home.png",
        &mut || {
            asked += 1;
            None
        },
        &mut |_| false,
    );
    assert!(media.is_empty());
    assert_eq!(asked, 1);

    let mut asked = 0;
    find(
        "Nothing to show",
        &mut || {
            asked += 1;
            None
        },
        &mut |_| false,
    );
    assert_eq!(asked, 0);
}

#[test]
fn a_reply_without_media_says_nothing_of_it() {
    let item = Item {
        id: "a".into(),
        at: None,
        body: Body::Text {
            text: "Done.".into(),
            media: Vec::new(),
        },
    };
    let json = serde_json::to_value(&item).unwrap();
    assert!(json.get("media").is_none());
}

#[test]
fn each_answer_gets_what_it_names() {
    let dir = tempfile::tempdir().unwrap();
    let video = dir.path().join("demo.mp4");
    fs::write(&video, b"not really a video").unwrap();
    let text = format!("Here it is:\n{}", video.display());

    let media = named_in("no-such-project", &[&text, "Nothing to show."]);

    assert_eq!(media.len(), 2);
    assert_eq!(media[0].len(), 1);
    assert_eq!(media[0][0].path, video.to_string_lossy());
    assert_eq!(media[0][0].kind, Kind::Video);
    assert!(media[1].is_empty());
}
