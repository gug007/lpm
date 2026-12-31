use super::*;
use crate::config::popup::PopupDef;

fn site(root: &std::path::Path, def: PopupDef) -> PopupSite {
    PopupSite {
        def: PopupDef {
            width: 360,
            height: 220,
            ..def
        },
        cwd: String::new(),
        env: BTreeMap::new(),
        root: root.to_string_lossy().into_owned(),
        ssh: None,
        held: Default::default(),
    }
}

fn html(source: &str) -> PopupDef {
    PopupDef {
        format: "html".into(),
        source: source.into(),
        ..Default::default()
    }
}

#[test]
fn a_command_is_the_whole_value_or_nothing() {
    assert_eq!(command_of("$(./page.sh --x)"), Some("./page.sh --x"));
    assert_eq!(command_of("  $( echo (a) )  "), Some("echo (a)"));
    assert_eq!(command_of("page.html"), None);
    assert_eq!(command_of("$()"), None);
    assert_eq!(command_of("v $(x)"), None);
    assert_eq!(command_of("$(a) $(b)"), None);
    assert_eq!(command_of("$(echo ')')"), Some("echo ')'"));
}

#[cfg(unix)]
#[test]
fn output_that_isnt_json_stays_text() {
    let tmp = tempfile::tempdir().unwrap();
    let def = PopupDef {
        data: PopupData::Source("$(echo 12 commits)".into()),
        ..html("<p>hi</p>")
    };
    let out = make("p", "a", &site(tmp.path(), def));
    assert_eq!(out.data, Value::Null);
    assert_eq!(out.text, "12 commits\n");
}

#[cfg(unix)]
#[test]
fn what_a_command_prints_is_read_whatever_the_login_shell_printed_first() {
    let tmp = tempfile::tempdir().unwrap();
    let def = PopupDef {
        data: PopupData::Source("$(echo '{\"a\": 1}')".into()),
        ..html("$(echo '<p>hi</p>')")
    };
    let out = make("p", "a", &site(tmp.path(), def));
    assert_eq!(out.html.as_deref(), Some("<p>hi</p>\n"));
    assert_eq!(out.data, serde_json::json!({ "a": 1 }));
    assert_eq!(out.text, "");
}

#[test]
fn a_page_file_comes_with_where_it_is() {
    let tmp = tempfile::tempdir().unwrap();
    std::fs::write(tmp.path().join("stars.html"), "<h1>stars</h1>").unwrap();
    let out = make("p", "stars", &site(tmp.path(), html("stars.html")));
    assert_eq!(out.html.as_deref(), Some("<h1>stars</h1>"));
    assert!(out.file.unwrap().ends_with("stars.html"));
    assert!(out.error.is_empty());
    assert_eq!(out.data, Value::Null);
}

#[test]
fn a_page_written_in_the_config_is_the_page() {
    let tmp = tempfile::tempdir().unwrap();
    let out = make("p", "a", &site(tmp.path(), html("<p>hi</p>")));
    assert_eq!(out.html.as_deref(), Some("<p>hi</p>"));
    assert_eq!(out.file, None);
}

#[test]
fn a_missing_page_is_an_error_the_card_shows() {
    let tmp = tempfile::tempdir().unwrap();
    let out = make("p", "a", &site(tmp.path(), html("gone.html")));
    assert_eq!(out.html, None);
    assert_eq!(out.error, "Can't find gone.html.");
    let failed = out.failed.unwrap();
    assert!(!failed.command);
    assert_eq!(failed.source, "gone.html");
    assert_eq!(failed.said, "Can't find gone.html.");
}

#[test]
fn a_config_problem_or_a_format_not_shown_yet_reads_as_an_error() {
    let tmp = tempfile::tempdir().unwrap();
    let broken = PopupDef {
        problem: "This popup's config needs a format key.".into(),
        ..Default::default()
    };
    let out = make("p", "a", &site(tmp.path(), broken));
    assert_eq!(out.error, "This popup's config needs a format key.");
    assert_eq!(out.failed, None);
    let vega = PopupDef {
        format: "vega".into(),
        source: "b.vl.json".into(),
        ..Default::default()
    };
    let out = make("p", "a", &site(tmp.path(), vega));
    assert!(out.error.contains("can't show `vega`"), "{}", out.error);
}

#[test]
fn inline_data_arrives_as_written() {
    let tmp = tempfile::tempdir().unwrap();
    let def = PopupDef {
        data: PopupData::Inline(serde_json::json!({ "n": 1 })),
        ..html("<p></p>")
    };
    let out = make("p", "a", &site(tmp.path(), def));
    assert_eq!(out.data, serde_json::json!({ "n": 1 }));
}

#[cfg(unix)]
mod commands {
    use super::*;

    fn with_data(source: &str) -> PopupDef {
        PopupDef {
            data: PopupData::Source(source.into()),
            ..html("<p></p>")
        }
    }

    #[test]
    fn json_output_is_data_and_other_output_is_text() {
        let tmp = tempfile::tempdir().unwrap();
        let out = make(
            "p",
            "a",
            &site(tmp.path(), with_data("$(echo '{\"total\": 3}')")),
        );
        assert_eq!(out.data, serde_json::json!({ "total": 3 }));
        assert!(out.text.is_empty());
        let out = make("p", "a", &site(tmp.path(), with_data("$(echo 12 commits)")));
        assert_eq!(out.data, Value::Null);
        assert_eq!(out.text.trim(), "12 commits");
    }

    #[test]
    fn a_failing_data_command_keeps_the_page() {
        let tmp = tempfile::tempdir().unwrap();
        let out = make(
            "p",
            "a",
            &site(tmp.path(), with_data("$(echo 'bad token' >&2; exit 1)")),
        );
        assert_eq!(out.html.as_deref(), Some("<p></p>"));
        assert_eq!(out.data_error, "The data command exited with 1: bad token.");
    }

    #[test]
    fn an_error_that_ends_its_own_sentence_gets_no_second_full_stop() {
        let tmp = tempfile::tempdir().unwrap();
        let out = make(
            "p",
            "a",
            &site(tmp.path(), with_data("$(echo 'Try again.' >&2; exit 1)")),
        );
        assert_eq!(out.data_error, "The data command exited with 1: Try again.");
    }

    #[test]
    fn the_page_command_sees_the_project_and_action() {
        let tmp = tempfile::tempdir().unwrap();
        let def = html("$(printf '<p>%s %s</p>' \"$LPM_PROJECT_NAME\" \"$LPM_ACTION\")");
        let out = make("web", "stars", &site(tmp.path(), def));
        assert_eq!(out.html.as_deref(), Some("<p>web stars</p>"));
    }

    #[test]
    fn a_page_command_that_prints_nothing_is_an_error() {
        let tmp = tempfile::tempdir().unwrap();
        let out = make("p", "a", &site(tmp.path(), html("$(true)")));
        assert_eq!(out.error, "The page is empty.");
        let failed = out.failed.unwrap();
        assert!(failed.command);
        assert_eq!(failed.source, "true");
        assert_eq!(failed.ended, "printed nothing");
    }

    #[test]
    fn a_failing_page_command_comes_with_all_it_said() {
        let tmp = tempfile::tempdir().unwrap();
        let cmd = "echo 'loading' >&2; echo 'Error: no database.' >&2; exit 1";
        let out = make("p", "a", &site(tmp.path(), html(&format!("$({cmd})"))));
        assert_eq!(
            out.error,
            "The page's command exited with 1: Error: no database."
        );
        assert_eq!(
            out.failed,
            Some(PageFailure {
                source: cmd.into(),
                command: true,
                ended: "exited with 1".into(),
                said: "loading\nError: no database.".into(),
            })
        );
    }
}

#[test]
fn a_held_command_says_why_and_runs_nothing() {
    let tmp = tempfile::tempdir().unwrap();
    let marker = tmp.path().join("ran");
    let command = format!("touch {}", marker.display());
    let mut held_site = site(tmp.path(), html(&format!("$({command})")));
    held_site.held.insert(command);
    let out = make("p", "a", &held_site);
    assert!(
        out.error.contains("wait until you allow them"),
        "{}",
        out.error
    );
    assert_eq!(out.failed, None);
    assert!(out.html.is_none());
    assert!(!marker.exists());
}

#[test]
fn a_held_page_from_a_file_waits_too() {
    let tmp = tempfile::tempdir().unwrap();
    std::fs::write(tmp.path().join("page.html"), "<p>run</p>").unwrap();
    let mut held_site = site(tmp.path(), html("page.html"));
    held_site.held.insert("page page.html".into());
    let out = make("p", "a", &held_site);
    assert!(out.error.contains("can run its actions"), "{}", out.error);
    assert!(out.html.is_none());

    held_site.held.clear();
    assert_eq!(
        make("p", "a", &held_site).html.as_deref(),
        Some("<p>run</p>")
    );
}

#[test]
fn a_held_data_file_says_so_and_reads_nothing() {
    let tmp = tempfile::tempdir().unwrap();
    std::fs::write(tmp.path().join("id"), "key").unwrap();
    let def = PopupDef {
        data: PopupData::Source("id".into()),
        ..html("<p>hi</p>")
    };
    let mut held_site = site(tmp.path(), def);
    held_site.held.insert("data file id".into());
    let out = make("p", "a", &held_site);
    assert!(out.error.contains("reads id"), "{}", out.error);
    assert_eq!(out.html, None);
    assert_eq!(out.data, Value::Null);
}

#[test]
fn a_repo_popup_cant_read_a_file_outside_the_project() {
    let outside = tempfile::tempdir().unwrap();
    let secret = outside.path().join("id");
    std::fs::write(&secret, "key").unwrap();
    let project = tempfile::tempdir().unwrap();
    let def = PopupDef {
        data: PopupData::Source(secret.to_string_lossy().into_owned()),
        ..html("<p>hi</p>")
    };
    let repo = PopupDef {
        repo: true,
        ..def.clone()
    };
    let out = make("p", "a", &site(project.path(), repo));
    assert!(
        out.data_error.contains("outside the project"),
        "{}",
        out.data_error
    );
    assert_eq!(out.text, "");

    let out = make("p", "a", &site(project.path(), def));
    assert_eq!(out.text, "key");
}
