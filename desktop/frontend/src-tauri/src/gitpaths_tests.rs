use super::*;
use crate::git::{
    git_changed_files, git_changed_files_staged, git_diff, git_diffs, git_discard_files,
    git_file_diff, git_file_diff_staged, git_file_diffs, FileDiffRequest,
};

fn at(prefix: &str) -> Place {
    Place(prefix.into())
}

#[test]
fn at_the_top_names_stay_as_they_are() {
    for path in ["README.md", "docs/a.md"] {
        assert_eq!(at("").from_top(path), path);
    }
}

#[test]
fn below_the_top_names_are_the_projects() {
    let web = at("apps/web/");
    for (top, own) in [
        ("apps/web/src/a.ts", "src/a.ts"),
        ("apps/api/b.rb", "../api/b.rb"),
        ("apps/web.md", "../web.md"),
        ("README.md", "../../README.md"),
        ("docs/web/a.md", "../../docs/web/a.md"),
    ] {
        assert_eq!(web.from_top(top), own);
    }
}

/// A repository whose project is its `docs` folder, with `docs/a.md` and
/// `top.md` staged and then edited, and `docs/new.md` untracked.
fn nested() -> (tempfile::TempDir, String) {
    let dir = tempfile::tempdir().unwrap();
    let top = dir.path();
    let docs = top.join("docs");
    std::fs::create_dir(&docs).unwrap();
    let cwd = docs.to_str().unwrap().to_string();
    git_out(top.to_str().unwrap(), &["init", "-q", "-b", "main"]).unwrap();
    std::fs::write(docs.join("a.md"), "one\n").unwrap();
    std::fs::write(top.join("top.md"), "one\n").unwrap();
    git_out(top.to_str().unwrap(), &["add", "-A"]).unwrap();
    std::fs::write(docs.join("a.md"), "one\ntwo\n").unwrap();
    std::fs::write(docs.join("new.md"), "x\n").unwrap();
    (dir, cwd)
}

#[test]
fn a_nested_projects_changes_are_named_from_its_folder() {
    let (_dir, cwd) = nested();
    let names = |files: Vec<ChangedFile>| {
        let mut names: Vec<String> = files.into_iter().map(|f| f.path).collect();
        names.sort();
        names
    };
    assert_eq!(
        names(git_changed_files(cwd.clone())),
        ["../top.md", "a.md", "new.md"]
    );
    assert_eq!(names(git_changed_files_staged(cwd)), ["../top.md", "a.md"]);
}

#[test]
fn a_nested_projects_names_lead_back_to_its_files() {
    let (_dir, cwd) = nested();
    let diff = git_diff(cwd.clone(), vec!["a.md".into(), "new.md".into()]).unwrap();
    assert!(diff.contains("+two") && diff.contains("+x"), "{diff}");
    let batch = git_diffs(&cwd, &["a.md".into(), "../top.md".into()]);
    assert!(batch[0].diff.contains("+two"), "{}", batch[0].diff);
    assert!(batch[1].diff.contains("top.md"), "{}", batch[1].diff);

    let side = |d: crate::git::FileDiff| {
        let v = serde_json::to_value(d).unwrap();
        (
            v["original"].as_str().unwrap().to_string(),
            v["modified"].as_str().unwrap().to_string(),
        )
    };
    let staged = side(git_file_diff_staged(cwd.clone(), "a.md".into()).unwrap());
    assert_eq!(staged, (String::new(), "one\n".into()));
    let open = side(git_file_diff(cwd.clone(), "a.md".into(), None).unwrap());
    assert_eq!(open.1, "one\ntwo\n");
    let request = |path: &str| FileDiffRequest {
        path: path.into(),
        status: None,
        old_path: None,
    };
    let mut all = git_file_diffs(
        cwd,
        vec![request("a.md"), request("../top.md")],
        "staged".into(),
        String::new(),
        None,
    )
    .unwrap();
    assert_eq!(side(all.remove("a.md").unwrap()).1, "one\n");
    assert_eq!(side(all.remove("../top.md").unwrap()).1, "one\n");
}

#[test]
fn a_nested_projects_line_counts_reach_its_files() {
    let (_dir, cwd) = nested();
    let mut counts: Vec<(String, u64)> = crate::gitlines::git_file_line_counts(cwd)
        .into_iter()
        .map(|f| (f.path, f.added))
        .collect();
    counts.sort();
    assert_eq!(
        counts,
        [
            ("../top.md".into(), 1),
            ("a.md".into(), 2),
            ("new.md".into(), 1)
        ]
    );
}

#[test]
fn a_nested_discard_without_a_first_commit_changes_nothing() {
    let (_dir, cwd) = nested();
    assert!(git_discard_files(cwd.clone(), vec!["a.md".into()]).is_err());
    assert_eq!(git_changed_files(cwd).len(), 3);
}

#[test]
fn a_project_name_goes_back_to_gits() {
    for (project, git) in [
        ("apps/web/", "apps/web/src/a.ts"),
        ("apps/web/", "apps/api/b.ts"),
        ("apps/web/", "README.md"),
        ("", "src/a.ts"),
    ] {
        let place = Place(project.into());
        assert_eq!(place.to_top(&place.from_top(git)), git);
    }
}
