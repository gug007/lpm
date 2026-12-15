use super::*;
use std::time::Duration;

struct Dirs {
    _tmp: tempfile::TempDir,
    root: PathBuf,
    temp: PathBuf,
    home: PathBuf,
}

fn dirs() -> Dirs {
    let tmp = tempfile::tempdir().unwrap();
    let base = std::fs::canonicalize(tmp.path()).unwrap();
    let (root, temp, home) = (base.join("todos"), base.join("T"), base.join("home"));
    for d in [&temp, &home] {
        std::fs::create_dir_all(d).unwrap();
    }
    Dirs {
        _tmp: tmp,
        root,
        temp,
        home,
    }
}

fn file(dir: &Path, name: &str) -> String {
    let path = dir.join(name);
    std::fs::write(&path, name).unwrap();
    path.to_string_lossy().into_owned()
}

#[cfg(unix)]
#[test]
fn finds_bare_and_quoted_image_paths_standing_alone() {
    let text = r#"Fix "/T/Shot 1.png" and /T/a.png, see /T/b.jpg "not/a.png" x/T/c.png"#;
    let paths: Vec<String> = image_paths(text).into_iter().map(|(_, p)| p).collect();
    assert_eq!(paths, ["/T/Shot 1.png", "/T/b.jpg"]);
}

#[cfg(unix)]
#[test]
fn reads_the_escapes_a_paste_quotes_with() {
    let found = image_paths(r#"see "/T/it\"s \\ a.png" now"#);
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].1, r#"/T/it"s \ a.png"#);
    assert_eq!(found[0].0, 4..23);
}

#[test]
fn copies_temp_images_and_points_the_text_at_the_copies() {
    let d = dirs();
    let shot = file(&d.temp, "Screenshot at 22.08.png");
    let clip = file(&d.temp, "clipboard-x.png");
    let text = format!(
        "{}\nWhy is this off? {clip} and {clip}",
        quote_image_path(&shot)
    );
    let kept = keep_in(&d.root, &d.temp, "t1", &text);
    let own = d.root.join("t1");
    let (one, two) = (own.join("image-1.png"), own.join("image-2.png"));
    let quoted = |p: &Path| quote_image_path(&p.to_string_lossy());
    assert_eq!(
        kept,
        format!(
            "{}\nWhy is this off? {} and {}",
            quoted(&one),
            quoted(&two),
            quoted(&two)
        )
    );
    assert!(one.is_file() && two.is_file());
    assert!(!own.join("image-3.png").exists());
}

#[test]
fn leaves_the_owners_own_files_and_missing_ones_as_written() {
    let d = dirs();
    let logo = file(&d.home, "logo.png");
    let gone = d.temp.join("gone.png").to_string_lossy().into_owned();
    let text = format!(
        "Make {} round, like {}",
        quote_image_path(&logo),
        quote_image_path(&gone)
    );
    assert_eq!(keep_in(&d.root, &d.temp, "t1", &text), text);
    assert!(!d.root.join("t1").exists());
}

#[test]
fn keeps_its_own_copies_and_adopts_another_todos() {
    let d = dirs();
    let clip = quote_image_path(&file(&d.temp, "clipboard-x.png"));
    let first = keep_in(&d.root, &d.temp, "t1", &clip);
    assert_ne!(first, clip);
    assert_eq!(keep_in(&d.root, &d.temp, "t1", &first), first);
    let restored = keep_in(&d.root, &d.temp, "t2", &first);
    assert_eq!(
        restored,
        quote_image_path(&d.root.join("t2").join("image-1.png").to_string_lossy())
    );
}

#[test]
fn the_same_image_saved_again_keeps_one_copy() {
    let d = dirs();
    let first = quote_image_path(&file(&d.temp, "clipboard-a.png"));
    let kept = keep_in(&d.root, &d.temp, "t1", &first);
    let again = d.temp.join("again");
    std::fs::create_dir_all(&again).unwrap();
    let same = again.join("clipboard-a.png");
    std::fs::copy(d.temp.join("clipboard-a.png"), &same).unwrap();
    let text = quote_image_path(&same.to_string_lossy());
    assert_eq!(keep_in(&d.root, &d.temp, "t1", &text), kept);
    assert!(!d.root.join("t1").join("image-2.png").exists());
}

#[test]
fn an_odd_id_keeps_nothing() {
    let d = dirs();
    let clip = quote_image_path(&file(&d.temp, "clipboard-x.png"));
    for id in ["", "..", "../x", "a/b"] {
        assert_eq!(keep_in(&d.root, &d.temp, id, &clip), clip);
    }
}

#[test]
fn sweeps_only_folders_no_longer_listed_and_left_long_enough() {
    let d = dirs();
    for id in ["live", "gone"] {
        std::fs::create_dir_all(d.root.join(id)).unwrap();
    }
    let live: HashSet<String> = ["live".to_string()].into();
    sweep_in(&d.root, &live, Duration::from_secs(3600));
    assert!(d.root.join("gone").exists());
    sweep_in(&d.root, &live, Duration::ZERO);
    assert!(d.root.join("live").exists());
    assert!(!d.root.join("gone").exists());
}
