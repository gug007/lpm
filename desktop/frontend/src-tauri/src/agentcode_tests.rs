use super::*;
use crate::git::git_out_env;
use crate::gitworkstate::LPM_IDENTITY;

fn set(names: &[&str]) -> HashSet<String> {
    names.iter().map(|n| n.to_string()).collect()
}

#[test]
fn what_to_bring_is_named_from_the_folder_the_command_ran_in() {
    assert_eq!(bring_path("", "report").unwrap(), "report");
    assert_eq!(bring_path("mobile", "./out/").unwrap(), "mobile/out");
    assert_eq!(
        bring_path("mobile/ios", "../parity/r").unwrap(),
        "mobile/parity/r"
    );
    for bad in ["/tmp/x", "~/x", "../../x", ".git/hooks", ".", ""] {
        assert!(bring_path("", bad).is_err(), "{bad}");
    }
}

#[test]
fn a_login_in_the_origin_stays_here() {
    assert_eq!(
        without_login("https://me:token@github.com/me/app.git"),
        "https://github.com/me/app.git"
    );
    assert_eq!(
        without_login("git@github.com:me/app.git"),
        "git@github.com:me/app.git"
    );
}

#[test]
fn copies_of_a_project_share_its_folder_there() {
    let url = "git@github.com:me/App.git";
    let (key, name) = identity("/Users/a/Projects/app-x7", Some(url));
    assert_eq!(name, "app");
    assert_eq!(key, identity("/Users/a/Projects/app", Some(url)).0);
    let (key, name) = identity("/Users/a/notes", None);
    assert_eq!(
        (key.as_str(), name.as_str()),
        ("folder:/Users/a/notes", "notes")
    );
}

#[test]
fn only_what_the_command_made_comes_back_and_never_over_newer_work() {
    let files: Vec<String> = ["a", "b", "c", "report"].map(String::from).to_vec();
    let sorted = sort_out(
        &files,
        &set(&["a", "b", "c"]),
        &set(&["b", "c", "report"]),
        &set(&["a", "c"]),
    );
    assert_eq!(sorted.take, ["b", "report"]);
    assert_eq!(sorted.both, ["c"], "changed on both sides, so left alone");
}

#[test]
fn the_code_is_the_repository_around_the_folder() {
    let dir = tempfile::tempdir().unwrap();
    let cwd = dir.path().to_string_lossy().into_owned();
    assert!(Code::at(&cwd, &[]).is_err());
    git_out(&cwd, &["init", "-q"]).unwrap();
    assert!(Code::at(&cwd, &[]).is_err(), "no commits yet");
    std::fs::create_dir_all(dir.path().join("web/src")).unwrap();
    std::fs::write(dir.path().join("web/src/a.txt"), "x").unwrap();
    git_out(&cwd, &["add", "-A"]).unwrap();
    git_out_env(&cwd, &["commit", "-q", "-m", "first"], &LPM_IDENTITY).unwrap();
    let sub = dir.path().join("web").to_string_lossy().into_owned();
    let code = Code::at(&sub, &["dist".into()]).unwrap();
    assert_eq!(
        (code.sub.as_str(), code.bring.as_slice()),
        ("web", &["web/dist".to_string()][..])
    );
    assert!(code.place().ends_with("/web"));
}

#[test]
fn a_result_an_earlier_run_brought_back_is_not_copied_again() {
    let file = |size, mtime, link: Option<&str>| FileRec {
        path: "report/a.png".into(),
        size,
        mtime,
        digest: String::new(),
        exec: false,
        link: link.map(Into::into),
    };
    assert!(same(&file(3, 10, None), &file(3, 10, None)));
    assert!(!same(&file(3, 10, None), &file(3, 11, None)));
    assert!(!same(&file(4, 10, None), &file(3, 10, None)));
    assert!(same(&file(1, 10, Some("b")), &file(1, 99, Some("b"))));
    assert!(!same(&file(1, 10, Some("b")), &file(1, 10, Some("c"))));
}

#[test]
fn a_run_here_gets_the_code_as_it_was_asked_and_its_results_come_back() {
    let dir = tempfile::tempdir().unwrap();
    let project = dir.path().join("app");
    let write = |root: &Path, rel: &str, text: &str| {
        let path = root.join(rel);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, text).unwrap();
    };
    let read = |root: &Path, rel: &str| std::fs::read_to_string(root.join(rel)).unwrap();
    let cwd = project.to_string_lossy().into_owned();
    write(&project, ".gitignore", "out/\n");
    write(&project, "web/a.txt", "committed\n");
    write(&project, "web/b.txt", "b\n");
    git_out(&cwd, &["init", "-q"]).unwrap();
    git_out(&cwd, &["add", "-A"]).unwrap();
    git_out_env(&cwd, &["commit", "-q", "-m", "first"], &LPM_IDENTITY).unwrap();
    write(&project, "web/a.txt", "as asked\n");

    let web = project.join("web").to_string_lossy().into_owned();
    let bring = ["../out", "b.txt", "a.txt"].map(String::from);
    let code = Code::at(&web, &bring).unwrap();
    let sent = code.freeze().unwrap();
    write(&project, "web/a.txt", "edited later\n");

    let folder = dir.path().join("runs/k/app");
    runfolder::prepare(&folder, None, || Some(project.clone())).unwrap();
    let pack = packing::pack(&cwd, sent.target(), &[]).unwrap();
    runfolder::land(&folder.to_string_lossy(), Some(&pack), &sent).unwrap();
    let start = code.start_in(&folder).unwrap();
    assert_eq!(start, folder.join("web"));
    assert_eq!(read(&start, "a.txt"), "as asked\n");

    write(&folder, "out/report.txt", "passed");
    write(&folder, "web/b.txt", "formatted\n");
    write(&folder, "web/a.txt", "formatted\n");
    let mut said = Vec::new();
    let brought = code.bring_here(&sent, &folder, None, &mut said);
    assert_eq!(brought["files"], 2, "{brought}");
    assert_eq!(brought["changedHere"], json!(["web/a.txt"]));
    assert_eq!(read(&project, "out/report.txt"), "passed");
    assert_eq!(read(&project, "web/b.txt"), "formatted\n");
    assert_eq!(read(&project, "web/a.txt"), "edited later\n");

    // The next run fails before it makes a report: the one here is newer.
    write(&project, "out/report.txt", "made here since");
    let before = Before::of(&folder, &code.bring);
    let brought = code.bring_here(&sent, &folder, Some(&before), &mut said);
    assert_eq!(brought["files"], 0, "{brought}");
    assert!(brought["missing"]
        .as_array()
        .unwrap()
        .contains(&json!("out")));
    assert_eq!(read(&project, "out/report.txt"), "made here since");
    write(&folder, "out/report.txt", "2 failed");
    let brought = code.bring_here(&sent, &folder, Some(&before), &mut said);
    assert_eq!(brought["files"], 1, "{brought}");
    assert_eq!(read(&project, "out/report.txt"), "2 failed");

    let ignored = project.join("out").to_string_lossy().into_owned();
    let code = Code::at(&ignored, &[]).unwrap();
    assert!(code.start_in(&folder).is_ok(), "an earlier run left it");
    std::fs::remove_dir_all(folder.join("out")).unwrap();
    assert_eq!(
        code.start_in(&folder),
        Err(not_sent("out")),
        "Git ignores it, so it wasn't sent"
    );
}
